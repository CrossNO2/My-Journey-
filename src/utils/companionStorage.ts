import type {
  CompanionState,
  DevlogMood,
  EvidenceDomain,
  EvidenceItem,
  EvidenceType,
  MemoryCapsule,
  WeeklyDevlog,
  WeeklyLoadLog,
} from '../types/companion';
import type { Milestone } from '../types/journey';
import {
  formatDateRange,
  getMilestoneAnchorDate,
  inferDatePrecision,
  resolveMilestoneIsland,
} from './progress';

export const STORAGE_COMPANION_KEY = 'my-journey-2029:companion';

const VALID_MOODS: ReadonlySet<DevlogMood> = new Set([
  'calm',
  'focused',
  'stretched',
  'proud',
]);

const VALID_EVIDENCE_TYPES: ReadonlySet<EvidenceType> = new Set([
  'github_repo',
  'certificate',
  'contest_result',
  'project_demo',
  'writeup',
]);

const VALID_EVIDENCE_DOMAINS: ReadonlySet<EvidenceDomain> = new Set([
  'foundations_ptit',
  'competitive_ai_icpc',
  'cloud_devops',
  'ai_infra_mlops',
]);

export function getCurrentWeekKey(date: Date = new Date()): string {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function createDefaultWeeklyLoad(weekKey: string = getCurrentWeekKey()): WeeklyLoadLog {
  return {
    weekKey,
    studyHours: 20,
    contestHours: 6,
    infraLabHours: 8,
    sleepQuality: 4,
    energyScore: 4,
    examMode: false,
    examLabel: '',
  };
}

export function createDefaultCompanionState(): CompanionState {
  return {
    version: 1,
    weeklyLoad: createDefaultWeeklyLoad(),
    devlogs: [],
    memories: [],
    evidence: [],
  };
}

function clampScale(value: unknown, fallback: 1 | 2 | 3 | 4 | 5): 1 | 2 | 3 | 4 | 5 {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num);
  if (rounded <= 1) return 1;
  if (rounded === 2) return 2;
  if (rounded === 3) return 3;
  if (rounded === 4) return 4;
  return 5;
}

function clampHours(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(60, Math.round(num)));
}

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

function sanitizeWeeklyLoad(raw: unknown): WeeklyLoadLog {
  const defaults = createDefaultWeeklyLoad();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  return {
    weekKey:
      typeof obj.weekKey === 'string' && obj.weekKey.trim()
        ? obj.weekKey.trim()
        : defaults.weekKey,
    studyHours: clampHours(obj.studyHours, defaults.studyHours),
    contestHours: clampHours(obj.contestHours, defaults.contestHours),
    infraLabHours: clampHours(obj.infraLabHours, defaults.infraLabHours),
    sleepQuality: clampScale(obj.sleepQuality, defaults.sleepQuality),
    energyScore: clampScale(obj.energyScore, defaults.energyScore),
    examMode: typeof obj.examMode === 'boolean' ? obj.examMode : defaults.examMode,
    examLabel: typeof obj.examLabel === 'string' ? obj.examLabel : defaults.examLabel,
  };
}

function sanitizeDevlogs(raw: unknown): WeeklyDevlog[] {
  if (!Array.isArray(raw)) return [];
  const results: WeeklyDevlog[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    const mood: DevlogMood =
      typeof obj.mood === 'string' && VALID_MOODS.has(obj.mood as DevlogMood)
        ? (obj.mood as DevlogMood)
        : 'focused';
    results.push({
      id: obj.id,
      weekKey:
        typeof obj.weekKey === 'string' && obj.weekKey.trim()
          ? obj.weekKey.trim()
          : getCurrentWeekKey(),
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt
          ? obj.createdAt
          : new Date().toISOString(),
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt
          ? obj.updatedAt
          : new Date().toISOString(),
      wins: sanitizeStringArray(obj.wins),
      blockers: sanitizeStringArray(obj.blockers),
      nextFocus: typeof obj.nextFocus === 'string' ? obj.nextFocus.trim() : '',
      linkedMilestoneIds: sanitizeStringArray(obj.linkedMilestoneIds),
      mood,
    });
  }
  return results;
}

