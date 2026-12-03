import { useEffect, useMemo, useState } from 'react';
import { CalendarOff, CheckSquare, Compass, Plus, Square, Trash2, Trophy, X } from 'lucide-react';
import {
  getCategoryLabel,
  getDatePrecisionLabel,
  getPhaseLabel,
  getPriorityLabel,
  getStatusLabel,
  VI,
} from '../i18n/vi';
import type {
  CareerPhase,
  ChecklistItem,
  CompetitionRole,
  CompetitionTrail,
  DatePrecision,
  IslandId,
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
  ISLAND_IDS,
  MILESTONE_CATEGORIES,
  MILESTONE_PRIORITIES,
  MILESTONE_STATUSES,
  SUB_REGIONS,
} from '../types/journey';
import {
  formatDateRange,
  getMilestoneAnchorDate,
  inferDatePrecision,
  inferDateTokenGranularity,
  islandIdToJourneyLand,
  resolveMilestoneIsland,
} from '../utils/progress';
import {
  COMPETITION_ROLE_LABELS,
  COMPETITION_TRAIL_META,
  ISLAND_META,
  SUB_REGION_META,
} from '../utils/theme';

interface MilestoneFormModalProps {
  initialMilestone?: Milestone | null;
  defaultIslandId?: IslandId;
  defaultParentId?: string;
  defaultDate?: string;
  allMilestones: Milestone[];
  onClose: () => void;
  onSave: (milestone: Milestone) => void;
}

const PRECISION_OPTIONS: Array<{ value: DatePrecision; label: string }> = [
  { value: 'day', label: getDatePrecisionLabel('day') },
  { value: 'month', label: getDatePrecisionLabel('month') },
  { value: 'range', label: getDatePrecisionLabel('range') },
  { value: 'quarter', label: getDatePrecisionLabel('quarter') },
  { value: 'year', label: getDatePrecisionLabel('year') },
  { value: 'undated', label: getDatePrecisionLabel('undated') },
];

const MONTH_OPTIONS = VI.dates.monthNames.map((label, idx) => ({
  value: String(idx + 1).padStart(2, '0'),
  label,
}));

const QUARTER_OPTIONS = VI.dates.quarterOptions;

const BASE_YEARS = ['2026', '2027', '2028', '2029', '2030'];

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function defaultYearForPhase(phase: CareerPhase): string {
  if (phase === 'Foundation (2026–2027)') return '2027';
  if (phase === 'Cloud Engineer Intern (2027–2028)') return '2027';
  if (phase === 'DevOps Engineer (2028–2029)') return '2028';
  return '2029';
}

function convertDateToPrecision(
  value: string,
  targetPrecision: DatePrecision,
  phase: CareerPhase,
  rangeGranularity: 'month' | 'day' = 'month',
): string {
  if (targetPrecision === 'undated' || !value.trim()) {
    return '';
  }

  const anchor = getMilestoneAnchorDate(value, undefined, phase);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(anchor);
  if (!match) return '';

  const [, y, m, d] = match;
  if (targetPrecision === 'day') return `${y}-${m}-${d}`;
  if (targetPrecision === 'month') return `${y}-${m}`;
  if (targetPrecision === 'range') {
    return rangeGranularity === 'day' ? `${y}-${m}-${d}` : `${y}-${m}`;
  }
  if (targetPrecision === 'quarter') {
    const q = Math.floor((Number(m) - 1) / 3) + 1;
    return `${y}-Q${q}`;
  }
  return y;
}

