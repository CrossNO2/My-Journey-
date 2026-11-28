import { GRADUATION_DATE, JOURNEY_START_DATE } from '../data/initialData';
import { VI } from '../i18n/vi';
import type {
  CareerPhase,
  CompetitionTrail,
  DatePrecision,
  IslandId,
  JourneyLand,
  JourneySummary,
  Milestone,
} from '../types/journey';
import {
  CAREER_PHASES,
  COMPETITION_TRAILS,
  DATE_PRECISIONS,
  ISLAND_IDS,
  JOURNEY_LANDS,
  SUB_REGIONS,
} from '../types/journey';

const PHASE_ANCHOR_DATES: Record<CareerPhase, string> = {
  'Foundation (2026–2027)': '2027-04-01',
  'Cloud Engineer Intern (2027–2028)': '2027-12-15',
  'DevOps Engineer (2028–2029)': '2028-10-01',
  'AI Infrastructure / MLOps & Graduation (2029)': '2029-05-15',
};

const PRECISION_SORT_RANK: Record<DatePrecision, number> = {
  day: 0,
  month: 1,
  range: 2,
  quarter: 3,
  year: 4,
  undated: 5,
};

export interface IslandProgressSummary {
  islandId: IslandId;
  completedCount: number;
  totalCount: number;
  inProgressCount: number;
  percentage: number;
}

/**
 * Infers the structural granularity of a single date token ('day' | 'month' | 'quarter' | 'year' | 'undated'),
 * useful when a milestone uses 'range' precision over month or day endpoints.
 */
export function inferDateTokenGranularity(
  dateStr: string,
): Exclude<DatePrecision, 'range'> {
  const trimmed = dateStr.trim();
  if (!trimmed) return 'undated';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 'day';
  if (/^\d{4}-\d{2}$/.test(trimmed)) return 'month';
  if (/^\d{4}-Q[1-4]$/i.test(trimmed)) return 'quarter';
  if (/^\d{4}$/.test(trimmed)) return 'year';
  return 'day';
}

/**
 * Infers or normalizes the date precision for a milestone date string.
 */
export function inferDatePrecision(
  dateStr: string,
  explicitPrecision?: DatePrecision,
): DatePrecision {
  const trimmed = dateStr.trim();
  if (!trimmed || explicitPrecision === 'undated') {
    return 'undated';
  }
  if (explicitPrecision && DATE_PRECISIONS.includes(explicitPrecision)) {
    return explicitPrecision;
  }
  if (trimmed.includes('..')) {
    return 'range';
  }
  return inferDateTokenGranularity(trimmed);
}

function splitCombinedRangeToken(dateStr: string): [string, string] | null {
  const parts = dateStr.split('..').map((part) => part.trim()).filter(Boolean);
  if (parts.length === 2) {
    return [parts[0], parts[1]];
  }
  return null;
}

/**
 * Returns a canonical sortable YYYY-MM-DD anchor date for any milestone precision:
 * - 'day': exact YYYY-MM-DD
 * - 'month': 15th of the month (YYYY-MM-15)
 * - 'range': anchor of the start date token
 * - 'quarter': mid-month of the quarter (02-15, 05-15, 08-15, 11-15)
 * - 'year': mid-year (YYYY-07-01)
 * - 'undated': anchor date representing the milestone's career phase
 */
