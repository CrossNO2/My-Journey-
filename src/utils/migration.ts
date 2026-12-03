import type {
  CareerPhase,
  CompetitionRole,
  CompetitionTrail,
  DatePrecision,
  IslandId,
  JourneyLand,
  Milestone,
  MilestoneCategory,
  MilestonePriority,
  MilestoneStatus,
  SubRegion,
} from '../types/journey';
import {
  CAREER_PHASES,
  COMPETITION_ROLES,
  COMPETITION_TRAILS,
  DATE_PRECISIONS,
  ISLAND_IDS,
  JOURNEY_LANDS,
  MILESTONE_CATEGORIES,
  MILESTONE_PRIORITIES,
  MILESTONE_STATUSES,
  SUB_REGIONS,
} from '../types/journey';
import {
  formatDateRange,
  inferDatePrecision,
  inferDateTokenGranularity,
  islandIdToJourneyLand,
} from './progress';

export const LEGACY_BACKUP_STORAGE_KEY = 'journey_backup_v1';

const STARTER_SUBREGION_DEFAULTS: Record<string, SubRegion> = {
  'aws-cloud-foundation': 'cloud-eng',
  'aws-clf-c02-prep': 'cloud-eng',
  'iac-terraform-2027': 'cloud-eng',
  'aws-saa-c03-exam': 'cloud-eng',
  'terraform-associate-exam': 'cloud-eng',
  'aws-portfolio-project': 'cloud-eng',
  'cloud-engineer-internship': 'cloud-eng',
  'devops-foundations-2027': 'devops',
  'devops-iac-gitops': 'devops',
};

const COMPETITIONS_REGEX =
  /\b(viettel\s+digital\s+talent|viettel|icpc|olp\s*ai|olpai|contest|arena)\b|cuộc\s+thi|đấu\s+trường/i;
const AI_MLOPS_REGEX =
  /\b(mlflow|gpu|model\s+serving|ai\s+infrastructure|mlops|ptit\s+graduation)\b|tốt\s+nghiệp\s+ptit/i;
const CLOUD_DEVOPS_REGEX =
  /\b(aws|ec2|s3|vpc|iam|rds|docker|terraform|kubernetes|k8s|ci\/cd|gitops|observability|cloud|devops)\b/i;
const DEVOPS_SUBREGION_REGEX =
  /\b(docker|terraform|kubernetes|k8s|ci\/cd|gitops|observability|devops)\b/i;

export interface InferredIslandPlacement {
  islandId: IslandId;
  subRegion?: SubRegion;
}

/**
 * Deterministically infers the Four-Island placement (and Cloud Kingdom sub-region)
 * for a legacy or draft milestone using keywords, category, and career phase.
 */
export function inferIslandAndSubRegion(
  item: Partial<Milestone> & {
    id?: string;
    title?: string;
    description?: string;
    category?: string;
    phase?: string;
  },
): InferredIslandPlacement {
  const titleText = item.title ?? '';
  const descText = item.description ?? '';
  const phaseText = item.phase ?? '';
  const idText = item.id ?? '';
  const combinedText = `${idText} ${titleText} ${descText} ${phaseText}`;

  // 1. Competitions -> The Grand Arena
  if (
    item.category === 'Competitions' ||
    Boolean(item.competitionTrail) ||
    COMPETITIONS_REGEX.test(combinedText)
  ) {
    return { islandId: 'arena' };
  }

  // Guard Semester 1 Final Exams (whose legacy description mentions "Cloud/DevOps roadmap")
  if (
    idText === 'sem-1-final-exams' ||
    (item.category === 'Exams' &&
      !CLOUD_DEVOPS_REGEX.test(titleText) &&
      !AI_MLOPS_REGEX.test(titleText))
  ) {
    return { islandId: 'foundation' };
  }

  // 2. AI Infrastructure / MLOps & Graduation -> AI Frontier
  if (
    AI_MLOPS_REGEX.test(combinedText) ||
    phaseText === 'AI Infrastructure / MLOps & Graduation (2029)'
  ) {
    return { islandId: 'ai-frontier' };
  }

  // 3. Cloud / DevOps -> Cloud Kingdom (with cloud-eng vs devops sub-region)
  if (
    CLOUD_DEVOPS_REGEX.test(combinedText) ||
    phaseText === 'Cloud Engineer Intern (2027–2028)' ||
    phaseText === 'DevOps Engineer (2028–2029)'
  ) {
    const subRegion: SubRegion = DEVOPS_SUBREGION_REGEX.test(combinedText)
      ? 'devops'
      : 'cloud-eng';
    return { islandId: 'cloud', subRegion };
  }

  // 4. Default fallback -> Foundation Island
  return { islandId: 'foundation' };
}