function isDateMatchingPrecision(
  value: string,
  precision: DatePrecision,
  rangeGranularity: 'month' | 'day' = 'month',
): boolean {
  if (precision === 'undated') return value === '';
  if (precision === 'day') return /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (precision === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
  if (precision === 'range') {
    return rangeGranularity === 'day'
      ? /^\d{4}-\d{2}-\d{2}$/.test(value)
      : /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
  }
  if (precision === 'quarter') return /^\d{4}-Q[1-4]$/.test(value);
  return /^\d{4}$/.test(value);
}

export function MilestoneFormModal({
  initialMilestone,
  defaultIslandId,
  defaultParentId,
  defaultDate,
  allMilestones,
  onClose,
  onSave,
}: MilestoneFormModalProps) {
  const isEditing = Boolean(initialMilestone);

  const defaultParent = useMemo(
    () => (defaultParentId ? allMilestones.find((m) => m.id === defaultParentId) : undefined),
    [allMilestones, defaultParentId],
  );

  const initialPrecision: DatePrecision = initialMilestone
    ? inferDatePrecision(initialMilestone.date, initialMilestone.datePrecision)
    : defaultDate
      ? inferDatePrecision(defaultDate)
      : 'undated';

  const initialRangeGranularity: 'month' | 'day' =
    initialMilestone && inferDateTokenGranularity(initialMilestone.date) === 'day'
      ? 'day'
      : 'month';

  const initialIsland: IslandId = initialMilestone
    ? resolveMilestoneIsland(initialMilestone)
    : (defaultIslandId ?? (defaultParent ? resolveMilestoneIsland(defaultParent) : 'foundation'));

  const initialComputedDateDisplay = initialMilestone
    ? formatDateRange(
        initialMilestone.date,
        initialMilestone.endDate,
        initialMilestone.datePrecision,
        initialMilestone.endDatePrecision,
      )
    : '';

  const [title, setTitle] = useState(initialMilestone?.title ?? '');
  const [description, setDescription] = useState(initialMilestone?.description ?? '');
  const [datePrecision, setDatePrecision] = useState<DatePrecision>(initialPrecision);
  const [rangeGranularity, setRangeGranularity] = useState<'month' | 'day'>(
    initialRangeGranularity,
  );
  const [date, setDate] = useState(
    initialMilestone
      ? initialPrecision === 'undated'
        ? ''
        : initialMilestone.date
      : (defaultDate ?? ''),
  );
  const [endDate, setEndDate] = useState(
    initialPrecision === 'undated' ? '' : (initialMilestone?.endDate ?? ''),
  );
  const [customDateDisplay, setCustomDateDisplay] = useState(
    initialMilestone?.dateDisplay &&
      initialMilestone.dateDisplay !== initialComputedDateDisplay
      ? initialMilestone.dateDisplay
      : '',
  );
  const [category, setCategory] = useState<MilestoneCategory>(
    initialMilestone?.category ?? defaultParent?.category ?? 'University',
  );
  const [phase, setPhase] = useState<CareerPhase>(
    initialMilestone?.phase ?? defaultParent?.phase ?? 'Foundation (2026–2027)',
  );
  const [priority, setPriority] = useState<MilestonePriority>(
    initialMilestone?.priority ?? 'Medium',
  );
  const [status, setStatus] = useState<MilestoneStatus>(initialMilestone?.status ?? 'Upcoming');
  const [islandId, setIslandId] = useState<IslandId>(initialIsland);
  const [subRegion, setSubRegion] = useState<SubRegion>(
    initialMilestone?.subRegion ?? defaultParent?.subRegion ?? 'cloud-eng',
  );
  const [competitionTrail, setCompetitionTrail] = useState<CompetitionTrail | ''>(
    initialMilestone?.competitionTrail ?? '',
  );
  const [competitionYear, setCompetitionYear] = useState<string>(
    initialMilestone?.competitionYear ? String(initialMilestone.competitionYear) : '',
  );
  const [competitionRole, setCompetitionRole] = useState<CompetitionRole | ''>(
    initialMilestone?.competitionRole ?? '',
  );
  const [isMajor, setIsMajor] = useState<boolean>(
    defaultParentId ? false : Boolean(initialMilestone?.isMajor),
  );
  const [parentId, setParentId] = useState<string>(
    initialMilestone?.parentId ?? defaultParentId ?? '',
  );
  const [notes, setNotes] = useState(initialMilestone?.notes ?? '');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(initialMilestone?.checklist ?? []);
  const [newChecklistText, setNewChecklistText] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const isArenaMode = islandId === 'arena' || Boolean(competitionTrail);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const yearOptions = useMemo(() => {
    const set = new Set(BASE_YEARS);
    const startYear = /^\d{4}/.exec(date)?.[0];
    const endYear = /^\d{4}/.exec(endDate)?.[0];
    if (startYear) set.add(startYear);
    if (endYear) set.add(endYear);
    return Array.from(set).sort();
  }, [date, endDate]);

  const availableParents = allMilestones.filter((m) => {
    if (initialMilestone && m.id === initialMilestone.id) return false;
    if (initialMilestone && m.parentId === initialMilestone.id) return false;
    return m.isMajor || !m.parentId;
  });

  const liveDatePreview = useMemo(() => {
    if (datePrecision === 'undated' || !date.trim()) {
      return VI.dates.undatedFlexible;
    }
    const endPrec =
      datePrecision === 'range' ? rangeGranularity : datePrecision;
    return formatDateRange(date, endDate || undefined, datePrecision, endPrec);
  }, [date, endDate, datePrecision, rangeGranularity]);

  const handlePrecisionChange = (nextPrecision: DatePrecision) => {
    setDatePrecision(nextPrecision);
    setValidationError(null);
    if (nextPrecision === 'undated') {
      setDate('');
      setEndDate('');
      return;
    }
    setDate((prev) => convertDateToPrecision(prev, nextPrecision, phase, rangeGranularity));
    setEndDate((prev) => convertDateToPrecision(prev, nextPrecision, phase, rangeGranularity));
  };

  const handleRangeGranularityChange = (nextGranularity: 'month' | 'day') => {
    setRangeGranularity(nextGranularity);
    setValidationError(null);
    setDate((prev) => convertDateToPrecision(prev, 'range', phase, nextGranularity));
    setEndDate((prev) => convertDateToPrecision(prev, 'range', phase, nextGranularity));
  };

  const handleMonthChange = (
    which: 'start' | 'end',
    part: 'year' | 'month',
    nextVal: string,
  ) => {
    setValidationError(null);
    const current = which === 'start' ? date : endDate;
    const setter = which === 'start' ? setDate : setEndDate;

    if (!nextVal) {
      if (which === 'end') setter('');
      return;
    }

    const match = /^(\d{4})-(\d{2})$/.exec(current);
    const fallbackYear =
      which === 'end' && /^\d{4}/.test(date) ? date.slice(0, 4) : defaultYearForPhase(phase);
    const fallbackMonth = which === 'end' && /^\d{4}-\d{2}/.test(date) ? date.slice(5, 7) : '01';
    const yearPart = part === 'year' ? nextVal : (match?.[1] ?? fallbackYear);
    const monthPart = part === 'month' ? nextVal : (match?.[2] ?? fallbackMonth);
    setter(`${yearPart}-${monthPart}`);
  };

  const handleQuarterChange = (
    which: 'start' | 'end',
    part: 'year' | 'quarter',
    nextVal: string,
  ) => {
    setValidationError(null);
    const current = which === 'start' ? date : endDate;
    const setter = which === 'start' ? setDate : setEndDate;

    if (!nextVal) {
      if (which === 'end') setter('');
      return;
    }

    const match = /^(\d{4})-(Q[1-4])$/.exec(current);
    const fallbackYear =
      which === 'end' && /^\d{4}/.test(date) ? date.slice(0, 4) : defaultYearForPhase(phase);
    const fallbackQuarter =
      which === 'end' && /^\d{4}-(Q[1-4])$/.test(date) ? date.slice(5, 7) : 'Q1';
    const yearPart = part === 'year' ? nextVal : (match?.[1] ?? fallbackYear);
    const quarterPart = part === 'quarter' ? nextVal : (match?.[2] ?? fallbackQuarter);
    setter(`${yearPart}-${quarterPart}`);
  };

  const handleAddChecklistItem = () => {
    const trimmed = newChecklistText.trim();
    if (!trimmed) return;
    setChecklist((prev) => [
      ...prev,
      { id: createId('chk'), text: trimmed, completed: false },
    ]);
    setNewChecklistText('');
  };

  const handleToggleChecklistDraft = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item)),
    );
  };

  const handleRemoveChecklistDraft = (id: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setValidationError(VI.formModal.validation.missingTitle);
      return;
    }

    let finalDate = '';
    let finalEndDate: string | undefined;
    let finalEndPrecision: DatePrecision | undefined;

    if (datePrecision !== 'undated') {
      if (!date || !isDateMatchingPrecision(date, datePrecision, rangeGranularity)) {
        const label =
          datePrecision === 'day'
            ? VI.formModal.validation.dateTargets.day
            : datePrecision === 'month'
              ? VI.formModal.validation.dateTargets.month
              : datePrecision === 'range'
                ? rangeGranularity === 'day'
                  ? VI.formModal.validation.dateTargets.rangeDay
                  : VI.formModal.validation.dateTargets.rangeMonth
                : datePrecision === 'quarter'
                  ? VI.formModal.validation.dateTargets.quarter
                  : VI.formModal.validation.dateTargets.year;
        setValidationError(
          `${VI.formModal.validation.missingDatePrefix} ${label}${VI.formModal.validation.missingDateSuffix}`,
        );
        return;
      }

      if (datePrecision === 'range' && !endDate) {
        setValidationError(VI.formModal.validation.missingEndPeriod);
        return;
      }

      if (endDate) {
        if (!isDateMatchingPrecision(endDate, datePrecision, rangeGranularity)) {
          setValidationError(VI.formModal.validation.incompleteEndPeriod);
          return;
        }
        if (endDate < date) {
          setValidationError(VI.formModal.validation.endBeforeStart);
          return;
        }
        if (endDate !== date) {
          finalEndDate = endDate;
          finalEndPrecision =
            datePrecision === 'range' ? rangeGranularity : datePrecision;
        }
      }

      finalDate = date;
    }

    let parsedCompetitionYear: number | undefined;
    if (isArenaMode && competitionYear.trim()) {
      const yearNum = Number(competitionYear.trim());
      if (!Number.isInteger(yearNum) || yearNum < 2000 || yearNum > 2100) {
        setValidationError(VI.formModal.validation.invalidCompYear);
        return;
      }
      parsedCompetitionYear = yearNum;
    }

    const computedDisplay = formatDateRange(
      finalDate,
      finalEndDate,
      datePrecision,
      finalEndPrecision,
    );

    const savedMilestone: Milestone = {
      id: initialMilestone?.id ?? createId('ms'),
      title: trimmedTitle,
      description: description.trim(),
      date: finalDate,
      endDate: finalEndDate,
      dateDisplay: customDateDisplay.trim() || computedDisplay,
      datePrecision,
      endDatePrecision: finalEndPrecision,
      category,
      phase,
      priority,
      status,
      completedAt:
        status === 'Completed'
          ? initialMilestone?.completedAt ?? new Date().toISOString()
          : undefined,
      isMajor: isMajor || undefined,
      parentId: !isMajor && parentId ? parentId : undefined,
      islandId,
      subRegion: islandId === 'cloud' ? subRegion : undefined,
      land: islandIdToJourneyLand(islandId),
      competitionTrail: competitionTrail || undefined,
      competitionYear: isArenaMode ? parsedCompetitionYear : undefined,
      competitionRole: isArenaMode && competitionRole ? competitionRole : undefined,
      notes: notes.trim() || undefined,
      checklist,
    };

    onSave(savedMilestone);
  };

  const startMonthMatch = /^(\d{4})-(\d{2})$/.exec(date);
  const endMonthMatch = /^(\d{4})-(\d{2})$/.exec(endDate);
  const startQuarterMatch = /^(\d{4})-(Q[1-4])$/.exec(date);
  const endQuarterMatch = /^(\d{4})-(Q[1-4])$/.exec(endDate);

  const isMonthInputActive =
    datePrecision === 'month' || (datePrecision === 'range' && rangeGranularity === 'month');
  const isDayInputActive =
    datePrecision === 'day' || (datePrecision === 'range' && rangeGranularity === 'day');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#233834]/35 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="milestone-form-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#B8D4C3] bg-[#F6FAF5] shadow-xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#B8D4C3]/75 bg-[#F6FAF5] px-6 py-4">
          <div>
            <h2
              id="milestone-form-title"
              className="font-serif-journal text-xl font-semibold text-[#426B62]"
            >
              {isEditing ? VI.formModal.editTitle : VI.formModal.createTitle}
            </h2>
            <p className="text-xs text-[#516B64]">
              {VI.formModal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={VI.formModal.closeAria}
            className="shrink-0 cursor-pointer rounded-xl border border-[#B8D4C3] bg-white p-2 text-[#516B64] transition-colors hover:bg-[#EAF2E8] hover:text-[#233834]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {validationError && (
              <div className="rounded-xl border border-[#D4ABA7] bg-[#F9EDED] px-4 py-2.5 text-xs font-medium text-[#8E413B]">
                {validationError}
              </div>
            )}

            {/* Title */}
            <div>
              <label htmlFor="ms-title" className="block text-xs font-semibold text-[#516B64]">
                {VI.formModal.titleLabel}
              </label>
              <input
                id="ms-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setValidationError(null);
                }}
                placeholder={VI.formModal.titlePlaceholder}
                className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-sm text-[#233834] placeholder-[#829B93] focus:border-[#426B62] focus:outline-none"
              />
            </div>

            {/* Description */}
            <div>
              <label htmlFor="ms-desc" className="block text-xs font-semibold text-[#516B64]">
                {VI.formModal.descLabel}
              </label>
              <textarea
                id="ms-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={VI.formModal.descPlaceholder}
                className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-sm text-[#233834] placeholder-[#829B93] focus:border-[#426B62] focus:outline-none"
              />
            </div>

            {/* Four Islands & Sub-Region / Competition Trail */}
            <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ms-island"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#516B64]"
                  >
                    <Compass className="h-3.5 w-3.5 text-[#729F91]" />
                    <span>{VI.formModal.islandLabel}</span>
                  </label>
                  <select
                    id="ms-island"
                    value={islandId}
                    onChange={(e) => setIslandId(e.target.value as IslandId)}
                    className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                  >
                    {ISLAND_IDS.map((id) => (
                      <option key={id} value={id}>
                        {ISLAND_META[id].label}
                      </option>
                    ))}
                  </select>
                </div>

                {islandId === 'cloud' ? (
                  <div>
                    <label
                      htmlFor="ms-subregion"
                      className="block text-xs font-semibold text-[#516B64]"
                    >
                      {VI.formModal.subRegionLabel}
                    </label>
                    <select
                      id="ms-subregion"
                      value={subRegion}
                      onChange={(e) => setSubRegion(e.target.value as SubRegion)}
                      className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    >
                      {SUB_REGIONS.map((sr) => (
                        <option key={sr} value={sr}>
                          {SUB_REGION_META[sr].label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="ms-trail"
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#516B64]"
                    >
                      <Trophy className="h-3.5 w-3.5 text-[#729F91]" />
                      <span>{VI.formModal.trailLabel}</span>
                    </label>
                    <select
                      id="ms-trail"
                      value={competitionTrail}
                      onChange={(e) => {
                        const nextTrail = e.target.value as CompetitionTrail | '';
                        setCompetitionTrail(nextTrail);
                        if (nextTrail) {
                          setIslandId('arena');
                          if (!competitionYear) {
                            const inferredYear = /^\d{4}/.exec(date)?.[0];
                            if (inferredYear) setCompetitionYear(inferredYear);
                          }
                        }
                      }}
                      className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    >
                      <option value="">{VI.formModal.trailNone}</option>
                      {COMPETITION_TRAILS.map((trailOption) => (
                        <option key={trailOption} value={trailOption}>
                          {COMPETITION_TRAIL_META[trailOption].label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {isArenaMode && (
                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#DCE9DD] pt-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="ms-comp-year"
                      className="block text-xs font-semibold text-[#516B64]"
                    >
                      {VI.formModal.compYearLabel}
                    </label>
                    <input
                      id="ms-comp-year"
                      type="number"
                      min={2000}
                      max={2100}
                      value={competitionYear}
                      onChange={(e) => {
                        setCompetitionYear(e.target.value);
                        setValidationError(null);
                      }}
                      placeholder={VI.formModal.compYearPlaceholder}
                      className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] placeholder-[#829B93] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ms-comp-role"
                      className="block text-xs font-semibold text-[#516B64]"
                    >
                      {VI.formModal.compRoleLabel}
                    </label>
                    <select
                      id="ms-comp-role"
                      value={competitionRole}
                      onChange={(e) => setCompetitionRole(e.target.value as CompetitionRole | '')}
                      className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    >
                      <option value="">{VI.formModal.compRoleUnspecified}</option>
                      {COMPETITION_ROLES.map((roleOption) => (
                        <option key={roleOption} value={roleOption}>
                          {COMPETITION_ROLE_LABELS[roleOption]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Date Precision Selector & Dynamic Schedule Inputs */}
            <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-4">
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#516B64]">
                    {VI.formModal.precisionLabel}
                  </label>
                  {datePrecision === 'range' && (
                    <div className="inline-flex rounded-lg border border-[#B8D4C3] bg-[#EAF2E8] p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => handleRangeGranularityChange('month')}
                        className={`cursor-pointer rounded-md px-2 py-0.5 transition-colors ${
                          rangeGranularity === 'month'
                            ? 'bg-white text-[#233834] shadow-2xs'
                            : 'text-[#516B64]'
                        }`}
                      >
                        {VI.formModal.rangeMonth}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRangeGranularityChange('day')}
                        className={`cursor-pointer rounded-md px-2 py-0.5 transition-colors ${
                          rangeGranularity === 'day'
                            ? 'bg-white text-[#233834] shadow-2xs'
                            : 'text-[#516B64]'
                        }`}
                      >
                        {VI.formModal.rangeDay}
                      </button>
                    </div>
                  )}
                </div>

                <div
                  role="radiogroup"
                  aria-label={VI.formModal.precisionGroupAria}
                  className="flex flex-wrap gap-1.5"
                >
                  {PRECISION_OPTIONS.map((opt) => {
                    const active = datePrecision === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handlePrecisionChange(opt.value)}
                        className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#426B62] bg-[#426B62] text-white'
                            : 'border-[#B8D4C3] bg-[#F6FAF5] text-[#516B64] hover:border-[#729F91] hover:text-[#233834]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {datePrecision === 'undated' && (
                <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#DCE9DD] bg-[#F6FAF5] px-3.5 py-2.5 text-xs text-[#516B64]">
                  <CalendarOff className="mt-0.5 h-4 w-4 shrink-0 text-[#729F91]" />
                  <span>
                    <strong className="text-[#233834]">{VI.formModal.undatedInfoTitle}</strong>{' '}
                    {VI.formModal.undatedInfoBody} <em>{VI.formModal.undatedInfoTag}</em>{' '}
                    {VI.formModal.undatedInfoSuffix}
                  </span>
                </div>
              )}

              {isDayInputActive && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ms-date" className="block text-xs font-semibold text-[#516B64]">
                      {datePrecision === 'range'
                        ? VI.formModal.startDateLabel
                        : VI.formModal.targetDateLabel}
                    </label>
                    <input
                      id="ms-date"
                      type="date"
                      value={/^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ''}
                      onChange={(e) => {
                        setDate(e.target.value);
                        setValidationError(null);
                      }}
                      className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ms-end-date"
                      className="block text-xs font-semibold text-[#516B64]"
                    >
                      {datePrecision === 'range'
                        ? VI.formModal.endDateRequiredLabel
                        : VI.formModal.endDateOptionalLabel}
                    </label>
                    <input
                      id="ms-end-date"
                      type="date"
                      value={/^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : ''}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        setValidationError(null);
                      }}
                      className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {isMonthInputActive && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <span className="block text-xs font-semibold text-[#516B64]">
                      {datePrecision === 'range'
                        ? VI.formModal.startMonthLabel
                        : VI.formModal.targetMonthLabel}
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <select
                        aria-label={VI.formModal.targetMonthLabel}
                        value={startMonthMatch?.[2] ?? ''}
                        onChange={(e) => handleMonthChange('start', 'month', e.target.value)}
                        className="w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                      >
                        <option value="">{VI.formModal.monthPlaceholder}</option>
                        {MONTH_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={VI.formModal.yearPlaceholder}
                        value={startMonthMatch?.[1] ?? ''}
                        onChange={(e) => handleMonthChange('start', 'year', e.target.value)}
                        className="w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                      >
                        <option value="">{VI.formModal.yearPlaceholder}</option>
                        {yearOptions.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="block text-xs font-semibold text-[#516B64]">
                        {datePrecision === 'range'
                          ? VI.formModal.endMonthRequiredLabel
                          : VI.formModal.endMonthOptionalLabel}
                      </span>
                      {endDate && datePrecision !== 'range' && (
                        <button
                          type="button"
                          onClick={() => setEndDate('')}
                          className="cursor-pointer text-[11px] font-semibold text-[#426B62] hover:underline"
                        >
                          {VI.formModal.clearBtn}
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <select
                        aria-label={VI.formModal.endMonthOptionalLabel}
                        value={endMonthMatch?.[2] ?? ''}
                        onChange={(e) => handleMonthChange('end', 'month', e.target.value)}
                        className="w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                      >
                        <option value="">
                          {datePrecision === 'range'
                            ? VI.formModal.monthPlaceholder
                            : VI.formModal.noneOption}
                        </option>
                        {MONTH_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={VI.formModal.yearPlaceholder}
                        value={endMonthMatch?.[1] ?? ''}
                        onChange={(e) => handleMonthChange('end', 'year', e.target.value)}
                        className="w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                      >
                        <option value="">
                          {datePrecision === 'range'
                            ? VI.formModal.yearPlaceholder
                            : VI.formModal.noneOption}
                        </option>
                        {yearOptions.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {datePrecision === 'quarter' && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <span className="block text-xs font-semibold text-[#516B64]">
                      {VI.formModal.targetQuarterLabel}
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <select
                        aria-label={VI.formModal.targetQuarterLabel}
                        value={startQuarterMatch?.[2] ?? ''}
                        onChange={(e) => handleQuarterChange('start', 'quarter', e.target.value)}
                        className="w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                      >
                        <option value="">{VI.formModal.quarterPlaceholder}</option>
                        {QUARTER_OPTIONS.map((q) => (
                          <option key={q.value} value={q.value}>
                            {q.label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={VI.formModal.yearPlaceholder}
                        value={startQuarterMatch?.[1] ?? ''}
                        onChange={(e) => handleQuarterChange('start', 'year', e.target.value)}
                        className="w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                      >
                        <option value="">{VI.formModal.yearPlaceholder}</option>
                        {yearOptions.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="block text-xs font-semibold text-[#516B64]">
                        {VI.formModal.endQuarterOptionalLabel}
                      </span>
                      {endDate && (
                        <button
                          type="button"
                          onClick={() => setEndDate('')}
                          className="cursor-pointer text-[11px] font-semibold text-[#426B62] hover:underline"
                        >
                          {VI.formModal.clearBtn}
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <select
                        aria-label={VI.formModal.endQuarterOptionalLabel}
                        value={endQuarterMatch?.[2] ?? ''}
                        onChange={(e) => handleQuarterChange('end', 'quarter', e.target.value)}
                        className="w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                      >
                        <option value="">{VI.formModal.noneOption}</option>
                        {QUARTER_OPTIONS.map((q) => (
                          <option key={q.value} value={q.value}>
                            {q.label}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label={VI.formModal.yearPlaceholder}
                        value={endQuarterMatch?.[1] ?? ''}
                        onChange={(e) => handleQuarterChange('end', 'year', e.target.value)}
                        className="w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                      >
                        <option value="">{VI.formModal.noneOption}</option>
                        {yearOptions.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {datePrecision === 'year' && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ms-year" className="block text-xs font-semibold text-[#516B64]">
                      {VI.formModal.targetYearLabel}
                    </label>
                    <select
                      id="ms-year"
                      value={/^\d{4}$/.test(date) ? date : ''}
                      onChange={(e) => {
                        setDate(e.target.value);
                        setValidationError(null);
                      }}
                      className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    >
                      <option value="">{VI.formModal.selectYearPlaceholder}</option>
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="ms-end-year"
                      className="block text-xs font-semibold text-[#516B64]"
                    >
                      {VI.formModal.endYearOptionalLabel}
                    </label>
                    <select
                      id="ms-end-year"
                      value={/^\d{4}$/.test(endDate) ? endDate : ''}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        setValidationError(null);
                      }}
                      className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    >
                      <option value="">{VI.formModal.noneOption}</option>
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Custom Date Display Preview / Override */}
              <div className="mt-3 border-t border-[#DCE9DD] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="ms-date-display"
                    className="block text-xs font-semibold text-[#516B64]"
                  >
                    {VI.formModal.customDateLabel}
                  </label>
                  <span className="text-[11px] text-[#516B64]">
                    {VI.formModal.previewPrefix}{' '}
                    <strong className="text-[#426B62]">{customDateDisplay.trim() || liveDatePreview}</strong>
                  </span>
                </div>
                <input
                  id="ms-date-display"
                  type="text"
                  value={customDateDisplay}
                  onChange={(e) => setCustomDateDisplay(e.target.value)}
                  placeholder={`${VI.formModal.autoPrefix} ${liveDatePreview}`}
                  className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-1.5 text-sm text-[#233834] placeholder-[#829B93] focus:border-[#426B62] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Category & Phase */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ms-category" className="block text-xs font-semibold text-[#516B64]">
                  {VI.formModal.categoryLabel}
                </label>
                <select
                  id="ms-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MilestoneCategory)}
                  className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:outline-none"
                >
                  {MILESTONE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {getCategoryLabel(cat)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ms-phase" className="block text-xs font-semibold text-[#516B64]">
                  {VI.formModal.phaseLabel}
                </label>
                <select
                  id="ms-phase"
                  value={phase}
                  onChange={(e) => setPhase(e.target.value as CareerPhase)}
                  className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:outline-none"
                >
                  {CAREER_PHASES.map((p) => (
                    <option key={p} value={p}>
                      {getPhaseLabel(p)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Priority & Status */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ms-priority" className="block text-xs font-semibold text-[#516B64]">
                  {VI.formModal.priorityLabel}
                </label>
                <select
                  id="ms-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as MilestonePriority)}
                  className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:outline-none"
                >
                  {MILESTONE_PRIORITIES.map((prio) => (
                    <option key={prio} value={prio}>
                      {getPriorityLabel(prio)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="ms-status" className="block text-xs font-semibold text-[#516B64]">
                  {VI.formModal.statusLabel}
                </label>
                <select
                  id="ms-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MilestoneStatus)}
                  className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:outline-none"
                >
                  {MILESTONE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {getStatusLabel(st)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Major Goal Toggle or Parent Goal Selector */}
            <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[#233834]">
                  <input
                    type="checkbox"
                    checked={isMajor}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsMajor(checked);
                      if (checked) setParentId('');
                    }}
                    className="h-4 w-4 rounded accent-[#426B62]"
                  />
                  <span>{VI.formModal.majorGoalCheckbox}</span>
                </label>
              </div>

              {!isMajor && (
                <div className="mt-3">
                  <label htmlFor="ms-parent" className="block text-xs font-semibold text-[#516B64]">
                    {VI.formModal.parentGoalLabel}
                  </label>
                  <select
                    id="ms-parent"
                    value={parentId}
                    onChange={(e) => setParentId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3.5 py-2 text-sm text-[#233834] focus:border-[#426B62] focus:outline-none"
                  >
                    <option value="">{VI.formModal.parentGoalStandalone}</option>
                    {availableParents.map((parent) => (
                      <option key={parent.id} value={parent.id}>
                        {parent.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Checklist Builder */}
            <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-4">
              <label htmlFor="ms-new-check" className="block text-xs font-semibold text-[#516B64]">
                {VI.formModal.checklistLabel}
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="ms-new-check"
                  type="text"
                  value={newChecklistText}
                  onChange={(e) => setNewChecklistText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddChecklistItem();
                    }
                  }}
                  placeholder={VI.formModal.checklistPlaceholder}
                  className="flex-1 rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-1.5 text-sm text-[#233834] placeholder-[#829B93] focus:border-[#426B62] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistItem}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-[#E3EFE8] px-3 py-1.5 text-xs font-semibold text-[#426B62] transition-colors hover:bg-[#D4E6DC]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{VI.formModal.addChecklistBtn}</span>
                </button>
              </div>

              {checklist.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {checklist.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE9DD] bg-[#F6FAF5] px-3 py-1.5 text-sm"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleChecklistDraft(item.id)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                      >
                        {item.completed ? (
                          <CheckSquare className="h-4 w-4 shrink-0 text-[#426B62]" />
                        ) : (
                          <Square className="h-4 w-4 shrink-0 text-[#729F91]" />
                        )}
                        <span
                          className={`truncate ${
                            item.completed ? 'text-[#516B64] line-through' : 'text-[#233834]'
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveChecklistDraft(item.id)}
                        aria-label={VI.formModal.removeChecklistAria(item.text)}
                        className="cursor-pointer rounded-lg p-1 text-[#729F91] hover:bg-[#F9EDED] hover:text-[#8E413B]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Optional Journal Notes & Arena Result / Reflection Guidance */}
            <div>
              <label htmlFor="ms-notes" className="block text-xs font-semibold text-[#516B64]">
                {isArenaMode ? VI.formModal.notesArenaLabel : VI.formModal.notesLabel}
              </label>
              {isArenaMode && (
                <p className="mt-1 rounded-xl border border-[#B4CED4] bg-[#E9F1F2]/75 px-3 py-2 text-[11px] leading-relaxed text-[#32545C]">
                  <strong>{VI.formModal.arenaGuideTitle}</strong> {VI.formModal.arenaGuideBody}
                </p>
              )}
              <textarea
                id="ms-notes"
                rows={isArenaMode ? 3 : 2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  isArenaMode ? VI.formModal.notesArenaPlaceholder : VI.formModal.notesPlaceholder
                }
                className="mt-1.5 w-full rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-sm text-[#233834] placeholder-[#829B93] focus:border-[#426B62] focus:outline-none"
              />
            </div>
          </div>

          {/* Pinned Form Actions */}
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#B8D4C3]/75 bg-[#F6FAF5] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[#B8D4C3] bg-white px-4 py-2 text-xs font-semibold text-[#516B64] transition-colors hover:bg-[#EAF2E8]"
            >
              {VI.formModal.cancel}
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-[#426B62] px-5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#34564E]"
            >
              {isEditing ? VI.formModal.saveChanges : VI.formModal.createMilestone}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