export function getMilestoneAnchorDate(
  dateStr: string,
  precision?: DatePrecision,
  phase?: CareerPhase,
): string {
  const resolved = inferDatePrecision(dateStr, precision);
  const trimmed = dateStr.trim();

  if (resolved === 'undated' || !trimmed) {
    return phase ? PHASE_ANCHOR_DATES[phase] : '2027-06-15';
  }

  const rangeParts = resolved === 'range' ? splitCombinedRangeToken(trimmed) : null;
  const targetToken = rangeParts ? rangeParts[0] : trimmed;
  const effectiveGranularity =
    resolved === 'range' ? inferDateTokenGranularity(targetToken) : resolved;

  if (effectiveGranularity === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(targetToken)) {
    return targetToken;
  }

  if (effectiveGranularity === 'month') {
    const match = /^(\d{4})-(\d{2})/.exec(targetToken);
    if (match) {
      return `${match[1]}-${match[2]}-15`;
    }
  }

  if (effectiveGranularity === 'quarter') {
    const match = /^(\d{4})-Q([1-4])$/i.exec(targetToken);
    if (match) {
      const quarterMidMonths: Record<string, string> = {
        '1': '02',
        '2': '05',
        '3': '08',
        '4': '11',
      };
      return `${match[1]}-${quarterMidMonths[match[2]]}-15`;
    }
  }

  if (effectiveGranularity === 'year') {
    const match = /^(\d{4})/.exec(targetToken);
    if (match) {
      return `${match[1]}-07-01`;
    }
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(targetToken)) return targetToken;
  if (/^\d{4}-\d{2}$/.test(targetToken)) return `${targetToken}-15`;
  const quarterFallback = /^(\d{4})-Q([1-4])$/i.exec(targetToken);
  if (quarterFallback) {
    const quarterMidMonths: Record<string, string> = { '1': '02', '2': '05', '3': '08', '4': '11' };
    return `${quarterFallback[1]}-${quarterMidMonths[quarterFallback[2]]}-15`;
  }
  if (/^\d{4}$/.test(targetToken)) return `${targetToken}-07-01`;

  return phase ? PHASE_ANCHOR_DATES[phase] : '2027-06-15';
}

/**
 * Sorts milestones chronologically across day, month, range, quarter, year, and undated precisions.
 */
export function compareMilestonesChronologically(a: Milestone, b: Milestone): number {
  const anchorA = getMilestoneAnchorDate(a.date, a.datePrecision, a.phase);
  const anchorB = getMilestoneAnchorDate(b.date, b.datePrecision, b.phase);
  const anchorDiff = anchorA.localeCompare(anchorB);
  if (anchorDiff !== 0) return anchorDiff;

  const precA = inferDatePrecision(a.date, a.datePrecision);
  const precB = inferDatePrecision(b.date, b.datePrecision);
  const precDiff = PRECISION_SORT_RANK[precA] - PRECISION_SORT_RANK[precB];
  if (precDiff !== 0) return precDiff;

  const endA = a.endDate
    ? getMilestoneAnchorDate(a.endDate, a.endDatePrecision ?? precA, a.phase)
    : anchorA;
  const endB = b.endDate
    ? getMilestoneAnchorDate(b.endDate, b.endDatePrecision ?? precB, b.phase)
    : anchorB;
  const endDiff = endA.localeCompare(endB);
  if (endDiff !== 0) return endDiff;

  if (Boolean(a.isMajor) !== Boolean(b.isMajor)) {
    return a.isMajor ? -1 : 1;
  }

  const phaseDiff = CAREER_PHASES.indexOf(a.phase) - CAREER_PHASES.indexOf(b.phase);
  if (phaseDiff !== 0) return phaseDiff;

  return a.title.localeCompare(b.title);
}

/**
 * Calculates milestone completion percentage (0-100), combining both
 * the milestone's own checklist items and any linked child sub-milestones.
 */
export function calculateMilestoneProgress(
  milestone: Milestone,
  allMilestones: Milestone[],
  visited: Set<string> = new Set(),
): number {
  if (milestone.status === 'Completed') {
    return 100;
  }

  if (visited.has(milestone.id)) {
    return 0;
  }

  const nextVisited = new Set(visited);
  nextVisited.add(milestone.id);

  const checklistTotal = milestone.checklist.length;
  const checklistDone = milestone.checklist.filter((item) => item.completed).length;

  const childMilestones = allMilestones.filter((m) => m.parentId === milestone.id);
  const childCount = childMilestones.length;
  const childProgressSum = childMilestones.reduce(
    (sum, child) => sum + calculateMilestoneProgress(child, allMilestones, nextVisited) / 100,
    0,
  );

  const totalUnits = checklistTotal + childCount;
  if (totalUnits === 0) {
    return milestone.status === 'In Progress' ? 25 : 0;
  }

  const completedUnits = checklistDone + childProgressSum;
  return Math.min(100, Math.round((completedUnits / totalUnits) * 100));
}