function isValidSingleDateToken(date: string): boolean {
  return (
    /^\d{4}$/.test(date) ||
    /^\d{4}-Q[1-4]$/.test(date) ||
    /^\d{4}-(0[1-9]|1[0-2])$/.test(date) ||
    /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)
  );
}

function isValidDateForPrecision(date: string, precision?: DatePrecision): boolean {
  if (precision === 'undated') return date === '';
  if (precision === 'year') return /^\d{4}$/.test(date);
  if (precision === 'quarter') return /^\d{4}-Q[1-4]$/.test(date);
  if (precision === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(date);
  if (precision === 'day') return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date);
  if (precision === 'range') {
    if (date.includes('..')) {
      const parts = date.split('..').map((part) => part.trim());
      return parts.length === 2 && isValidSingleDateToken(parts[0]) && isValidSingleDateToken(parts[1]);
    }
    return isValidSingleDateToken(date);
  }

  return date === '' || isValidSingleDateToken(date);
}

/**
 * Validates whether an unknown record is either a legacy (v1/v2/v3) milestone
 * or a current Four-Island milestone.
 */
export function isLegacyOrValidMilestone(candidate: unknown): candidate is Milestone {
  if (!candidate || typeof candidate !== 'object') return false;
  const item = candidate as Record<string, unknown>;

  if (typeof item.id !== 'string' || item.id.trim() === '') return false;
  if (typeof item.title !== 'string' || item.title.trim() === '') return false;
  if (item.shortLabel !== undefined && typeof item.shortLabel !== 'string') return false;
  if (item.description !== undefined && typeof item.description !== 'string') return false;

  if (
    item.datePrecision !== undefined &&
    !DATE_PRECISIONS.includes(item.datePrecision as DatePrecision)
  ) {
    return false;
  }
  if (
    item.endDatePrecision !== undefined &&
    !DATE_PRECISIONS.includes(item.endDatePrecision as DatePrecision)
  ) {
    return false;
  }
  if (
    typeof item.date !== 'string' ||
    !isValidDateForPrecision(item.date, item.datePrecision as DatePrecision | undefined)
  ) {
    return false;
  }
  if (item.endDate !== undefined) {
    if (typeof item.endDate !== 'string') return false;
    if (
      item.endDate !== '' &&
      !isValidDateForPrecision(
        item.endDate,
        (item.endDatePrecision ?? item.datePrecision) as DatePrecision | undefined,
      )
    ) {
      return false;
    }
  }
  if (item.dateDisplay !== undefined && typeof item.dateDisplay !== 'string') {
    return false;
  }

  if (!MILESTONE_CATEGORIES.includes(item.category as MilestoneCategory)) return false;
  if (!CAREER_PHASES.includes(item.phase as CareerPhase)) return false;
  if (!MILESTONE_PRIORITIES.includes(item.priority as MilestonePriority)) return false;
  if (!MILESTONE_STATUSES.includes(item.status as MilestoneStatus)) return false;
  if (item.completedAt !== undefined && typeof item.completedAt !== 'string') return false;

  if (item.islandId !== undefined && !ISLAND_IDS.includes(item.islandId as IslandId)) {
    return false;
  }
  if (item.subRegion !== undefined && !SUB_REGIONS.includes(item.subRegion as SubRegion)) {
    return false;
  }
  if (item.land !== undefined && !JOURNEY_LANDS.includes(item.land as JourneyLand)) {
    return false;
  }
  if (
    item.competitionTrail !== undefined &&
    !COMPETITION_TRAILS.includes(item.competitionTrail as CompetitionTrail)
  ) {
    return false;
  }
  if (
    item.competitionYear !== undefined &&
    (typeof item.competitionYear !== 'number' ||
      !Number.isInteger(item.competitionYear) ||
      item.competitionYear < 2000 ||
      item.competitionYear > 2100)
  ) {
    return false;
  }
  if (
    item.competitionRole !== undefined &&
    !COMPETITION_ROLES.includes(item.competitionRole as CompetitionRole)
  ) {
    return false;
  }

  if (item.checklist !== undefined) {
    if (!Array.isArray(item.checklist)) return false;
    const validChecklist = item.checklist.every((chk) => {
      if (!chk || typeof chk !== 'object') return false;
      const c = chk as Record<string, unknown>;
      return (
        typeof c.id === 'string' &&
        typeof c.text === 'string' &&
        typeof c.completed === 'boolean'
      );
    });
    if (!validChecklist) return false;
  }

  return true;
}