function sanitizeMemories(raw: unknown): MemoryCapsule[] {
  if (!Array.isArray(raw)) return [];
  const results: MemoryCapsule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (
      typeof obj.id !== 'string' ||
      !obj.id.trim() ||
      typeof obj.milestoneId !== 'string' ||
      !obj.milestoneId.trim()
    ) {
      continue;
    }
    results.push({
      id: obj.id,
      milestoneId: obj.milestoneId,
      title: typeof obj.title === 'string' ? obj.title.trim() : 'Ký ức hành trình',
      story: typeof obj.story === 'string' ? obj.story.trim() : '',
      dateStr:
        typeof obj.dateStr === 'string' && obj.dateStr.trim()
          ? obj.dateStr.trim()
          : new Date().toISOString().slice(0, 10),
      tags: sanitizeStringArray(obj.tags),
    });
  }
  return results;
}

function sanitizeEvidence(raw: unknown): EvidenceItem[] {
  if (!Array.isArray(raw)) return [];
  const results: EvidenceItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim() || typeof obj.title !== 'string') {
      continue;
    }
    const type: EvidenceType =
      typeof obj.type === 'string' && VALID_EVIDENCE_TYPES.has(obj.type as EvidenceType)
        ? (obj.type as EvidenceType)
        : 'project_demo';
    const domain: EvidenceDomain =
      typeof obj.domain === 'string' && VALID_EVIDENCE_DOMAINS.has(obj.domain as EvidenceDomain)
        ? (obj.domain as EvidenceDomain)
        : 'cloud_devops';
    results.push({
      id: obj.id,
      title: obj.title.trim(),
      type,
      domain,
      url: typeof obj.url === 'string' && obj.url.trim() ? obj.url.trim() : undefined,
      dateAchieved:
        typeof obj.dateAchieved === 'string' && obj.dateAchieved.trim()
          ? obj.dateAchieved.trim()
          : new Date().toISOString().slice(0, 10),
      impactSummary: typeof obj.impactSummary === 'string' ? obj.impactSummary.trim() : '',
      milestoneIds: sanitizeStringArray(obj.milestoneIds),
      pinnedForCv: typeof obj.pinnedForCv === 'boolean' ? obj.pinnedForCv : false,
    });
  }
  return results;
}

