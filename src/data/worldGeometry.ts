import { GRADUATION_DATE, JOURNEY_START_DATE } from './initialData';
import type { CompetitionTrail, IslandId, Milestone, SubRegion } from '../types/journey';
import type { IslandProgressSummary } from '../utils/progress';
import {
  calculateIslandProgress,
  calculateMilestoneProgress,
  compareMilestonesChronologically,
  formatDateRange,
  getMilestoneAnchorDate,
  resolveCompetitionTrail,
  resolveMilestoneIsland,
} from '../utils/progress';

export interface Point2D {
  x: number;
  y: number;
}

export interface Rect2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CubicSegment {
  p0: Point2D;
  p1: Point2D;
  p2: Point2D;
  p3: Point2D;
}

export interface SampledPath {
  pts: Point2D[];
  cumLen: number[];
  totalLength: number;
}

export const WORLD_VIEWBOX = { width: 1280, height: 700 } as const;
export const MOBILE_WORLD_VIEWBOX = { width: 390, height: 980 } as const;
export const GRADUATION_MILESTONE_ID = 'ptit-graduation-2029';

export type WorldRouteId =
  | 'foundation-arena'
  | 'foundation-cloud'
  | 'cloud-ai'
  | 'foundation-ai';

export interface WorldIslandGeometry {
  id: IslandId;
  label: string;
  subtitle: string;
  center: Point2D;
  travelerPoint: Point2D;
  pillPos: Point2D;
  pillWidth: number;
}

export interface WorldRouteGeometry {
  id: WorldRouteId;
  from: IslandId;
  to: IslandId;
  kind: 'woodland-bridge' | 'sky-bridge' | 'high-altitude-bridge' | 'sea-route';
  segments: CubicSegment[];
  pathD: string;
  midpoint: Point2D;
  angleDeg: number;
}

export interface WorldRouteState {
  id: WorldRouteId;
  completed: boolean;
  brightened: boolean;
}

export interface WorldTravelerState {
  currentIslandId: IslandId;
  activeRouteId: WorldRouteId | null;
  desktopBeaconPoint: Point2D;
  mobileBeaconPoint: Point2D;
  islandSummaries: Record<IslandId, IslandProgressSummary>;
  routes: Record<WorldRouteId, WorldRouteState>;
  graduationCompleted: boolean;
}

export interface IslandTrailPath {
  id: string;
  label?: string;
  sublabel?: string;
  labelPos?: Point2D;
  pathD: string;
  strokeColor: string;
  completedStrokeColor: string;
  completedRatio: number;
  dashed?: boolean;
}

export interface IslandTrailNodeLayout {
  milestone: Milestone;
  nodePos: Point2D;
  pillPos: Point2D;
  pillWidth: number;
  pillHeight: number;
  titleLines: string[];
  dateLabel: string;
  progress: number;
  leaderLine: boolean;
  trailId: string;
}

export interface IslandTrailParentLink {
  id: string;
  pathD: string;
}

export interface IslandTrailLayout {
  islandId: IslandId;
  viewBox: { width: number; height: number };
  trails: IslandTrailPath[];
  nodes: IslandTrailNodeLayout[];
  parentLinks: IslandTrailParentLink[];
  regionLabels: Array<{ id: string; label: string; sublabel?: string; pos: Point2D }>;
  landmarkAnchors: Record<string, Point2D>;
  arenaSeasons?: Array<{
    year: number;
    x: number;
    y?: number;
    hasCompleted: boolean;
    isActive: boolean;
  }>;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function segmentsToSvgPath(segments: ReadonlyArray<CubicSegment>): string {
  if (segments.length === 0) return '';
  const first = segments[0].p0;
  const parts = [`M ${first.x} ${first.y}`];
  for (const seg of segments) {
    parts.push(`C ${seg.p1.x} ${seg.p1.y}, ${seg.p2.x} ${seg.p2.y}, ${seg.p3.x} ${seg.p3.y}`);
  }
  return parts.join(' ');
}

function evalCubic(seg: CubicSegment, u: number): Point2D {
  const inv = 1 - u;
  const inv2 = inv * inv;
  const u2 = u * u;
  return {
    x:
      inv2 * inv * seg.p0.x +
      3 * inv2 * u * seg.p1.x +
      3 * inv * u2 * seg.p2.x +
      u2 * u * seg.p3.x,
    y:
      inv2 * inv * seg.p0.y +
      3 * inv2 * u * seg.p1.y +
      3 * inv * u2 * seg.p2.y +
      u2 * u * seg.p3.y,
  };
}

export function sampleCubicSegments(
  segments: ReadonlyArray<CubicSegment>,
  stepsPerSegment = 80,
): SampledPath {
  const pts: Point2D[] = [];
  for (const seg of segments) {
    for (let i = 0; i < stepsPerSegment; i += 1) {
      pts.push(evalCubic(seg, i / stepsPerSegment));
    }
  }
  if (segments.length > 0) {
    pts.push(segments[segments.length - 1].p3);
  }
  const cumLen: number[] = [0];
  for (let i = 1; i < pts.length; i += 1) {
    const prev = pts[i - 1];
    const curr = pts[i];
    cumLen.push(cumLen[i - 1] + Math.hypot(curr.x - prev.x, curr.y - prev.y));
  }
  return {
    pts,
    cumLen,
    totalLength: cumLen[cumLen.length - 1] ?? 0,
  };
}

export function getSampledPointAt(
  sampled: SampledPath,
  t: number,
): { point: Point2D; normal: Point2D; angleDeg: number } {
  const clampedT = clamp(t, 0, 1);
  const targetLen = clampedT * sampled.totalLength;
  let lo = 0;
  let hi = sampled.cumLen.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sampled.cumLen[mid] < targetLen) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const idx = clamp(lo, 0, sampled.pts.length - 1);
  const point = sampled.pts[idx];
  const prevIdx = Math.max(0, idx - 2);
  const nextIdx = Math.min(sampled.pts.length - 1, idx + 2);
  const pPrev = sampled.pts[prevIdx];
  const pNext = sampled.pts[nextIdx];
  const tx = pNext.x - pPrev.x;
  const ty = pNext.y - pPrev.y;
  const len = Math.hypot(tx, ty) || 1;
  return {
    point,
    normal: { x: -ty / len, y: tx / len },
    angleDeg: (Math.atan2(ty, tx) * 180) / Math.PI,
  };
}

// ==================== WORLD MAP GEOMETRY (DESKTOP 1280 x 700) ====================

export const WORLD_ISLANDS: Record<IslandId, WorldIslandGeometry> = {
  foundation: {
    id: 'foundation',
    label: 'Đảo Nền Tảng',
    subtitle: 'PTIT Basecamp & Khoa học Máy tính',
    center: { x: 245, y: 495 },
    travelerPoint: { x: 252, y: 465 },
    pillPos: { x: 245, y: 632 },
    pillWidth: 196,
  },
  arena: {
    id: 'arena',
    label: 'Đấu Trường Đại Ngàn',
    subtitle: 'Rừng Nguyên Sinh & Các Mùa Thi Đấu',
    center: { x: 965, y: 515 },
    travelerPoint: { x: 965, y: 500 },
    pillPos: { x: 965, y: 642 },
    pillWidth: 192,
  },
  cloud: {
    id: 'cloud',
    label: 'Vương Quốc Trên Mây',
    subtitle: 'Cloud Engineering & DevOps',
    center: { x: 560, y: 215 },
    travelerPoint: { x: 558, y: 222 },
    pillPos: { x: 560, y: 332 },
    pillWidth: 190,
  },
  'ai-frontier': {
    id: 'ai-frontier',
    label: 'Miền Biên Giới AI',
    subtitle: 'AI Infrastructure, MLOps & Tốt nghiệp',
    center: { x: 995, y: 205 },
    travelerPoint: { x: 992, y: 204 },
    pillPos: { x: 995, y: 312 },
    pillWidth: 184,
  },
};

export const WORLD_CLOUD_SUBREGION_LABELS: Record<SubRegion, { label: string; pos: Point2D }> = {
  'cloud-eng': { label: 'Cloud Engineering', pos: { x: 472, y: 282 } },
  devops: { label: 'DevOps Engineering', pos: { x: 646, y: 122 } },
};