function normalizeSingleMilestone(raw: Milestone): Milestone {
  const rawDate = raw.date.trim();
  const datePrecision = inferDatePrecision(rawDate, raw.datePrecision);
  const normalizedDate = datePrecision === 'undated' ? '' : rawDate;
  const rawEndDate = raw.endDate?.trim();
  const normalizedEndDate =
    datePrecision === 'undated' || !rawEndDate ? undefined : rawEndDate;

  const fallbackEndPrec =
    datePrecision === 'range'
      ? inferDateTokenGranularity(normalizedEndDate ?? '')
      : datePrecision;
  const endDatePrecision = normalizedEndDate
    ? inferDatePrecision(normalizedEndDate, raw.endDatePrecision ?? fallbackEndPrec)
    : undefined;

  const hasExplicitIsland = Boolean(raw.islandId && ISLAND_IDS.includes(raw.islandId));
  const inferred = inferIslandAndSubRegion(raw);

  const islandId: IslandId = hasExplicitIsland ? raw.islandId! : inferred.islandId;

  let subRegion: SubRegion | undefined;
  if (islandId === 'cloud') {
    if (raw.subRegion && SUB_REGIONS.includes(raw.subRegion)) {
      subRegion = raw.subRegion;
    } else if (STARTER_SUBREGION_DEFAULTS[raw.id]) {
      subRegion = STARTER_SUBREGION_DEFAULTS[raw.id];
    } else {
      subRegion = inferred.subRegion ?? 'cloud-eng';
    }
  }

  const computedDateDisplay = formatDateRange(
    normalizedDate,
    normalizedEndDate,
    datePrecision,
    endDatePrecision,
  );
  const dateDisplay =
    raw.dateDisplay && raw.dateDisplay.trim() !== ''
      ? raw.dateDisplay.trim()
      : computedDateDisplay;

  return {
    ...raw,
    description: raw.description ?? '',
    date: normalizedDate,
    endDate: normalizedEndDate,
    datePrecision,
    endDatePrecision,
    dateDisplay,
    islandId,
    subRegion,
    land: islandIdToJourneyLand(islandId),
    completedAt: typeof raw.completedAt === 'string' && raw.completedAt.trim() ? raw.completedAt.trim() : undefined,
    checklist: Array.isArray(raw.checklist) ? raw.checklist : [],
  };
}

/**
 * Migrates legacy v1/pre-island or current milestone payloads into normalized
 * Four-Island milestones, optionally snapshotting pre-island data to localStorage
 * under `journey_backup_v1` before transforming.
 */
export function migrateMilestones(
  rawData: unknown,
  options?: { backupToStorage?: boolean },
): Milestone[] {
  let candidateList: unknown = rawData;
  if (rawData && typeof rawData === 'object' && !Array.isArray(rawData)) {
    candidateList = (rawData as Record<string, unknown>).milestones;
  }

  if (!Array.isArray(candidateList)) {
    return [];
  }

  const isLegacyArray = candidateList.some((entry) => {
    if (!entry || typeof entry !== 'object') return false;
    const obj = entry as Record<string, unknown>;
    return typeof obj.islandId !== 'string' || !ISLAND_IDS.includes(obj.islandId as IslandId);
  });

  if (isLegacyArray && options?.backupToStorage && typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem(LEGACY_BACKUP_STORAGE_KEY) === null) {
        window.localStorage.setItem(LEGACY_BACKUP_STORAGE_KEY, JSON.stringify(rawData));
      }
    } catch {
      // Ignore storage quota/availability errors
    }
  }

  const migrated: Milestone[] = [];
  for (const candidate of candidateList) {
    if (isLegacyOrValidMilestone(candidate)) {
      migrated.push(normalizeSingleMilestone(candidate));
    }
  }

  return migrated;
}