/**
 * Computes progress summary metrics for a specific island.
 */
export function calculateIslandProgress(
  milestones: Milestone[],
  islandId: IslandId,
): IslandProgressSummary {
  const islandMilestones = milestones.filter((m) => resolveMilestoneIsland(m) === islandId);
  const totalCount = islandMilestones.length;
  const completedCount = islandMilestones.filter((m) => m.status === 'Completed').length;
  const inProgressCount = islandMilestones.filter((m) => m.status === 'In Progress').length;
  const percentage =
    totalCount === 0
      ? 0
      : Math.round(
          islandMilestones.reduce(
            (sum, m) => sum + calculateMilestoneProgress(m, milestones),
            0,
          ) / totalCount,
        );

  return {
    islandId,
    completedCount,
    totalCount,
    inProgressCount,
    percentage,
  };
}

/**
 * Computes high-level journey metrics for the summary bar.
 */
export function calculateJourneySummary(
  milestones: Milestone[],
  referenceDate: Date = new Date(),
): JourneySummary {
  const totalCount = milestones.length;
  const completedCount = milestones.filter((m) => m.status === 'Completed').length;

  const overallProgress =
    totalCount === 0
      ? 0
      : Math.round(
          milestones.reduce(
            (sum, milestone) => sum + calculateMilestoneProgress(milestone, milestones),
            0,
          ) / totalCount,
        );

  const activeOrUpcoming = milestones
    .filter((m) => m.status !== 'Completed')
    .sort((a, b) => {
      const anchorA = getMilestoneAnchorDate(a.date, a.datePrecision, a.phase);
      const anchorB = getMilestoneAnchorDate(b.date, b.datePrecision, b.phase);
      const anchorDiff = anchorA.localeCompare(anchorB);
      if (anchorDiff !== 0) return anchorDiff;
      if (a.status !== b.status) {
        return a.status === 'In Progress' ? -1 : 1;
      }
      return compareMilestonesChronologically(a, b);
    });

  const nextMilestone = activeOrUpcoming[0] ?? null;

  const inProgressMilestones = milestones
    .filter((m) => m.status === 'In Progress')
    .sort(compareMilestonesChronologically);

  const completedMilestones = milestones
    .filter((m) => m.status === 'Completed')
    .sort((a, b) => compareMilestonesChronologically(b, a));

  const currentStage =
    inProgressMilestones[0]?.phase ??
    completedMilestones[0]?.phase ??
    nextMilestone?.phase ??
    'Foundation (2026–2027)';

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  ).getTime();
  const graduationMidnight = parseIsoDateLocal(GRADUATION_DATE).getTime();
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysRemaining = Math.max(0, Math.ceil((graduationMidnight - todayMidnight) / msPerDay));

  return {
    overallProgress,
    completedCount,
    totalCount,
    nextMilestone,
    currentStage,
    daysRemaining,
  };
}

const ROAD_ANCHOR_POINTS: ReadonlyArray<{ date: string; roadT: number }> = [
  { date: '2026-12-01', roadT: 0.06 },
  { date: '2027-03-31', roadT: 0.24 },
  { date: '2027-06-30', roadT: 0.34 },
  { date: '2027-12-31', roadT: 0.52 },
  { date: '2028-06-30', roadT: 0.64 },
  { date: '2028-12-31', roadT: 0.76 },
  { date: '2029-08-31', roadT: 0.89 },
  { date: '2029-09-15', roadT: 0.96 },
];

/**
 * Maps a milestone date onto a balanced piecewise chronological [0.06, 0.96] range
 * along the SVG journey path across the 2026–2029 career-year road segments.
 */