export const WORLD_GRADUATION_BEACON = {
  pos: { x: 1188, y: 102 },
  pillPos: { x: 1168, y: 158 },
  trailFrom: { x: 1082, y: 168 },
  trailSegments: [
    {
      p0: { x: 1082, y: 168 },
      p1: { x: 1122, y: 146 },
      p2: { x: 1152, y: 128 },
      p3: { x: 1178, y: 112 },
    },
  ] as CubicSegment[],
};

function buildRoute(
  id: WorldRouteId,
  from: IslandId,
  to: IslandId,
  kind: WorldRouteGeometry['kind'],
  segments: CubicSegment[],
): WorldRouteGeometry {
  const sampled = sampleCubicSegments(segments, 60);
  const mid = getSampledPointAt(sampled, 0.5);
  return {
    id,
    from,
    to,
    kind,
    segments,
    pathD: segmentsToSvgPath(segments),
    midpoint: mid.point,
    angleDeg: mid.angleDeg,
  };
}

export const WORLD_ROUTES: WorldRouteGeometry[] = [
  buildRoute('foundation-ai', 'foundation', 'ai-frontier', 'sea-route', [
    {
      p0: { x: 374, y: 446 },
      p1: { x: 540, y: 408 },
      p2: { x: 745, y: 368 },
      p3: { x: 892, y: 274 },
    },
  ]),
  buildRoute('foundation-arena', 'foundation', 'arena', 'woodland-bridge', [
    {
      p0: { x: 396, y: 506 },
      p1: { x: 522, y: 534 },
      p2: { x: 668, y: 512 },
      p3: { x: 808, y: 524 },
    },
  ]),
  buildRoute('foundation-cloud', 'foundation', 'cloud', 'sky-bridge', [
    {
      p0: { x: 318, y: 396 },
      p1: { x: 356, y: 330 },
      p2: { x: 394, y: 288 },
      p3: { x: 442, y: 252 },
    },
  ]),
  buildRoute('cloud-ai', 'cloud', 'ai-frontier', 'high-altitude-bridge', [
    {
      p0: { x: 716, y: 196 },
      p1: { x: 774, y: 182 },
      p2: { x: 828, y: 186 },
      p3: { x: 878, y: 202 },
    },
  ]),
];

// ==================== MOBILE WORLD MAP GEOMETRY (390 x 980) ====================

export const MOBILE_WORLD_ISLANDS: Record<IslandId, WorldIslandGeometry> = {
  foundation: {
    id: 'foundation',
    label: 'Đảo Nền Tảng',
    subtitle: 'PTIT Basecamp & Khoa học Máy tính',
    center: { x: 178, y: 122 },
    travelerPoint: { x: 178, y: 108 },
    pillPos: { x: 178, y: 204 },
    pillWidth: 192,
  },
  arena: {
    id: 'arena',
    label: 'Đấu Trường Đại Ngàn',
    subtitle: 'Rừng Nguyên Sinh & Các Mùa Thi Đấu',
    center: { x: 222, y: 326 },
    travelerPoint: { x: 222, y: 316 },
    pillPos: { x: 222, y: 408 },
    pillWidth: 188,
  },
  cloud: {
    id: 'cloud',
    label: 'Vương Quốc Trên Mây',
    subtitle: 'Cloud Engineering & DevOps',
    center: { x: 188, y: 545 },
    travelerPoint: { x: 188, y: 538 },
    pillPos: { x: 188, y: 638 },
    pillWidth: 188,
  },
  'ai-frontier': {
    id: 'ai-frontier',
    label: 'Miền Biên Giới AI',
    subtitle: 'AI Infrastructure, MLOps & Tốt nghiệp',
    center: { x: 204, y: 748 },
    travelerPoint: { x: 204, y: 742 },
    pillPos: { x: 204, y: 828 },
    pillWidth: 182,
  },
};

export const MOBILE_CLOUD_SUBREGION_LABELS: Record<SubRegion, { label: string; pos: Point2D }> = {
  'cloud-eng': { label: 'Cloud Eng', pos: { x: 112, y: 492 } },
  devops: { label: 'DevOps', pos: { x: 272, y: 576 } },
};

export const MOBILE_GRADUATION_BEACON = {
  pos: { x: 195, y: 896 },
  pillPos: { x: 195, y: 946 },
  trailSegments: [
    {
      p0: { x: 202, y: 848 },
      p1: { x: 200, y: 866 },
      p2: { x: 198, y: 878 },
      p3: { x: 195, y: 892 },
    },
  ] as CubicSegment[],
};

export const MOBILE_WORLD_ROUTES: WorldRouteGeometry[] = [
  buildRoute('foundation-ai', 'foundation', 'ai-frontier', 'sea-route', [
    {
      p0: { x: 76, y: 146 },
      p1: { x: 26, y: 310 },
      p2: { x: 26, y: 590 },
      p3: { x: 94, y: 742 },
    },
  ]),
  buildRoute('foundation-arena', 'foundation', 'arena', 'woodland-bridge', [
    {
      p0: { x: 282, y: 148 },
      p1: { x: 334, y: 206 },
      p2: { x: 332, y: 274 },
      p3: { x: 294, y: 314 },
    },
  ]),
  buildRoute('foundation-cloud', 'foundation', 'cloud', 'sky-bridge', [
    {
      p0: { x: 96, y: 186 },
      p1: { x: 64, y: 298 },
      p2: { x: 64, y: 432 },
      p3: { x: 102, y: 518 },
    },
  ]),
  buildRoute('cloud-ai', 'cloud', 'ai-frontier', 'high-altitude-bridge', [
    {
      p0: { x: 278, y: 604 },
      p1: { x: 316, y: 648 },
      p2: { x: 302, y: 696 },
      p3: { x: 264, y: 726 },
    },
  ]),
];

// ==================== WORLD TRAVELER STATE ====================

const ISLAND_RANK: Record<IslandId, number> = {
  foundation: 0,
  arena: 1,
  cloud: 2,
  'ai-frontier': 3,
};

