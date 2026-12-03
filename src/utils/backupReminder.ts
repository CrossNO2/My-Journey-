import { INITIAL_MILESTONES } from '../data/initialData';
import type { CompanionState } from '../types/companion';
import type { Milestone } from '../types/journey';

export const STORAGE_LAST_BACKUP_AT_KEY = 'my-journey-2029:lastBackupAt';
export const STORAGE_BACKUP_DISMISSED_AT_KEY = 'my-journey-2029:backupReminderDismissedAt';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
export const BACKUP_STALE_MS = 14 * MS_PER_DAY;
export const BACKUP_DISMISS_COOLDOWN_MS = 7 * MS_PER_DAY;

function parseStoredTimestampMs(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const asNumber = Number(trimmed);
    if (Number.isFinite(asNumber) && asNumber > 0) {
      return asNumber;
    }
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  } catch {
    return null;
  }
}

export function recordBackupTimestamp(now: Date = new Date()): string {
  const iso = now.toISOString();
  try {
    window.localStorage.setItem(STORAGE_LAST_BACKUP_AT_KEY, iso);
  } catch {
    // Ignore storage quota or private mode errors
  }
  return iso;
}

export function recordBackupDismissal(now: Date = new Date()): string {
  const iso = now.toISOString();
  try {
    window.localStorage.setItem(STORAGE_BACKUP_DISMISSED_AT_KEY, iso);
  } catch {
    // Ignore storage quota or private mode errors
  }
  return iso;
}

const INITIAL_BY_ID = new Map<string, Milestone>(
  INITIAL_MILESTONES.map((m) => [m.id, m]),
);

function milestoneDiffersFromInitial(m: Milestone, initial: Milestone): boolean {
  if (
    m.title !== initial.title ||
    m.status !== initial.status ||
    m.description !== initial.description ||
    m.date !== initial.date ||
    m.endDate !== initial.endDate ||
    (m.notes ?? '') !== (initial.notes ?? '') ||
    m.checklist.length !== initial.checklist.length
  ) {
    return true;
  }
  for (let i = 0; i < m.checklist.length; i += 1) {
    const a = m.checklist[i];
    const b = initial.checklist[i];
    if (!b || a.text !== b.text || a.completed !== b.completed) {
      return true;
    }
  }
  return false;
}

/**
 * Determines whether the user has accumulated meaningful progress or customizations
 * beyond the fresh starter roadmap.
 */
export function hasMeaningfulJourneyData(
  milestones: Milestone[],
  companionState: CompanionState,
): boolean {
  if (
    companionState.devlogs.length > 0 ||
    companionState.memories.length > 0 ||
    companionState.evidence.length > 0 ||
    companionState.weeklyLoad.examMode
  ) {
    return true;
  }

  if (milestones.length !== INITIAL_MILESTONES.length) {
    return true;
  }

  for (const milestone of milestones) {
    if (milestone.status === 'Completed') {
      return true;
    }
    if (milestone.checklist.some((item) => item.completed)) {
      return true;
    }
    const initial = INITIAL_BY_ID.get(milestone.id);
    if (!initial || milestoneDiffersFromInitial(milestone, initial)) {
      return true;
    }
  }

  return false;
}

export function getStoredLastBackupMs(): number | null {
  return parseStoredTimestampMs(STORAGE_LAST_BACKUP_AT_KEY);
}

export function getStoredBackupDismissedMs(): number | null {
  return parseStoredTimestampMs(STORAGE_BACKUP_DISMISSED_AT_KEY);
}

export function shouldShowBackupReminderFromTimestamps(
  milestones: Milestone[],
  companionState: CompanionState,
  lastBackupMs: number | null,
  dismissedMs: number | null,
  nowMs: number = Date.now(),
): boolean {
  if (!hasMeaningfulJourneyData(milestones, companionState)) {
    return false;
  }

  const isBackupStaleOrMissing =
    lastBackupMs === null || nowMs - lastBackupMs > BACKUP_STALE_MS;

  if (!isBackupStaleOrMissing) {
    return false;
  }

  if (dismissedMs !== null && nowMs - dismissedMs <= BACKUP_DISMISS_COOLDOWN_MS) {
    return false;
  }

  return true;
}

export function shouldShowBackupReminder(
  milestones: Milestone[],
  companionState: CompanionState,
  nowMs: number = Date.now(),
): boolean {
  return shouldShowBackupReminderFromTimestamps(
    milestones,
    companionState,
    getStoredLastBackupMs(),
    getStoredBackupDismissedMs(),
    nowMs,
  );
}