export function getNormalizedPathPosition(
  dateStr: string,
  startDate: string = JOURNEY_START_DATE,
  endDate: string = GRADUATION_DATE,
  precision?: DatePrecision,
  phase?: CareerPhase,
): number {
  const current = parseIsoDateLocal(
    getMilestoneAnchorDate(dateStr, precision, phase),
  ).getTime();

  if (Number.isNaN(current)) {
    return 0.5;
  }

  if (startDate !== JOURNEY_START_DATE || endDate !== GRADUATION_DATE) {
    const startMs = parseIsoDateLocal(getMilestoneAnchorDate(startDate)).getTime();
    const endMs = parseIsoDateLocal(getMilestoneAnchorDate(endDate)).getTime();
    if (endMs <= startMs) return 0.5;
    const clamped = Math.max(0, Math.min(1, (current - startMs) / (endMs - startMs)));
    return 0.06 + clamped * 0.90;
  }

  const first = ROAD_ANCHOR_POINTS[0];
  const last = ROAD_ANCHOR_POINTS[ROAD_ANCHOR_POINTS.length - 1];
  const firstMs = parseIsoDateLocal(first.date).getTime();
  const lastMs = parseIsoDateLocal(last.date).getTime();

  if (current <= firstMs) return first.roadT;
  if (current >= lastMs) return last.roadT;

  for (let i = 0; i < ROAD_ANCHOR_POINTS.length - 1; i += 1) {
    const segStart = ROAD_ANCHOR_POINTS[i];
    const segEnd = ROAD_ANCHOR_POINTS[i + 1];
    const startMs = parseIsoDateLocal(segStart.date).getTime();
    const endMs = parseIsoDateLocal(segEnd.date).getTime();

    if (current >= startMs && current <= endMs && endMs > startMs) {
      const ratio = (current - startMs) / (endMs - startMs);
      return segStart.roadT + ratio * (segEnd.roadT - segStart.roadT);
    }
  }

  return 0.5;
}

/**
 * Resolves which annual competition trail (if any) a milestone belongs to.
 */
export function resolveCompetitionTrail(milestone: Milestone): CompetitionTrail | null {
  if (milestone.competitionTrail && COMPETITION_TRAILS.includes(milestone.competitionTrail)) {
    return milestone.competitionTrail;
  }

  const source = `${milestone.id} ${milestone.title}`;
  if (/\bviettel\b/i.test(source)) return 'viettel';
  if (/\bicpc\b/i.test(source)) return 'icpc';
  if (/\bolp\s*ai\b|\bolpai\b/i.test(source)) return 'olpai';
  return null;
}

export function islandIdToJourneyLand(islandId: IslandId): JourneyLand {
  if (islandId === 'ai-frontier') return 'ai';
  return islandId;
}

/**
 * Resolves which of the Four Islands a milestone belongs to, honoring explicit `islandId`
 * first and falling back cleanly for unmigrated or custom milestones.
 */
export function resolveMilestoneIsland(milestone: Milestone): IslandId {
  if (milestone.islandId && ISLAND_IDS.includes(milestone.islandId)) {
    return milestone.islandId;
  }

  if (milestone.subRegion && SUB_REGIONS.includes(milestone.subRegion)) {
    return 'cloud';
  }

  if (
    milestone.competitionTrail ||
    milestone.category === 'Competitions' ||
    /\b(viettel|icpc|contest|arena)\b|\bolp\s*ai\b|\bolpai\b|cuộc\s+thi|đấu\s+trường/i.test(
      milestone.title,
    )
  ) {
    return 'arena';
  }

  if (milestone.land && JOURNEY_LANDS.includes(milestone.land)) {
    return milestone.land === 'ai' ? 'ai-frontier' : milestone.land;
  }

  if (
    milestone.phase === 'AI Infrastructure / MLOps & Graduation (2029)' ||
    /\b(mlflow|gpu|model\s+serving|ai\s+infrastructure|mlops|graduation)\b|tốt\s+nghiệp/i.test(
      milestone.title,
    )
  ) {
    return 'ai-frontier';
  }

  if (
    milestone.phase === 'Cloud Engineer Intern (2027–2028)' ||
    milestone.phase === 'DevOps Engineer (2028–2029)' ||
    /\b(aws|ec2|s3|vpc|iam|rds|docker|terraform|kubernetes|k8s|ci\/cd|gitops|observability|cloud|devops)\b/i.test(
      milestone.title,
    )
  ) {
    return 'cloud';
  }

  return 'foundation';
}