export function computeWorldTravelerState(milestones: Milestone[]): WorldTravelerState {
  const islandSummaries: Record<IslandId, IslandProgressSummary> = {
    foundation: calculateIslandProgress(milestones, 'foundation'),
    arena: calculateIslandProgress(milestones, 'arena'),
    cloud: calculateIslandProgress(milestones, 'cloud'),
    'ai-frontier': calculateIslandProgress(milestones, 'ai-frontier'),
  };

  const graduationMilestone = milestones.find((m) => m.id === GRADUATION_MILESTONE_ID);
  const graduationCompleted = graduationMilestone?.status === 'Completed';

  const routes: Record<WorldRouteId, WorldRouteState> = {
    'foundation-arena': {
      id: 'foundation-arena',
      completed: islandSummaries.arena.completedCount > 0,
      brightened:
        islandSummaries.foundation.completedCount > 0 ||
        islandSummaries.foundation.inProgressCount > 0 ||
        islandSummaries.arena.inProgressCount > 0,
    },
    'foundation-cloud': {
      id: 'foundation-cloud',
      completed: islandSummaries.cloud.completedCount > 0,
      brightened:
        islandSummaries.foundation.completedCount > 0 ||
        islandSummaries.foundation.inProgressCount > 0 ||
        islandSummaries.cloud.inProgressCount > 0,
    },
    'cloud-ai': {
      id: 'cloud-ai',
      completed: islandSummaries['ai-frontier'].completedCount > 0,
      brightened:
        islandSummaries.cloud.completedCount > 0 ||
        islandSummaries.cloud.inProgressCount > 0 ||
        islandSummaries['ai-frontier'].inProgressCount > 0,
    },
    'foundation-ai': {
      id: 'foundation-ai',
      completed:
        islandSummaries['ai-frontier'].completedCount > 0 &&
        islandSummaries.foundation.completedCount > 0,
      brightened:
        islandSummaries.foundation.percentage >= 40 || islandSummaries.cloud.completedCount > 0,
    },
  };

  const completed = milestones
    .filter((m) => m.status === 'Completed')
    .sort((a, b) => {
      const chrono = compareMilestonesChronologically(a, b);
      if (chrono !== 0) return chrono;
      return ISLAND_RANK[resolveMilestoneIsland(a)] - ISLAND_RANK[resolveMilestoneIsland(b)];
    });

  if (completed.length === 0) {
    return {
      currentIslandId: 'foundation',
      activeRouteId: null,
      desktopBeaconPoint: WORLD_ISLANDS.foundation.travelerPoint,
      mobileBeaconPoint: MOBILE_WORLD_ISLANDS.foundation.travelerPoint,
      islandSummaries,
      routes,
      graduationCompleted: false,
    };
  }

  if (graduationCompleted) {
    return {
      currentIslandId: 'ai-frontier',
      activeRouteId: null,
      desktopBeaconPoint: { x: 1128, y: 142 },
      mobileBeaconPoint: { x: 199, y: 868 },
      islandSummaries,
      routes,
      graduationCompleted: true,
    };
  }

  const latestCompleted = completed[completed.length - 1];
  const latestIsland = resolveMilestoneIsland(latestCompleted);
  const latestAnchor = getMilestoneAnchorDate(
    latestCompleted.date,
    latestCompleted.datePrecision,
    latestCompleted.phase,
  );

  const inProgressAhead = milestones
    .filter((m) => {
      if (m.status !== 'In Progress') return false;
      const anchor = getMilestoneAnchorDate(m.date, m.datePrecision, m.phase);
      return anchor.localeCompare(latestAnchor) >= 0;
    })
    .sort(compareMilestonesChronologically);

  const nextActiveIsland = inProgressAhead[0]
    ? resolveMilestoneIsland(inProgressAhead[0])
    : null;

  let activeRouteId: WorldRouteId | null = null;
  if (latestIsland === 'foundation' && nextActiveIsland === 'arena') {
    activeRouteId = 'foundation-arena';
  } else if (latestIsland === 'foundation' && nextActiveIsland === 'cloud') {
    activeRouteId = 'foundation-cloud';
  } else if (latestIsland === 'cloud' && nextActiveIsland === 'ai-frontier') {
    activeRouteId = 'cloud-ai';
  }

  if (activeRouteId) {
    const desktopRoute = WORLD_ROUTES.find((r) => r.id === activeRouteId);
    const mobileRoute = MOBILE_WORLD_ROUTES.find((r) => r.id === activeRouteId);
    if (desktopRoute && mobileRoute) {
      return {
        currentIslandId: latestIsland,
        activeRouteId,
        desktopBeaconPoint: desktopRoute.midpoint,
        mobileBeaconPoint: mobileRoute.midpoint,
        islandSummaries,
        routes,
        graduationCompleted: false,
      };
    }
  }

  return {
    currentIslandId: latestIsland,
    activeRouteId: null,
    desktopBeaconPoint: WORLD_ISLANDS[latestIsland].travelerPoint,
    mobileBeaconPoint: MOBILE_WORLD_ISLANDS[latestIsland].travelerPoint,
    islandSummaries,
    routes,
    graduationCompleted: false,
  };
}

// ==================== ISLAND EXPLORER INTERNAL TRAIL LAYOUT ====================

function makeRect(cx: number, cy: number, halfW: number, halfH: number, pad = 0): Rect2D {
  return {
    x1: cx - halfW - pad,
    y1: cy - halfH - pad,
    x2: cx + halfW + pad,
    y2: cy + halfH + pad,
  };
}

function rectsOverlap(a: Rect2D, b: Rect2D): boolean {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

function circleIntersectsRect(cx: number, cy: number, radius: number, rect: Rect2D): boolean {
  if (
    cx + radius <= rect.x1 ||
    cx - radius >= rect.x2 ||
    cy + radius <= rect.y1 ||
    cy - radius >= rect.y2
  ) {
    return false;
  }
  const closestX = Math.max(rect.x1, Math.min(cx, rect.x2));
  const closestY = Math.max(rect.y1, Math.min(cy, rect.y2));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < radius * radius;
}

export function wrapTitleToLines(title: string, maxChars = 24, maxLines = 2): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Untitled Milestone'];

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(`${word.slice(0, maxChars - 1)}…`);
        current = '';
      }
      if (lines.length === maxLines) {
        // Append ellipsis if remaining words exist
        const lastIdx = lines.length - 1;
        if (current || i < words.length - 1) {
          lines[lastIdx] =
            lines[lastIdx].length >= maxChars
              ? `${lines[lastIdx].slice(0, maxChars - 1).trimEnd()}…`
              : `${lines[lastIdx]}…`;
        }
        return lines;
      }
    }
  }

  if (current) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

function computePillDimensions(
  titleLines: string[],
  dateLabel: string,
  isMajor: boolean,
  isMobile: boolean,
): {
  width: number;
  height: number;
} {
  const longestTitle = Math.max(...titleLines.map((l) => l.length), 8);
  const longestText = Math.max(longestTitle, dateLabel.length * 0.9);
  if (isMajor) {
    const charPx = isMobile ? 5.6 : 5.8;
    const width = clamp(Math.round(longestText * charPx + 22), 128, 176);
    const height = titleLines.length <= 1 ? 34 : 44;
    return { width, height };
  }
  const charPx = isMobile ? 5.1 : 5.3;
  const width = clamp(Math.round(longestText * charPx + 18), 106, 152);
  const height = titleLines.length <= 1 ? 28 : 36;
  return { width, height };
}

function getMilestoneShortDateLabel(milestone: Milestone): string {
  const raw =
    milestone.dateDisplay?.trim() ||
    formatDateRange(
      milestone.date,
      milestone.endDate,
      milestone.datePrecision,
      milestone.endDatePrecision,
    );
  return raw;
}

export function getMilestoneShortLabel(milestone: Milestone): string {
  const explicit = milestone.shortLabel?.trim();
  if (explicit) return explicit;

  const cleaned = milestone.title
    .replace(/^Phase\s+\d+:\s*/i, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*—\s*.*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= 28) return cleaned;

  const words = cleaned.split(' ');
  let result = '';
  for (const word of words) {
    const candidate = result ? `${result} ${word}` : word;
    if (candidate.length <= 28) {
      result = candidate;
    } else {
      break;
    }
  }
  return result || words[0];
}

function computeTrailCompletionRatio(items: Milestone[]): number {
  if (items.length === 0) return 0;
  const completedCount = items.filter((m) => m.status === 'Completed').length;
  if (completedCount === items.length) return 1;
  if (completedCount === 0) {
    const inProgress = items.some((m) => m.status === 'In Progress');
    return inProgress ? 0.12 : 0;
  }
  let lastDoneIdx = -1;
  items.forEach((m, idx) => {
    if (m.status === 'Completed') lastDoneIdx = idx;
  });
  const baseRatio = (lastDoneIdx + 1) / (items.length + 0.5);
  return clamp(baseRatio, 0.15, 0.96);
}

interface PendingTrailItem {
  milestone: Milestone;
  nodePos: Point2D;
  trailId: string;
  preferDirection?: 'above' | 'below' | 'right' | 'left';
}