export function loadCompanionState(): CompanionState {
  const fallback = createDefaultCompanionState();
  try {
    const raw = window.localStorage.getItem(STORAGE_COMPANION_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const obj = parsed as Record<string, unknown>;
    return {
      version: 1,
      weeklyLoad: sanitizeWeeklyLoad(obj.weeklyLoad),
      devlogs: sanitizeDevlogs(obj.devlogs),
      memories: sanitizeMemories(obj.memories),
      evidence: sanitizeEvidence(obj.evidence),
    };
  } catch {
    return fallback;
  }
}

export function saveCompanionState(state: CompanionState): void {
  try {
    window.localStorage.setItem(STORAGE_COMPANION_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export type WorkloadLevel = 'sustainable' | 'warning' | 'overload';

export interface WorkloadConflict {
  id: string;
  academicMilestone: Milestone;
  concurrentMilestone: Milestone;
  overlapDescription: string;
}

export interface WorkloadAnalysis {
  totalHours: number;
  loadIndex: number;
  level: WorkloadLevel;
  conflicts: WorkloadConflict[];
  recommendation: string;
}

function getMilestoneWindowMs(milestone: Milestone): [number, number] | null {
  const precision = inferDatePrecision(milestone.date, milestone.datePrecision);
  if (precision === 'undated') return null;

  const startAnchor = getMilestoneAnchorDate(
    milestone.date,
    milestone.datePrecision,
    milestone.phase,
  );
  const startMs = Date.parse(`${startAnchor}T00:00:00Z`);
  if (Number.isNaN(startMs)) return null;

  const endAnchor = milestone.endDate
    ? getMilestoneAnchorDate(milestone.endDate, milestone.endDatePrecision, milestone.phase)
    : startAnchor;
  const parsedEnd = Date.parse(`${endAnchor}T23:59:59Z`);
  const endMs = Number.isNaN(parsedEnd) ? startMs : Math.max(startMs, parsedEnd);

  // Add a ±14 day buffer around single-point or short milestones to catch nearby schedule pressure
  const bufferMs = 14 * 86400000;
  return [startMs - bufferMs, endMs + bufferMs];
}

function isAcademicOrExamMilestone(milestone: Milestone): boolean {
  if (milestone.status === 'Completed') return false;
  const island = resolveMilestoneIsland(milestone);
  return (
    island === 'foundation' ||
    milestone.category === 'Exams' ||
    milestone.category === 'University' ||
    milestone.category === 'GPA'
  );
}

function isContestOrInfraMilestone(milestone: Milestone): boolean {
  if (milestone.status === 'Completed') return false;
  const island = resolveMilestoneIsland(milestone);
  return (
    island === 'arena' ||
    island === 'cloud' ||
    island === 'ai-frontier' ||
    milestone.category === 'Competitions'
  );
}

export function computeWorkloadAnalysis(
  milestones: Milestone[],
  weeklyLoad: WeeklyLoadLog,
): WorkloadAnalysis {
  const totalHours =
    weeklyLoad.studyHours + weeklyLoad.contestHours + weeklyLoad.infraLabHours;

  const hoursScore = Math.min(68, (totalHours / 55) * 68);
  const recoveryPenalty =
    (5 - weeklyLoad.sleepQuality) * 4.5 + (5 - weeklyLoad.energyScore) * 4;
  const examPenalty =
    weeklyLoad.examMode && weeklyLoad.contestHours + weeklyLoad.infraLabHours > 8 ? 10 : 0;

  const loadIndex = Math.max(
    0,
    Math.min(100, Math.round(hoursScore + recoveryPenalty + examPenalty)),
  );

  const level: WorkloadLevel =
    loadIndex < 55 ? 'sustainable' : loadIndex < 78 ? 'warning' : 'overload';

  const academicList = milestones.filter(isAcademicOrExamMilestone);
  const concurrentList = milestones.filter(isContestOrInfraMilestone);

  const conflicts: WorkloadConflict[] = [];
  const seenPairs = new Set<string>();

  for (const academic of academicList) {
    const academicWindow = getMilestoneWindowMs(academic);
    if (!academicWindow) continue;

    for (const concurrent of concurrentList) {
      if (academic.id === concurrent.id) continue;
      const pairKey = `${academic.id}::${concurrent.id}`;
      if (seenPairs.has(pairKey)) continue;

      const concurrentWindow = getMilestoneWindowMs(concurrent);
      if (!concurrentWindow) continue;

      const overlaps =
        academicWindow[0] <= concurrentWindow[1] &&
        concurrentWindow[0] <= academicWindow[1];

      if (overlaps) {
        seenPairs.add(pairKey);
        const acadDate =
          academic.dateDisplay?.trim() ||
          formatDateRange(
            academic.date,
            academic.endDate,
            academic.datePrecision,
            academic.endDatePrecision,
          );
        const concDate =
          concurrent.dateDisplay?.trim() ||
          formatDateRange(
            concurrent.date,
            concurrent.endDate,
            concurrent.datePrecision,
            concurrent.endDatePrecision,
          );
        conflicts.push({
          id: pairKey,
          academicMilestone: academic,
          concurrentMilestone: concurrent,
          overlapDescription: `${acadDate} ↔ ${concDate}`,
        });
      }
    }
  }

  // Prioritize Exams & High-priority conflicts, cap at 5
  conflicts.sort((a, b) => {
    const aExam = a.academicMilestone.category === 'Exams' ? 0 : 1;
    const bExam = b.academicMilestone.category === 'Exams' ? 0 : 1;
    if (aExam !== bExam) return aExam - bExam;
    const aHigh = a.concurrentMilestone.priority === 'High' ? 0 : 1;
    const bHigh = b.concurrentMilestone.priority === 'High' ? 0 : 1;
    return aHigh - bHigh;
  });

  const topConflicts = conflicts.slice(0, 5);

  let recommendation =
    'Nhịp độ hiện tại đang cân bằng. Duy trì giấc ngủ 7–8h và giữ 1–2 buổi lab nhẹ cuối tuần.';
  if (weeklyLoad.examMode) {
    recommendation =
      'Chế độ Mùa Thi PTIT đang bật: ưu tiên ôn đề cương & GPA, tạm giảm lab/thi đấu xuống dưới 8h/tuần.';
  } else if (level === 'overload') {
    recommendation =
      'Cảnh báo quá tải: tổng giờ hoặc mức phục hồi đang căng. Hãy cắt bớt 20–30% khối lượng lab/luyện đề trong 7 ngày tới.';
  } else if (level === 'warning') {
    recommendation =
      'Tải đang ở ngưỡng cần lưu ý: tránh mở thêm đầu việc mới và ưu tiên hoàn thành 1 cột mốc trọng tâm.';
  }

  return {
    totalHours,
    loadIndex,
    level,
    conflicts: topConflicts,
    recommendation,
  };
}