/**
 * Resolves which of the Four Lands a milestone belongs to for legacy JourneyMap compatibility.
 */
export function resolveMilestoneLand(milestone: Milestone): JourneyLand {
  if (milestone.islandId && ISLAND_IDS.includes(milestone.islandId)) {
    return islandIdToJourneyLand(milestone.islandId);
  }

  if (milestone.land && JOURNEY_LANDS.includes(milestone.land)) {
    return milestone.land;
  }

  return islandIdToJourneyLand(resolveMilestoneIsland(milestone));
}

/**
 * Computes the traveler's normalized road progress [0.06, 0.96] along the main career road
 * (`island !== 'arena'`) from actual milestone completions rather than the calendar date.
 */
export function computeCurrentRoadProgress(milestones: Milestone[]): number {
  const careerMilestones = milestones.filter((m) => resolveMilestoneIsland(m) !== 'arena');

  const completed = careerMilestones
    .filter((m) => m.status === 'Completed')
    .sort((a, b) => {
      const chrono = compareMilestonesChronologically(a, b);
      if (chrono !== 0) return chrono;
      if (a.id === 'ptit-graduation-2029') return 1;
      if (b.id === 'ptit-graduation-2029') return -1;
      return CAREER_PHASES.indexOf(a.phase) - CAREER_PHASES.indexOf(b.phase);
    });

  if (completed.length === 0) {
    return 0.06;
  }

  const latestCompleted = completed[completed.length - 1];
  const latestAnchor = getMilestoneAnchorDate(
    latestCompleted.date,
    latestCompleted.datePrecision,
    latestCompleted.phase,
  );
  const graduationCompleted = completed.find((m) => m.id === 'ptit-graduation-2029');
  if (
    graduationCompleted &&
    latestAnchor <=
      getMilestoneAnchorDate(
        graduationCompleted.date,
        graduationCompleted.datePrecision,
        graduationCompleted.phase,
      )
  ) {
    return 0.96;
  }

  const latestCompletedPos = getNormalizedPathPosition(
    latestCompleted.date,
    JOURNEY_START_DATE,
    GRADUATION_DATE,
    latestCompleted.datePrecision,
    latestCompleted.phase,
  );
  const latestPhaseIndex = CAREER_PHASES.indexOf(latestCompleted.phase);

  const nextActive = careerMilestones
    .filter((m) => {
      if (m.status !== 'In Progress') return false;
      const anchor = getMilestoneAnchorDate(m.date, m.datePrecision, m.phase);
      if (anchor.localeCompare(latestAnchor) < 0) return false;
      const phaseIndex = CAREER_PHASES.indexOf(m.phase);
      return phaseIndex >= latestPhaseIndex && phaseIndex <= latestPhaseIndex + 1;
    })
    .sort(compareMilestonesChronologically)[0];

  if (!nextActive) {
    return latestCompletedPos;
  }

  const activePos =
    nextActive.id === 'ptit-graduation-2029'
      ? 0.96
      : getNormalizedPathPosition(
          nextActive.date,
          JOURNEY_START_DATE,
          GRADUATION_DATE,
          nextActive.datePrecision,
          nextActive.phase,
        );
  if (activePos <= latestCompletedPos) {
    return latestCompletedPos;
  }

  return latestCompletedPos + (activePos - latestCompletedPos) * 0.45;
}

export function parseIsoDateLocal(isoDate: string): Date {
  const parts = isoDate.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = parts[2] ? Number(parts[2]) : undefined;

  if (Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12) {
    if (day !== undefined && Number.isInteger(day) && day >= 1 && day <= 31) {
      return new Date(year, month - 1, day);
    }
    if (parts.length === 2) {
      return new Date(year, month - 1, 15);
    }
  }
  return new Date(isoDate);
}