function placeTrailNodesWithCollisionAvoidance(
  items: PendingTrailItem[],
  allMilestones: Milestone[],
  bounds: Rect2D,
  obstacleRects: Rect2D[],
  pathSamples: Point2D[],
  isMobile: boolean,
): IslandTrailNodeLayout[] {
  const placedNodes: IslandTrailNodeLayout[] = [];
  const placedPillRects: Rect2D[] = [];
  const pillPad = isMobile ? 5 : 6;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const { milestone, nodePos, trailId, preferDirection } = item;
    const nodeRadius = milestone.isMajor ? (isMobile ? 12 : 13.5) : isMobile ? 7 : 7.5;
    const shortLabel = getMilestoneShortLabel(milestone);
    const titleLines = wrapTitleToLines(
      shortLabel,
      milestone.isMajor ? (isMobile ? 22 : 24) : isMobile ? 20 : 21,
      2,
    );
    const dateLabel = getMilestoneShortDateLabel(milestone);
    const { width: pillWidth, height: pillHeight } = computePillDimensions(
      titleLines,
      dateLabel,
      milestone.isMajor,
      isMobile,
    );
    const halfW = pillWidth / 2;
    const halfH = pillHeight / 2;

    const candidates: Point2D[] = [];
    if (isMobile) {
      // On mobile vertical layout, prefer clean side placement so pills never stack onto the vertical path
      const sideOffset = halfW + 20;
      if (preferDirection === 'left') {
        candidates.push(
          { x: nodePos.x - sideOffset, y: nodePos.y },
          { x: nodePos.x + sideOffset, y: nodePos.y },
        );
      } else {
        candidates.push(
          { x: nodePos.x + sideOffset, y: nodePos.y },
          { x: nodePos.x - sideOffset, y: nodePos.y },
        );
      }
      for (const dy of [-42, 42, -70, 70, -98, 98]) {
        candidates.push({ x: nodePos.x + sideOffset, y: nodePos.y + dy });
        candidates.push({ x: clamp(195, bounds.x1 + halfW, bounds.x2 - halfW), y: nodePos.y + dy });
      }
    } else {
      const primaryDy =
        preferDirection === 'below'
          ? [34, -34, 44, -44, 66, -66, 94, -94, 124, -124]
          : preferDirection === 'above'
            ? [-34, 34, -44, 44, -66, 66, -94, 94, -124, 124]
            : i % 2 === 0
              ? [-34, 34, -44, 44, -68, 68, -96, 96]
              : [34, -34, 44, -44, 68, -68, 96, -96];

      for (const dy of primaryDy) {
        for (const dx of [0, 32, -32, 68, -68, 108, -108, 146, -146]) {
          candidates.push({ x: nodePos.x + dx, y: nodePos.y + dy });
        }
      }
      for (const dx of [halfW + 24, -(halfW + 24)]) {
        candidates.push({ x: nodePos.x + dx, y: nodePos.y });
      }
    }

    let bestClean: { pos: Point2D; rect: Rect2D; score: number } | null = null;
    let bestFallback: { pos: Point2D; rect: Rect2D; score: number } | null = null;

    for (const cand of candidates) {
      const cx = clamp(cand.x, bounds.x1 + halfW, bounds.x2 - halfW);
      const cy = clamp(cand.y, bounds.y1 + halfH, bounds.y2 - halfH);
      const rect = makeRect(cx, cy, halfW, halfH, pillPad);

      // Must not overlap ANY node circle (including own node)
      const hitsOwnNode = circleIntersectsRect(nodePos.x, nodePos.y, nodeRadius + 4, rect);
      const hitsAnyNode =
        hitsOwnNode ||
        items.some((other, j) => {
          if (j === i) return false;
          const otherR = other.milestone.isMajor ? (isMobile ? 12 : 13.5) : isMobile ? 7 : 7.5;
          return circleIntersectsRect(other.nodePos.x, other.nodePos.y, otherR + 4, rect);
        });
      const hitsPill = placedPillRects.some((r) => rectsOverlap(rect, r));
      const hitsObstacle = obstacleRects.some((r) => rectsOverlap(rect, r));
      const hitsPath = pathSamples.some((p) => circleIntersectsRect(p.x, p.y, 7, rect));

      const dist = Math.hypot(cx - nodePos.x, cy - nodePos.y);
      const score = dist + (hitsPath ? 42 : 0);

      if (!hitsAnyNode && !hitsPill && !hitsObstacle) {
        if (!bestClean || score < bestClean.score) {
          bestClean = { pos: { x: cx, y: cy }, rect, score };
        }
      } else {
        const penalty =
          score +
          (hitsPill ? 10000 : 0) +
          (hitsAnyNode ? 8000 : 0) +
          (hitsObstacle ? 4500 : 0);
        if (!bestFallback || penalty < bestFallback.score) {
          bestFallback = { pos: { x: cx, y: cy }, rect, score: penalty };
        }
      }
    }

    const chosen = bestClean ??
      bestFallback ?? {
        pos: {
          x: clamp(nodePos.x, bounds.x1 + halfW, bounds.x2 - halfW),
          y: clamp(nodePos.y - 38, bounds.y1 + halfH, bounds.y2 - halfH),
        },
        rect: makeRect(nodePos.x, nodePos.y - 38, halfW, halfH, pillPad),
      };

    placedPillRects.push(chosen.rect);
    const gapX = Math.max(0, Math.abs(chosen.pos.x - nodePos.x) - halfW);
    const gapY = Math.max(0, Math.abs(chosen.pos.y - nodePos.y) - halfH);
    const pillEdgeDist = Math.hypot(gapX, gapY);

    placedNodes.push({
      milestone,
      nodePos,
      pillPos: chosen.pos,
      pillWidth,
      pillHeight,
      titleLines,
      dateLabel,
      progress: calculateMilestoneProgress(milestone, allMilestones),
      leaderLine: pillEdgeDist > 18,
      trailId,
    });
  }

  return placedNodes;
}

function distributeTValues(count: number, minT: number, maxT: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [(minT + maxT) / 2];
  const span = maxT - minT;
  return Array.from({ length: count }, (_, idx) => minT + (idx / (count - 1)) * span);
}

function resolveCloudSubRegion(milestone: Milestone): SubRegion {
  if (milestone.subRegion === 'devops') return 'devops';
  if (milestone.subRegion === 'cloud-eng') return 'cloud-eng';
  if (/\b(docker|kubernetes|k8s|ci\/cd|gitops|observability|devops)\b/i.test(milestone.title)) {
    return 'devops';
  }
  return 'cloud-eng';
}

function resolveArenaTrailId(milestone: Milestone): CompetitionTrail {
  return resolveCompetitionTrail(milestone) ?? 'icpc';
}

type FoundationRegionId = 'programming-dsa' | 'cs-foundations' | 'software-eng' | 'academic';

function resolveFoundationRegion(milestone: Milestone): FoundationRegionId {
  const id = milestone.id;
  if (id === 'dsa-oop-coursework') return 'programming-dsa';
  if (
    id === 'linux-networking-foundation' ||
    id === 'linux-fundamentals-2027' ||
    id === 'git-github-fundamentals-2027' ||
    id === 'core-systems-exams'
  ) {
    return 'cs-foundations';
  }
  if (id === 'se-minor-coursework') return 'software-eng';
  if (
    id === 'sem-1-final-exams' ||
    id === 'year-1-gpa-target' ||
    id === 'dalat-trip-2027'
  ) {
    return 'academic';
  }

  const text = `${milestone.title} ${milestone.description}`;
  if (/\b(dsa|oop|c\+\+|algorithm|data structure)\b/i.test(text)) return 'programming-dsa';
  if (/\b(linux|git|github|operating system|computer network|computer architecture|systems)\b/i.test(text)) {
    return 'cs-foundations';
  }
  if (/\b(software engineering|se minor|backend|database|db|sql)\b/i.test(text)) return 'software-eng';
  return 'academic';
}

function resolveArenaYearT(milestone: Milestone, idxInTrail: number, totalInTrail: number): number {
  const year = milestone.competitionYear ?? Number(milestone.date.slice(0, 4));
  if (year === 2027) return 0.25 + (idxInTrail % 2) * 0.08;
  if (year === 2028) return 0.54;
  if (year === 2029) return 0.80;
  return totalInTrail <= 1 ? 0.5 : 0.24 + (idxInTrail / (totalInTrail - 1)) * 0.58;
}

