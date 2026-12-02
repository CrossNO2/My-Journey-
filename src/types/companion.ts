export type DevlogMood = 'calm' | 'focused' | 'stretched' | 'proud';

export interface WeeklyLoadLog {
  weekKey: string;
  studyHours: number;
  contestHours: number;
  infraLabHours: number;
  sleepQuality: 1 | 2 | 3 | 4 | 5;
  energyScore: 1 | 2 | 3 | 4 | 5;
  examMode: boolean;
  examLabel?: string;
}

export interface WeeklyDevlog {
  id: string;
  weekKey: string;
  createdAt: string;
  updatedAt: string;
  wins: string[];
  blockers: string[];
  nextFocus: string;
  linkedMilestoneIds: string[];
  mood: DevlogMood;
}

export interface MemoryCapsule {
  id: string;
  milestoneId: string;
  title: string;
  story: string;
  dateStr: string;
  tags: string[];
}

export type EvidenceType =
  | 'github_repo'
  | 'certificate'
  | 'contest_result'
  | 'project_demo'
  | 'writeup';

export type EvidenceDomain =
  | 'foundations_ptit'
  | 'competitive_ai_icpc'
  | 'cloud_devops'
  | 'ai_infra_mlops';

export interface EvidenceItem {
  id: string;
  title: string;
  type: EvidenceType;
  domain: EvidenceDomain;
  url?: string;
  dateAchieved: string;
  impactSummary: string;
  milestoneIds: string[];
  pinnedForCv: boolean;
}

export interface CompanionState {
  version: 1;
  weeklyLoad: WeeklyLoadLog;
  devlogs: WeeklyDevlog[];
  memories: MemoryCapsule[];
  evidence: EvidenceItem[];
}
