export const MILESTONE_CATEGORIES = [
  'University',
  'Exams',
  'GPA',
  'Certifications',
  'Career',
  'Projects',
  'Competitions',
  'Personal',
] as const;

export type MilestoneCategory = (typeof MILESTONE_CATEGORIES)[number];

export const CAREER_PHASES = [
  'Foundation (2026–2027)',
  'Cloud Engineer Intern (2027–2028)',
  'DevOps Engineer (2028–2029)',
  'AI Infrastructure / MLOps & Graduation (2029)',
] as const;

export type CareerPhase = (typeof CAREER_PHASES)[number];

export const MILESTONE_STATUSES = ['Upcoming', 'In Progress', 'Completed'] as const;

export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const MILESTONE_PRIORITIES = ['Low', 'Medium', 'High'] as const;

export type MilestonePriority = (typeof MILESTONE_PRIORITIES)[number];

export const DATE_PRECISIONS = ['day', 'month', 'range', 'quarter', 'year', 'undated'] as const;

export type DatePrecision = (typeof DATE_PRECISIONS)[number];

export const ISLAND_IDS = ['foundation', 'arena', 'cloud', 'ai-frontier'] as const;

export type IslandId = (typeof ISLAND_IDS)[number];

export const SUB_REGIONS = ['cloud-eng', 'devops'] as const;

export type SubRegion = (typeof SUB_REGIONS)[number];

export const JOURNEY_LANDS = ['foundation', 'arena', 'cloud', 'ai'] as const;

export type JourneyLand = (typeof JOURNEY_LANDS)[number];

export const COMPETITION_TRAILS = ['viettel', 'icpc', 'olpai'] as const;

export type CompetitionTrail = (typeof COMPETITION_TRAILS)[number];

export const COMPETITION_ROLES = ['application', 'preparation', 'competition'] as const;

export type CompetitionRole = (typeof COMPETITION_ROLES)[number];

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface Milestone {
  id: string;
  title: string;
  shortLabel?: string;
  description: string;
  date: string;
  endDate?: string;
  dateDisplay?: string;
  datePrecision?: DatePrecision;
  endDatePrecision?: DatePrecision;
  category: MilestoneCategory;
  phase: CareerPhase;
  priority: MilestonePriority;
  status: MilestoneStatus;
  completedAt?: string;
  isMajor?: boolean;
  parentId?: string;
  islandId?: IslandId;
  subRegion?: SubRegion;
  land?: JourneyLand;
  competitionTrail?: CompetitionTrail;
  competitionYear?: number;
  competitionRole?: CompetitionRole;
  notes?: string;
  checklist: ChecklistItem[];
}

export interface CareerDestination {
  id: string;
  title: string;
  subtitle: string;
  period: string;
  phase: CareerPhase;
  description: string;
  focusAreas: string[];
  mapProgress: number;
  landmarkType: 'campus' | 'arena' | 'cloud' | 'devops' | 'summit' | 'graduation';
}

export type ViewMode = 'map' | 'timeline';

export interface JourneySummary {
  overallProgress: number;
  completedCount: number;
  totalCount: number;
  nextMilestone: Milestone | null;
  currentStage: string;
  daysRemaining: number;
}