export function formatDisplayDate(dateStr: string, precision?: DatePrecision): string {
  const resolved = inferDatePrecision(dateStr, precision);
  const trimmed = dateStr.trim();

  if (resolved === 'undated' || !trimmed) {
    return VI.dates.undated;
  }

  if (resolved === 'range') {
    const parts = splitCombinedRangeToken(trimmed);
    if (parts) {
      return formatDateRange(parts[0], parts[1]);
    }
    const tokenGranularity = inferDateTokenGranularity(trimmed);
    return formatDisplayDate(trimmed, tokenGranularity);
  }

  if (resolved === 'year') {
    const match = /^(\d{4})/.exec(trimmed);
    return match ? match[1] : trimmed;
  }

  if (resolved === 'quarter') {
    const match = /^(\d{4})-Q([1-4])$/i.exec(trimmed);
    return match ? `Quý ${match[2]}/${match[1]}` : trimmed;
  }

  if (resolved === 'month') {
    const match = /^(\d{4})-(\d{2})/.exec(trimmed);
    if (match) {
      const monthNum = Number(match[2]);
      if (monthNum >= 1 && monthNum <= 12) {
        return `Tháng ${monthNum}/${match[1]}`;
      }
    }
  }

  const date = parseIsoDateLocal(trimmed);
  if (Number.isNaN(date.getTime())) return dateStr;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

export function formatDateRange(
  startDate: string,
  endDate?: string,
  precision?: DatePrecision,
  endPrecision?: DatePrecision,
): string {
  const startPrec = inferDatePrecision(startDate, precision);
  if (startPrec === 'undated' || !startDate.trim()) {
    return VI.dates.undatedFlexible;
  }

  if (startPrec === 'range') {
    const combined = splitCombinedRangeToken(startDate);
    if (combined) {
      return formatDateRange(combined[0], combined[1]);
    }
  }

  const effectiveStartPrec =
    startPrec === 'range' ? inferDateTokenGranularity(startDate) : startPrec;

  if (!endDate || endDate.trim() === '' || endDate === startDate) {
    return formatDisplayDate(startDate, effectiveStartPrec);
  }

  const rawEndPrec = inferDatePrecision(endDate, endPrecision ?? startPrec);
  const resolvedEndPrec =
    rawEndPrec === 'range' ? inferDateTokenGranularity(endDate) : rawEndPrec;

  if (effectiveStartPrec === 'month' && resolvedEndPrec === 'month') {
    const startMatch = /^(\d{4})-(\d{2})/.exec(startDate.trim());
    const endMatch = /^(\d{4})-(\d{2})/.exec(endDate.trim());
    if (startMatch && endMatch) {
      const sy = startMatch[1];
      const sm = Number(startMatch[2]);
      const ey = endMatch[1];
      const em = Number(endMatch[2]);
      if (sm >= 1 && sm <= 12 && em >= 1 && em <= 12) {
        if (sy === ey && sm === em) {
          return `Tháng ${sm}/${sy}`;
        }
        if (sy === ey) {
          return `Tháng ${sm}–${em}/${sy}`;
        }
        return `Tháng ${sm}/${sy} – Tháng ${em}/${ey}`;
      }
    }
  }

  if (effectiveStartPrec === 'day' && resolvedEndPrec === 'day') {
    const start = parseIsoDateLocal(startDate);
    const end = parseIsoDateLocal(endDate);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
        const d1 = String(start.getDate()).padStart(2, '0');
        const d2 = String(end.getDate()).padStart(2, '0');
        const mm = String(start.getMonth() + 1).padStart(2, '0');
        return `${d1}–${d2}/${mm}/${start.getFullYear()}`;
      }
      return `${formatDisplayDate(startDate, 'day')} – ${formatDisplayDate(endDate, 'day')}`;
    }
  }

  return `${formatDisplayDate(startDate, effectiveStartPrec)} – ${formatDisplayDate(endDate, resolvedEndPrec)}`;
}