export function computeIslandTrailLayout(
  islandId: IslandId,
  allMilestones: Milestone[],
  isMobile = false,
): IslandTrailLayout {
  const islandMilestones = allMilestones
    .filter((m) => resolveMilestoneIsland(m) === islandId)
    .sort(compareMilestonesChronologically);

  // ==================== MOBILE VERTICAL LAYOUT (390px wide, zero horizontal overflow) ====================
  if (isMobile) {
    const viewWidth = 390;

    if (islandId === 'arena') {
      const trailsOrder: Array<{
        id: CompetitionTrail;
        label: string;
        sublabel: string;
        stroke: string;
        doneStroke: string;
      }> = [
        {
          id: 'viettel',
          label: 'Viettel Digital Talent',
          sublabel: 'Mùa giải Tháng 3',
          stroke: '#9BC4B4',
          doneStroke: '#426B62',
        },
        {
          id: 'icpc',
          label: 'ICPC PTIT',
          sublabel: 'Mùa giải Tháng 8–9',
          stroke: '#9BBEC6',
          doneStroke: '#38626B',
        },
        {
          id: 'olpai',
          label: 'OLP AI PTIT',
          sublabel: 'Mùa giải Tháng 8–9',
          stroke: '#A9C8B6',
          doneStroke: '#426B62',
        },
      ];

      const trails: IslandTrailPath[] = [];
      const pending: PendingTrailItem[] = [];
      const regionLabels: IslandTrailLayout['regionLabels'] = [];
      const obstacleRects: Rect2D[] = [];
      const pathSamples: Point2D[] = [];

      let cursorY = 74;
      for (const spec of trailsOrder) {
        const items = islandMilestones.filter((m) => resolveArenaTrailId(m) === spec.id);
        regionLabels.push({
          id: `label-${spec.id}`,
          label: `${spec.label} · ${spec.sublabel}`,
          pos: { x: 195, y: cursorY - 26 },
        });
        obstacleRects.push(makeRect(195, cursorY - 26, 130, 14, 4));

        const count = Math.max(items.length, 1);
        const stepY = 82;
        const startY = cursorY + 12;
        const endY = startY + (count - 1) * stepY + 18;
        const seg: CubicSegment = {
          p0: { x: 64, y: cursorY - 4 },
          p1: { x: 56, y: (startY + endY) / 2 },
          p2: { x: 72, y: (startY + endY) / 2 },
          p3: { x: 64, y: endY },
        };
        const sampled = sampleCubicSegments([seg], 40);
        pathSamples.push(...sampled.pts);
        trails.push({
          id: spec.id,
          label: spec.label,
          sublabel: spec.sublabel,
          pathD: segmentsToSvgPath([seg]),
          strokeColor: spec.stroke,
          completedStrokeColor: spec.doneStroke,
          completedRatio: computeTrailCompletionRatio(items),
        });

        items.forEach((m, idx) => {
          const t = items.length === 1 ? 0.5 : 0.1 + (idx / (items.length - 1)) * 0.8;
          const pt = getSampledPointAt(sampled, t).point;
          pending.push({
            milestone: m,
            nodePos: pt,
            trailId: spec.id,
            preferDirection: 'right',
          });
        });

        cursorY = endY + 56;
      }

      const arenaAnchor = { x: 195, y: cursorY + 26 };
      obstacleRects.push(makeRect(arenaAnchor.x, arenaAnchor.y, 70, 34, 6));
      const viewHeight = cursorY + 86;

      const nodes = placeTrailNodesWithCollisionAvoidance(
        pending,
        allMilestones,
        { x1: 12, y1: 18, x2: viewWidth - 12, y2: viewHeight - 16 },
        obstacleRects,
        pathSamples,
        true,
      );

      return {
        islandId,
        viewBox: { width: viewWidth, height: viewHeight },
        trails,
        nodes,
        parentLinks: [],
        regionLabels,
        landmarkAnchors: {
          camp: { x: 64, y: 42 },
          arena: arenaAnchor,
        },
      };
    }

    if (islandId === 'cloud') {
      const cloudEngItems = islandMilestones.filter((m) => resolveCloudSubRegion(m) === 'cloud-eng');
      const devopsItems = islandMilestones.filter((m) => resolveCloudSubRegion(m) === 'devops');

      const stepY = 82;
      const ceStartY = 108;
      const ceEndY = ceStartY + Math.max(cloudEngItems.length - 1, 0) * stepY + 26;
      const ceSeg: CubicSegment = {
        p0: { x: 64, y: 88 },
        p1: { x: 54, y: (ceStartY + ceEndY) / 2 },
        p2: { x: 74, y: (ceStartY + ceEndY) / 2 },
        p3: { x: 64, y: ceEndY },
      };

      const bridgeStartY = ceEndY;
      const bridgeEndY = ceEndY + 74;
      const bridgeSeg: CubicSegment = {
        p0: { x: 64, y: bridgeStartY },
        p1: { x: 64, y: bridgeStartY + 26 },
        p2: { x: 64, y: bridgeEndY - 26 },
        p3: { x: 64, y: bridgeEndY },
      };

      const devStartY = bridgeEndY + 24;
      const devEndY = devStartY + Math.max(devopsItems.length - 1, 0) * stepY + 28;
      const devSeg: CubicSegment = {
        p0: { x: 64, y: bridgeEndY },
        p1: { x: 54, y: (devStartY + devEndY) / 2 },
        p2: { x: 74, y: (devStartY + devEndY) / 2 },
        p3: { x: 64, y: devEndY },
      };

      const ceSampled = sampleCubicSegments([ceSeg], 50);
      const devSampled = sampleCubicSegments([devSeg], 50);
      const pathSamples = [...ceSampled.pts, ...devSampled.pts];

      const pending: PendingTrailItem[] = [];
      cloudEngItems.forEach((m, idx) => {
        const t = cloudEngItems.length === 1 ? 0.5 : 0.1 + (idx / (cloudEngItems.length - 1)) * 0.8;
        pending.push({
          milestone: m,
          nodePos: getSampledPointAt(ceSampled, t).point,
          trailId: 'cloud-eng',
          preferDirection: 'right',
        });
      });

      devopsItems.forEach((m, idx) => {
        const t = devopsItems.length === 1 ? 0.5 : 0.15 + (idx / (devopsItems.length - 1)) * 0.7;
        pending.push({
          milestone: m,
          nodePos: getSampledPointAt(devSampled, t).point,
          trailId: 'devops',
          preferDirection: 'right',
        });
      });

      const regionLabels = [
        {
          id: 'cloud-eng-label',
          label: 'Nền tảng & Kỹ thuật Cloud',
          sublabel: 'AWS · Terraform · SAA-C03 · Thực tập',
          pos: { x: 195, y: 52 },
        },
        {
          id: 'sky-bridge-label',
          label: 'Cầu Mây Vượt Đỉnh',
          pos: { x: 195, y: bridgeStartY + 18 },
        },
        {
          id: 'devops-label',
          label: 'Đỉnh DevOps',
          sublabel: 'Docker · K8s · CI/CD · GitOps · Observability',
          pos: { x: 195, y: bridgeStartY + 52 },
        },
      ];
      const obstacleRects = regionLabels.map((rl) => makeRect(rl.pos.x, rl.pos.y, 134, 18, 6));
      const viewHeight = devEndY + 56;

      const nodes = placeTrailNodesWithCollisionAvoidance(
        pending,
        allMilestones,
        { x1: 12, y1: 18, x2: viewWidth - 12, y2: viewHeight - 16 },
        obstacleRects,
        pathSamples,
        true,
      );

      return {
        islandId,
        viewBox: { width: viewWidth, height: viewHeight },
        trails: [
          {
            id: 'cloud-eng',
            pathD: segmentsToSvgPath([ceSeg]),
            strokeColor: '#B8D4C3',
            completedStrokeColor: '#426B62',
            completedRatio: computeTrailCompletionRatio(cloudEngItems),
          },
          {
            id: 'sky-bridge',
            pathD: segmentsToSvgPath([bridgeSeg]),
            strokeColor: '#9CC4BC',
            completedStrokeColor: '#426B62',
            completedRatio: devopsItems.some((m) => m.status === 'Completed') ? 1 : 0,
            dashed: true,
          },
          {
            id: 'devops',
            pathD: segmentsToSvgPath([devSeg]),
            strokeColor: '#B8D4C3',
            completedStrokeColor: '#426B62',
            completedRatio: computeTrailCompletionRatio(devopsItems),
          },
        ],
        nodes,
        parentLinks: [],
        regionLabels,
        landmarkAnchors: {
          observatory: { x: 325, y: 54 },
          bridge: { x: 64, y: bridgeStartY + 36 },
          towers: { x: 325, y: bridgeEndY + 14 },
        },
      };
    }

    // Foundation (mobile 4-region academic map)
    if (islandId === 'foundation') {
      const regionSpecs: Array<{
        id: FoundationRegionId;
        label: string;
        sublabel: string;
        landmarkKey: string;
      }> = [
        {
          id: 'academic',
          label: 'Cột mốc Học thuật',
          sublabel: 'Cổng PTIT & Vườn Tự học',
          landmarkKey: 'archway',
        },
        {
          id: 'programming-dsa',
          label: 'Lập trình & DSA',
          sublabel: 'Lầu Luyện Code',
          landmarkKey: 'codingPavilion',
        },
        {
          id: 'cs-foundations',
          label: 'Nền tảng KHMT',
          sublabel: 'Thư viện Đại học',
          landmarkKey: 'library',
        },
        {
          id: 'software-eng',
          label: 'Kỹ thuật Phần mềm',
          sublabel: 'Giảng đường KTPM',
          landmarkKey: 'engineeringHall',
        },
      ];

      const trails: IslandTrailPath[] = [];
      const pending: PendingTrailItem[] = [];
      const regionLabels: IslandTrailLayout['regionLabels'] = [];
      const obstacleRects: Rect2D[] = [];
      const pathSamples: Point2D[] = [];
      const landmarkAnchors: Record<string, Point2D> = {};

      let cursorY = 78;
      for (const spec of regionSpecs) {
        const items = islandMilestones.filter((m) => resolveFoundationRegion(m) === spec.id);
        regionLabels.push({
          id: `fnd-mob-${spec.id}`,
          label: spec.label,
          sublabel: spec.sublabel,
          pos: { x: 185, y: cursorY - 28 },
        });
        obstacleRects.push(makeRect(185, cursorY - 28, 132, 18, 6));

        const count = Math.max(items.length, 1);
        const stepY = 82;
        const startY = cursorY + 14;
        const endY = startY + (count - 1) * stepY + 22;
        const seg: CubicSegment = {
          p0: { x: 64, y: cursorY - 4 },
          p1: { x: 54, y: (startY + endY) / 2 },
          p2: { x: 74, y: (startY + endY) / 2 },
          p3: { x: 64, y: endY },
        };
        const sampled = sampleCubicSegments([seg], 40);
        pathSamples.push(...sampled.pts);
        trails.push({
          id: `fnd-${spec.id}`,
          label: spec.label,
          pathD: segmentsToSvgPath([seg]),
          strokeColor: '#B8D4C3',
          completedStrokeColor: '#426B62',
          completedRatio: computeTrailCompletionRatio(items),
        });

        landmarkAnchors[spec.landmarkKey] = { x: 332, y: cursorY + 14 };
        obstacleRects.push(makeRect(332, cursorY + 14, 34, 28, 6));

        items.forEach((m, idx) => {
          const t = items.length === 1 ? 0.45 : 0.14 + (idx / (items.length - 1)) * 0.72;
          pending.push({
            milestone: m,
            nodePos: getSampledPointAt(sampled, t).point,
            trailId: `fnd-${spec.id}`,
            preferDirection: 'right',
          });
        });

        cursorY = endY + 62;
      }

      const viewHeight = cursorY + 32;
      const nodes = placeTrailNodesWithCollisionAvoidance(
        pending,
        allMilestones,
        { x1: 12, y1: 18, x2: viewWidth - 12, y2: viewHeight - 16 },
        obstacleRects,
        pathSamples,
        true,
      );

      return {
        islandId,
        viewBox: { width: viewWidth, height: viewHeight },
        trails,
        nodes,
        parentLinks: [],
        regionLabels,
        landmarkAnchors,
      };
    }

    // AI Frontier (mobile vertical trail)
    const count = Math.max(islandMilestones.length, 2);
    const stepY = 92;
    const startY = 112;
    const endY = startY + (count - 1) * stepY + 56;
    const mainSeg: CubicSegment = {
      p0: { x: 64, y: 74 },
      p1: { x: 52, y: (startY + endY) / 2 },
      p2: { x: 76, y: (startY + endY) / 2 },
      p3: { x: 64, y: endY },
    };
    const sampled = sampleCubicSegments([mainSeg], 60);
    const tValues = distributeTValues(islandMilestones.length, 0.14, 0.84);
    const pending: PendingTrailItem[] = islandMilestones.map((m, idx) => ({
      milestone: m,
      nodePos: getSampledPointAt(sampled, tValues[idx] ?? 0.5).point,
      trailId: islandId,
      preferDirection: 'right',
    }));

    const viewHeight = endY + 96;
    const regionLabels = [
      {
        id: 'ai-infra-label',
        label: 'AI Infrastructure',
        sublabel: 'Hạ tầng GPU & Linux Compute',
        pos: { x: 195, y: 38 },
      },
      {
        id: 'ai-mlops-label',
        label: 'MLOps',
        sublabel: 'MLflow & K8s Pipelines',
        pos: { x: 205, y: Math.round((startY + endY) * 0.48) },
      },
      {
        id: 'ai-grad-label',
        label: 'Đồ án & Tốt nghiệp PTIT',
        sublabel: '15/09/2029',
        pos: { x: 195, y: endY + 18 },
      },
    ];

    const obstacleRects = regionLabels.map((rl) => makeRect(rl.pos.x, rl.pos.y, 134, 18, 6));
    obstacleRects.push(makeRect(195, endY + 58, 110, 26, 6));

    const nodes = placeTrailNodesWithCollisionAvoidance(
      pending,
      allMilestones,
      { x1: 12, y1: 18, x2: viewWidth - 12, y2: viewHeight - 16 },
      obstacleRects,
      sampled.pts,
      true,
    );

    return {
      islandId,
      viewBox: { width: viewWidth, height: viewHeight },
      trails: [
        {
          id: islandId,
          pathD: segmentsToSvgPath([mainSeg]),
          strokeColor: '#B8D4C3',
          completedStrokeColor: '#426B62',
          completedRatio: computeTrailCompletionRatio(islandMilestones),
        },
      ],
      nodes,
      parentLinks: [],
      regionLabels,
      landmarkAnchors: {
        computePad: { x: 326, y: 82 },
        lab: { x: 326, y: Math.round((startY + endY) * 0.48) },
        graduation: { x: 195, y: endY + 58 },
      },
    };
  }

  // ==================== DESKTOP LAYOUT (1200 x 620) ====================
  const viewWidth = 1200;
  const viewHeight = 620;
  const bounds: Rect2D = { x1: 18, y1: 22, x2: viewWidth - 18, y2: viewHeight - 20 };

  if (islandId === 'foundation') {
    const campusSegs: CubicSegment[] = [
      // Academic Quad (lower-left) -> Programming & DSA Quad (upper-left)
      { p0: { x: 145, y: 490 }, p1: { x: 225, y: 518 }, p2: { x: 315, y: 492 }, p3: { x: 345, y: 420 } },
      { p0: { x: 345, y: 420 }, p1: { x: 375, y: 348 }, p2: { x: 270, y: 290 }, p3: { x: 280, y: 215 } },
      // Programming & DSA Quad -> CS Foundations Quad (upper-center/right)
      { p0: { x: 280, y: 215 }, p1: { x: 290, y: 145 }, p2: { x: 450, y: 145 }, p3: { x: 560, y: 185 } },
      { p0: { x: 560, y: 185 }, p1: { x: 670, y: 225 }, p2: { x: 810, y: 215 }, p3: { x: 895, y: 245 } },
      // CS Foundations Quad -> Software Engineering Quad (lower-right)
      { p0: { x: 895, y: 245 }, p1: { x: 970, y: 272 }, p2: { x: 995, y: 370 }, p3: { x: 975, y: 465 } },
    ];

    const campusSampled = sampleCubicSegments(campusSegs, 80);

    const academicItems = islandMilestones.filter((m) => resolveFoundationRegion(m) === 'academic');
    const dsaItems = islandMilestones.filter((m) => resolveFoundationRegion(m) === 'programming-dsa');
    const csItems = islandMilestones.filter((m) => resolveFoundationRegion(m) === 'cs-foundations');
    const seItems = islandMilestones.filter((m) => resolveFoundationRegion(m) === 'software-eng');

    const pending: PendingTrailItem[] = [];

    const academicTs = distributeTValues(academicItems.length, 0.04, 0.21);
    academicItems.forEach((m, idx) => {
      pending.push({
        milestone: m,
        nodePos: getSampledPointAt(campusSampled, academicTs[idx] ?? 0.12).point,
        trailId: 'fnd-campus',
        preferDirection: idx % 2 === 0 ? 'above' : 'below',
      });
    });

    const dsaTs = distributeTValues(dsaItems.length, 0.34, 0.39);
    dsaItems.forEach((m, idx) => {
      pending.push({
        milestone: m,
        nodePos: getSampledPointAt(campusSampled, dsaTs[idx] ?? 0.35).point,
        trailId: 'fnd-campus',
        preferDirection: idx % 2 === 0 ? 'above' : 'below',
      });
    });

    const csTs = distributeTValues(csItems.length, 0.46, 0.77);
    csItems.forEach((m, idx) => {
      pending.push({
        milestone: m,
        nodePos: getSampledPointAt(campusSampled, csTs[idx] ?? 0.6).point,
        trailId: 'fnd-campus',
        preferDirection: idx % 2 === 0 ? 'below' : 'above',
      });
    });

    const seTs = distributeTValues(seItems.length, 0.89, 0.94);
    seItems.forEach((m, idx) => {
      pending.push({
        milestone: m,
        nodePos: getSampledPointAt(campusSampled, seTs[idx] ?? 0.91).point,
        trailId: 'fnd-campus',
        preferDirection: idx % 2 === 0 ? 'below' : 'above',
      });
    });

    const regionLabels = [
      {
        id: 'fnd-academic',
        label: 'Cột mốc Học thuật',
        sublabel: 'Cổng PTIT & Vườn Tự học',
        pos: { x: 165, y: 570 },
      },
      {
        id: 'fnd-dsa',
        label: 'Lập trình & DSA',
        sublabel: 'Lầu Luyện Code',
        pos: { x: 155, y: 120 },
      },
      {
        id: 'fnd-cs',
        label: 'Nền tảng KHMT',
        sublabel: 'Thư viện Đại học',
        pos: { x: 790, y: 78 },
      },
      {
        id: 'fnd-se',
        label: 'Kỹ thuật Phần mềm',
        sublabel: 'Giảng đường KTPM',
        pos: { x: 1035, y: 558 },
      },
    ];

    const archwayPos = { x: 96, y: 465 };
    const codingPavilionPos = { x: 145, y: 210 };
    const libraryPos = { x: 660, y: 112 };
    const engineeringHallPos = { x: 1085, y: 445 };

    const obstacleRects = [
      ...regionLabels.map((rl) => makeRect(rl.pos.x, rl.pos.y, 128, 20, 8)),
      makeRect(archwayPos.x, archwayPos.y, 44, 34, 8),
      makeRect(codingPavilionPos.x, codingPavilionPos.y, 40, 28, 8),
      makeRect(libraryPos.x, libraryPos.y, 48, 32, 8),
      makeRect(engineeringHallPos.x, engineeringHallPos.y, 44, 32, 8),
      makeRect(445, 535, 32, 26, 8),
    ];

    const nodes = placeTrailNodesWithCollisionAvoidance(
      pending,
      allMilestones,
      bounds,
      obstacleRects,
      campusSampled.pts,
      false,
    );

    return {
      islandId,
      viewBox: { width: viewWidth, height: viewHeight },
      trails: [
        {
          id: 'fnd-campus',
          pathD: segmentsToSvgPath(campusSegs),
          strokeColor: '#B8D4C3',
          completedStrokeColor: '#426B62',
          completedRatio: computeTrailCompletionRatio(islandMilestones),
        },
      ],
      nodes,
      parentLinks: [],
      regionLabels,
      landmarkAnchors: {
        archway: archwayPos,
        codingPavilion: codingPavilionPos,
        library: libraryPos,
        engineeringHall: engineeringHallPos,
      },
    };
  }

  if (islandId === 'arena') {
    const campPos = { x: 112, y: 310 };
    const arenaPos = { x: 1085, y: 310 };

    const viettelSegs: CubicSegment[] = [
      { p0: campPos, p1: { x: 205, y: 185 }, p2: { x: 310, y: 132 }, p3: { x: 440, y: 132 } },
      { p0: { x: 440, y: 132 }, p1: { x: 640, y: 132 }, p2: { x: 880, y: 132 }, p3: { x: 970, y: 185 } },
      { p0: { x: 970, y: 185 }, p1: { x: 1025, y: 218 }, p2: { x: 1055, y: 262 }, p3: arenaPos },
    ];
    const icpcSegs: CubicSegment[] = [
      { p0: campPos, p1: { x: 230, y: 310 }, p2: { x: 340, y: 310 }, p3: { x: 440, y: 310 } },
      { p0: { x: 440, y: 310 }, p1: { x: 650, y: 310 }, p2: { x: 850, y: 310 }, p3: arenaPos },
    ];
    const olpaiSegs: CubicSegment[] = [
      { p0: campPos, p1: { x: 205, y: 435 }, p2: { x: 310, y: 488 }, p3: { x: 440, y: 488 } },
      { p0: { x: 440, y: 488 }, p1: { x: 640, y: 488 }, p2: { x: 880, y: 488 }, p3: { x: 970, y: 435 } },
      { p0: { x: 970, y: 435 }, p1: { x: 1025, y: 402 }, p2: { x: 1055, y: 358 }, p3: arenaPos },
    ];

    const trailConfigs: Array<{
      id: CompetitionTrail;
      label: string;
      segs: CubicSegment[];
      stroke: string;
      doneStroke: string;
    }> = [
      {
        id: 'viettel',
        label: 'Viettel · Tháng 3',
        segs: viettelSegs,
        stroke: '#8FC2AE',
        doneStroke: '#426B62',
      },
      {
        id: 'icpc',
        label: 'ICPC · Tháng 8–9',
        segs: icpcSegs,
        stroke: '#95C0C8',
        doneStroke: '#38626B',
      },
      {
        id: 'olpai',
        label: 'OLP AI · Tháng 8–9',
        segs: olpaiSegs,
        stroke: '#A9C8B6',
        doneStroke: '#426B62',
      },
    ];

    const trails: IslandTrailPath[] = [];
    const pending: PendingTrailItem[] = [];
    const regionLabels: IslandTrailLayout['regionLabels'] = [
      { id: 'trail-viettel', label: 'Viettel · Tháng 3', pos: { x: 252, y: 92 } },
      { id: 'trail-icpc', label: 'ICPC · Tháng 8–9', pos: { x: 252, y: 274 } },
      { id: 'trail-olpai', label: 'OLP AI · Tháng 8–9', pos: { x: 252, y: 452 } },
    ];
    const seasonYears = [
      { year: 2027, x: 375 },
      { year: 2028, x: 635 },
      { year: 2029, x: 890 },
    ];
    const arenaSeasons = seasonYears.map((sy) => {
      const yearItems = islandMilestones.filter(
        (m) => (m.competitionYear ?? Number(m.date.slice(0, 4))) === sy.year,
      );
      return {
        year: sy.year,
        x: sy.x,
        hasCompleted: yearItems.some((m) => m.status === 'Completed'),
        isActive: yearItems.some((m) => m.status === 'In Progress'),
      };
    });

    const pathSamples: Point2D[] = [];
    const obstacleRects: Rect2D[] = [
      makeRect(campPos.x, campPos.y, 50, 44, 8),
      makeRect(arenaPos.x, arenaPos.y, 70, 58, 10),
      ...regionLabels.map((rl) => makeRect(rl.pos.x, rl.pos.y, 74, 14, 6)),
      ...seasonYears.map((sy) => makeRect(sy.x, 54, 38, 14, 6)),
    ];

    for (const cfg of trailConfigs) {
      const items = islandMilestones.filter((m) => resolveArenaTrailId(m) === cfg.id);
      const sampled = sampleCubicSegments(cfg.segs, 60);
      pathSamples.push(...sampled.pts);
      trails.push({
        id: cfg.id,
        label: cfg.label,
        pathD: segmentsToSvgPath(cfg.segs),
        strokeColor: cfg.stroke,
        completedStrokeColor: cfg.doneStroke,
        completedRatio: computeTrailCompletionRatio(items),
      });

      items.forEach((m, idx) => {
        const yearT = resolveArenaYearT(m, idx, items.length);
        pending.push({
          milestone: m,
          nodePos: getSampledPointAt(sampled, yearT).point,
          trailId: cfg.id,
          preferDirection: idx % 2 === 0 ? 'above' : 'below',
        });
      });
    }

    const nodes = placeTrailNodesWithCollisionAvoidance(
      pending,
      allMilestones,
      bounds,
      obstacleRects,
      pathSamples,
      false,
    );

    return {
      islandId,
      viewBox: { width: viewWidth, height: viewHeight },
      trails,
      nodes,
      parentLinks: [],
      regionLabels,
      landmarkAnchors: {
        camp: campPos,
        arena: arenaPos,
      },
      arenaSeasons,
    };
  }

  if (islandId === 'cloud') {
    const cloudEngItems = islandMilestones.filter((m) => resolveCloudSubRegion(m) === 'cloud-eng');
    const devopsItems = islandMilestones.filter((m) => resolveCloudSubRegion(m) === 'devops');

    const cloudEngSegs: CubicSegment[] = [
      { p0: { x: 90, y: 472 }, p1: { x: 280, y: 492 }, p2: { x: 460, y: 438 }, p3: { x: 640, y: 454 } },
      { p0: { x: 640, y: 454 }, p1: { x: 800, y: 468 }, p2: { x: 960, y: 434 }, p3: { x: 1082, y: 410 } },
    ];
    const skyBridgeSegs: CubicSegment[] = [
      { p0: { x: 1082, y: 410 }, p1: { x: 1138, y: 360 }, p2: { x: 1130, y: 245 }, p3: { x: 1045, y: 178 } },
    ];
    const devopsSegs: CubicSegment[] = [
      { p0: { x: 225, y: 172 }, p1: { x: 440, y: 148 }, p2: { x: 760, y: 196 }, p3: { x: 1045, y: 178 } },
    ];

    const ceSampled = sampleCubicSegments(cloudEngSegs, 80);
    const devSampled = sampleCubicSegments(devopsSegs, 70);
    const bridgeSampled = sampleCubicSegments(skyBridgeSegs, 40);

    const ceT = distributeTValues(cloudEngItems.length, 0.06, 0.92);
    const devT = distributeTValues(devopsItems.length, 0.16, 0.84);

    const pending: PendingTrailItem[] = [
      ...cloudEngItems.map((m, idx) => ({
        milestone: m,
        nodePos: getSampledPointAt(ceSampled, ceT[idx] ?? 0.5).point,
        trailId: 'cloud-eng',
        preferDirection: (idx % 2 === 0 ? 'above' : 'below') as 'above' | 'below',
      })),
      ...devopsItems.map((m, idx) => ({
        milestone: m,
        nodePos: getSampledPointAt(devSampled, devT[idx] ?? 0.5).point,
        trailId: 'devops',
        preferDirection: (idx % 2 === 0 ? 'below' : 'above') as 'above' | 'below',
      })),
    ];

    const regionLabels = [
      {
        id: 'cloud-eng-region',
        label: 'Nền tảng & Kỹ thuật Cloud',
        sublabel: 'AWS · Terraform · SAA-C03 · Thực tập',
        pos: { x: 255, y: 344 },
      },
      {
        id: 'sky-bridge-region',
        label: 'Cầu Mây',
        pos: { x: 1025, y: 294 },
      },
      {
        id: 'devops-region',
        label: 'Đỉnh DevOps',
        sublabel: 'Docker · K8s · CI/CD · GitOps · Observability',
        pos: { x: 270, y: 54 },
      },
    ];
    const obstacleRects = [
      ...regionLabels.map((rl) => makeRect(rl.pos.x, rl.pos.y, 138, 20, 8)),
      makeRect(105, 382, 52, 42, 8), // observatory
      makeRect(155, 154, 48, 36, 8), // devops towers
      makeRect(1110, 294, 48, 36, 8), // sky bridge mid
    ];

    const nodes = placeTrailNodesWithCollisionAvoidance(
      pending,
      allMilestones,
      bounds,
      obstacleRects,
      [...ceSampled.pts, ...devSampled.pts, ...bridgeSampled.pts],
      false,
    );

    return {
      islandId,
      viewBox: { width: viewWidth, height: viewHeight },
      trails: [
        {
          id: 'cloud-eng',
          pathD: segmentsToSvgPath(cloudEngSegs),
          strokeColor: '#B8D4C3',
          completedStrokeColor: '#426B62',
          completedRatio: computeTrailCompletionRatio(cloudEngItems),
        },
        {
          id: 'sky-bridge',
          pathD: segmentsToSvgPath(skyBridgeSegs),
          strokeColor: '#9CC4BC',
          completedStrokeColor: '#426B62',
          completedRatio: devopsItems.some((m) => m.status === 'Completed') ? 1 : 0,
          dashed: true,
        },
        {
          id: 'devops',
          pathD: segmentsToSvgPath(devopsSegs),
          strokeColor: '#B8D4C3',
          completedStrokeColor: '#426B62',
          completedRatio: computeTrailCompletionRatio(devopsItems),
        },
      ],
      nodes,
      parentLinks: [],
      regionLabels,
      landmarkAnchors: {
        observatory: { x: 105, y: 382 },
        bridge: { x: 1110, y: 294 },
        towers: { x: 155, y: 154 },
      },
    };
  }

  // AI Frontier (Desktop 1200 x 620)
  const aiSegs: CubicSegment[] = [
    { p0: { x: 120, y: 492 }, p1: { x: 310, y: 448 }, p2: { x: 460, y: 365 }, p3: { x: 645, y: 298 } },
    { p0: { x: 645, y: 298 }, p1: { x: 805, y: 242 }, p2: { x: 925, y: 185 }, p3: { x: 1045, y: 148 } },
  ];
  const aiSampled = sampleCubicSegments(aiSegs, 80);

  // Pin ptit-graduation-2029 cleanly near the summit beacon, and space earlier milestones before it
  const gradIndex = islandMilestones.findIndex((m) => m.id === GRADUATION_MILESTONE_ID);
  const nonGrad = islandMilestones.filter((m) => m.id !== GRADUATION_MILESTONE_ID);
  const nonGradTs = distributeTValues(nonGrad.length, 0.14, 0.68);
  const pending: PendingTrailItem[] = [];

  nonGrad.forEach((m, idx) => {
    pending.push({
      milestone: m,
      nodePos: getSampledPointAt(aiSampled, nonGradTs[idx] ?? 0.35).point,
      trailId: 'ai-frontier',
      preferDirection: idx % 2 === 0 ? 'above' : 'below',
    });
  });

  if (gradIndex !== -1) {
    const gradMilestone = islandMilestones[gradIndex];
    pending.push({
      milestone: gradMilestone,
      nodePos: getSampledPointAt(aiSampled, 0.94).point,
      trailId: 'ai-frontier',
      preferDirection: 'below',
    });
  }

  const regionLabels = [
    {
      id: 'ai-infra-label',
      label: 'AI Infrastructure',
      sublabel: 'Hạ tầng GPU & Linux Compute',
      pos: { x: 235, y: 556 },
    },
    {
      id: 'ai-mlops-label',
      label: 'MLOps',
      sublabel: 'MLflow & K8s Pipelines',
      pos: { x: 560, y: 185 },
    },
    {
      id: 'ai-grad-label',
      label: 'Đồ án & Tốt nghiệp PTIT',
      sublabel: '15/09/2029',
      pos: { x: 995, y: 62 },
    },
  ];
  const obstacleRects = [
    ...regionLabels.map((rl) => makeRect(rl.pos.x, rl.pos.y, 134, 20, 8)),
    makeRect(165, 455, 40, 28, 8), // GPU compute pad
    makeRect(560, 270, 44, 34, 8), // AI research tower
    makeRect(1088, 118, 46, 38, 8), // graduation gate
  ];

  const nodes = placeTrailNodesWithCollisionAvoidance(
    pending,
    allMilestones,
    bounds,
    obstacleRects,
    aiSampled.pts,
    false,
  );

  return {
    islandId,
    viewBox: { width: viewWidth, height: viewHeight },
    trails: [
      {
        id: 'ai-frontier',
        pathD: segmentsToSvgPath(aiSegs),
        strokeColor: '#B8D4C3',
        completedStrokeColor: '#426B62',
        completedRatio: computeTrailCompletionRatio(islandMilestones),
      },
    ],
    nodes,
    parentLinks: [],
    regionLabels,
    landmarkAnchors: {
      computePad: { x: 165, y: 455 },
      lab: { x: 560, y: 270 },
      graduation: { x: 1088, y: 118 },
    },
  };
}

export function getJourneyDateBounds(): { start: string; end: string } {
  return { start: JOURNEY_START_DATE, end: GRADUATION_DATE };
}
