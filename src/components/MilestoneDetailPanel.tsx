import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Edit3,
  ExternalLink,
  GitBranch,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  getCategoryLabel,
  getPhaseLabel,
  getPriorityLabel,
  getStatusLabel,
  VI,
} from '../i18n/vi';
import type { EvidenceItem, MemoryCapsule } from '../types/companion';
import type { Milestone, MilestoneStatus } from '../types/journey';
import { MILESTONE_STATUSES } from '../types/journey';
import {
  calculateMilestoneProgress,
  compareMilestonesChronologically,
  formatDateRange,
  resolveCompetitionTrail,
  resolveMilestoneIsland,
} from '../utils/progress';
import {
  CATEGORY_STYLES,
  COMPETITION_ROLE_LABELS,
  COMPETITION_TRAIL_META,
  ISLAND_META,
  PRIORITY_STYLES,
  STATUS_STYLES,
  SUB_REGION_META,
} from '../utils/theme';

interface MilestoneDetailPanelProps {
  milestone: Milestone;
  allMilestones: Milestone[];
  memories?: MemoryCapsule[];
  evidence?: EvidenceItem[];
  onAddMemory?: (memory: Omit<MemoryCapsule, 'id'>) => void;
  onDeleteMemory?: (memoryId: string) => void;
  onClose: () => void;
  onEdit: (milestone: Milestone) => void;
  onUpdateMilestone: (updated: Milestone) => void;
  onDelete: (milestoneId: string) => void;
  onToggleChecklistItem: (milestoneId: string, itemId: string) => void;
  onChangeStatus: (milestoneId: string, status: MilestoneStatus) => void;
  onAddSubMilestone: (parentMilestone: Milestone) => void;
  onSelectMilestone: (milestone: Milestone) => void;
}

export function MilestoneDetailPanel({
  milestone,
  allMilestones,
  memories = [],
  evidence = [],
  onAddMemory,
  onDeleteMemory,
  onClose,
  onEdit,
  onUpdateMilestone,
  onDelete,
  onToggleChecklistItem,
  onChangeStatus,
  onAddSubMilestone,
  onSelectMilestone,
}: MilestoneDetailPanelProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingDateInline, setEditingDateInline] = useState(false);
  const [memoryFormOpen, setMemoryFormOpen] = useState(false);
  const [memoryTitle, setMemoryTitle] = useState('');
  const [memoryStory, setMemoryStory] = useState('');
  const [memoryTags, setMemoryTags] = useState('');
  const [draftDateDisplay, setDraftDateDisplay] = useState(
    milestone.dateDisplay ||
      formatDateRange(
        milestone.date,
        milestone.endDate,
        milestone.datePrecision,
        milestone.endDatePrecision,
      ),
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const progress = calculateMilestoneProgress(milestone, allMilestones);
  const parentGoal = milestone.parentId
    ? allMilestones.find((m) => m.id === milestone.parentId)
    : undefined;
  const childMilestones = allMilestones
    .filter((m) => m.parentId === milestone.id)
    .sort(compareMilestonesChronologically);

  const catStyle = CATEGORY_STYLES[milestone.category];
  const statusStyle = STATUS_STYLES[milestone.status];
  const priorityStyle = PRIORITY_STYLES[milestone.priority];
  const resolvedIsland = resolveMilestoneIsland(milestone);
  const islandMeta = ISLAND_META[resolvedIsland];
  const subRegionMeta =
    resolvedIsland === 'cloud' && milestone.subRegion
      ? SUB_REGION_META[milestone.subRegion]
      : null;
  const resolvedTrail = resolveCompetitionTrail(milestone);
  const trailMeta = resolvedTrail ? COMPETITION_TRAIL_META[resolvedTrail] : null;
  const isArena = resolvedIsland === 'arena';

  const formattedSchedule =
    milestone.dateDisplay?.trim() ||
    formatDateRange(
      milestone.date,
      milestone.endDate,
      milestone.datePrecision,
      milestone.endDatePrecision,
    );

  const handleSaveInlineDate = () => {
    const trimmed = draftDateDisplay.trim();
    onUpdateMilestone({
      ...milestone,
      dateDisplay:
        trimmed ||
        formatDateRange(
          milestone.date,
          milestone.endDate,
          milestone.datePrecision,
          milestone.endDatePrecision,
        ),
    });
    setEditingDateInline(false);
  };

  const handleSaveMemory = (event: React.FormEvent) => {
    event.preventDefault();
    if (!onAddMemory) return;
    const title = memoryTitle.trim();
    const story = memoryStory.trim();
    if (!title && !story) return;

    const tags = memoryTags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);

    onAddMemory({
      milestoneId: milestone.id,
      title: title || milestone.title,
      story,
      dateStr: new Date().toISOString().slice(0, 10),
      tags,
    });

    setMemoryTitle('');
    setMemoryStory('');
    setMemoryTags('');
    setMemoryFormOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#233834]/35 backdrop-blur-xs md:block"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="milestone-panel-title"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#B8D4C3] bg-[#F6FAF5] shadow-2xl md:fixed md:inset-y-0 md:right-0 md:max-h-none md:max-w-md md:rounded-none md:rounded-l-3xl"
      >
        {/* Mobile bottom-sheet drag handle indicator */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <span className="h-1 w-10 rounded-full bg-[#B8D4C3]" aria-hidden="true" />
        </div>

        {/* Pinned Panel Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#B8D4C3]/75 bg-[#F6FAF5] px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.indicator}`} />
                {getStatusLabel(milestone.status)}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
              >
                {getCategoryLabel(milestone.category)}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${priorityStyle.bg} ${priorityStyle.text}`}
              >
                {VI.detailPanel.priorityLabel(getPriorityLabel(milestone.priority))}
              </span>
              {milestone.isMajor && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#B8D4C3] bg-[#E3EFE8] px-2.5 py-0.5 text-[11px] font-semibold text-[#426B62]">
                  <Sparkles className="h-3 w-3" />
                  {VI.detailPanel.majorGoal}
                </span>
              )}
            </div>
            <h2
              id="milestone-panel-title"
              className="font-serif-journal text-lg font-semibold leading-snug text-[#426B62] sm:text-xl"
            >
              {milestone.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={VI.detailPanel.closeAria}
            className="shrink-0 cursor-pointer rounded-xl border border-[#B8D4C3] bg-white p-2 text-[#516B64] transition-colors hover:bg-[#EAF2E8] hover:text-[#233834]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Detail Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Status Toggle Controls (Upcoming / In Progress / Completed) */}
          <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-3.5">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#516B64]">
              {VI.detailPanel.statusHeading}
            </span>
            <div
              role="group"
              aria-label={VI.detailPanel.statusGroupAria}
              className="mt-2 grid grid-cols-3 gap-1.5"
            >
              {MILESTONE_STATUSES.map((statusOption) => {
                const isActive = milestone.status === statusOption;
                return (
                  <button
                    key={statusOption}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onChangeStatus(milestone.id, statusOption)}
                    className={`cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-semibold transition-all ${
                      isActive
                        ? 'border-[#426B62] bg-[#426B62] text-white shadow-2xs'
                        : 'border-[#B8D4C3] bg-[#F6FAF5] text-[#516B64] hover:border-[#729F91] hover:text-[#233834]'
                    }`}
                  >
                    {getStatusLabel(statusOption)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Schedule & Quick Date Label Edit + Metadata */}
          <div className="space-y-2.5 rounded-2xl border border-[#B8D4C3]/80 bg-white p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-[#233834]">
                <Calendar className="h-4 w-4 shrink-0 text-[#729F91]" />
                {!editingDateInline ? (
                  <span className="truncate font-semibold">{formattedSchedule}</span>
                ) : (
                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      aria-label={VI.detailPanel.customDateAria}
                      value={draftDateDisplay}
                      onChange={(e) => setDraftDateDisplay(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveInlineDate();
                        }
                      }}
                      className="w-full rounded-lg border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-1 text-xs text-[#233834] focus:border-[#426B62] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveInlineDate}
                      aria-label={VI.detailPanel.saveDateAria}
                      className="cursor-pointer rounded-lg bg-[#426B62] p-1 text-white hover:bg-[#34564E]"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftDateDisplay(formattedSchedule);
                        setEditingDateInline(false);
                      }}
                      aria-label={VI.detailPanel.cancelDateAria}
                      className="cursor-pointer rounded-lg border border-[#B8D4C3] p-1 text-[#516B64] hover:bg-[#EAF2E8]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {!editingDateInline && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftDateDisplay(formattedSchedule);
                    setEditingDateInline(true);
                  }}
                  title={VI.detailPanel.quickDateTooltip}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#516B64] transition-colors hover:bg-[#EAF2E8] hover:text-[#426B62]"
                >
                  <Pencil className="h-3 w-3" />
                  <span>{VI.detailPanel.quickDate}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-[#516B64]">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${islandMeta.bg} ${islandMeta.text} ${islandMeta.border}`}
              >
                <Compass className="h-3 w-3" />
                <strong>{islandMeta.label}</strong>
                {subRegionMeta && <span className="opacity-85">· {subRegionMeta.label}</span>}
              </span>

              <span className="rounded-lg border border-[#B8D4C3]/80 bg-[#F6FAF5] px-2.5 py-1">
                {VI.detailPanel.stageLabel}{' '}
                <strong className="text-[#233834]">{getPhaseLabel(milestone.phase)}</strong>
              </span>

              {trailMeta && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${trailMeta.bg} ${trailMeta.text} ${trailMeta.border}`}
                >
                  <Trophy className="h-3 w-3" />
                  <span>
                    <strong>{trailMeta.label}</strong>
                    {milestone.competitionYear ? ` · ${milestone.competitionYear}` : ''}
                  </span>
                </span>
              )}

              {milestone.competitionRole && (
                <span className="rounded-lg border border-[#B8D4C3]/80 bg-[#F6FAF5] px-2.5 py-1">
                  {VI.detailPanel.focusLabel}{' '}
                  <strong className="text-[#233834]">
                    {COMPETITION_ROLE_LABELS[milestone.competitionRole]}
                  </strong>
                </span>
              )}
            </div>
          </div>

          {/* Parent Goal Link */}
          {parentGoal && (
            <button
              type="button"
              onClick={() => onSelectMilestone(parentGoal)}
              className="flex w-full cursor-pointer items-center justify-between rounded-2xl border border-[#B8D4C3] bg-[#E3EFE8] px-4 py-2.5 text-left transition-colors hover:bg-[#D7E8DE]"
            >
              <span className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold text-[#426B62]">
                <GitBranch className="h-4 w-4 shrink-0" />
                <span className="truncate">{VI.detailPanel.linkedUnder} {parentGoal.title}</span>
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[#426B62]" />
            </button>
          )}

          {/* Description */}
          <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#516B64]">
              {VI.detailPanel.overviewHeading}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#233834]">
              {milestone.description || VI.detailPanel.noDescription}
            </p>
          </div>

          {/* Progress Bar */}
          <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#233834]">
              <span>{VI.detailPanel.progressHeading}</span>
              <span className="text-[#426B62]">{progress}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EAF2E8]">
              <div
                className="h-full rounded-full bg-[#426B62] transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[#516B64]">
              {VI.detailPanel.progressHint}
            </p>
          </div>

          {/* Interactive Checklist */}
          <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#516B64]">
              {VI.detailPanel.checklistHeading(
                milestone.checklist.filter((c) => c.completed).length,
                milestone.checklist.length,
              )}
            </h3>

            {milestone.checklist.length === 0 ? (
              <p className="mt-2 text-xs text-[#516B64]">
                {VI.detailPanel.noChecklist}
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2">
                {milestone.checklist.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onToggleChecklistItem(milestone.id, item.id)}
                      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-xs leading-relaxed transition-colors sm:text-sm ${
                        item.completed
                          ? 'border-[#B8D4C3] bg-[#EAF2E8]/75 text-[#516B64]'
                          : 'border-[#DCE9DD] bg-[#F6FAF5] text-[#233834] hover:border-[#729F91]'
                      }`}
                    >
                      {item.completed ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#426B62]" />
                      ) : (
                        <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#729F91]" />
                      )}
                      <span className={item.completed ? 'line-through' : ''}>{item.text}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Connected Sub-Milestones + Add Sub-Milestone CTA */}
          <div className="rounded-2xl border border-[#B8D4C3]/80 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#516B64]">
                {VI.detailPanel.subMilestonesHeading(childMilestones.length)}
              </h3>
              <button
                type="button"
                onClick={() => onAddSubMilestone(milestone)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#B8D4C3] bg-[#EAF2E8] px-2.5 py-1 text-[11px] font-semibold text-[#426B62] transition-colors hover:bg-[#DCE9DD]"
              >
                <Plus className="h-3 w-3" />
                <span>{VI.detailPanel.addSubMilestone}</span>
              </button>
            </div>

            {childMilestones.length === 0 ? (
              <p className="mt-2 text-xs text-[#516B64]">
                {VI.detailPanel.noSubMilestones}
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {childMilestones.map((child) => {
                  const childProgress = calculateMilestoneProgress(child, allMilestones);
                  const childStatus = STATUS_STYLES[child.status];
                  const childDate =
                    child.dateDisplay?.trim() ||
                    formatDateRange(
                      child.date,
                      child.endDate,
                      child.datePrecision,
                      child.endDatePrecision,
                    );
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => onSelectMilestone(child)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#DCE9DD] bg-[#F6FAF5] px-3 py-2 text-left transition-colors hover:border-[#729F91] hover:bg-white"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#233834] sm:text-sm">
                          {child.title}
                        </p>
                        <p className="text-[11px] text-[#516B64]">
                          {childDate} · {childProgress}%
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${childStatus.bg} ${childStatus.text} ${childStatus.border}`}
                      >
                        {getStatusLabel(child.status)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Personal Notes & Arena Reflection */}
          {milestone.notes ? (
            <div className="rounded-2xl border border-[#B8D4C3] bg-[#EAF2E8]/70 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#426B62]">
                {isArena ? VI.detailPanel.notesArenaHeading : VI.detailPanel.notesHeading}
              </h3>
              <p className="mt-1.5 whitespace-pre-wrap text-sm italic leading-relaxed text-[#233834]">
                {milestone.notes}
              </p>
            </div>
          ) : (
            isArena && (
              <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-dashed border-[#B4CED4] bg-[#E9F1F2]/65 p-4">
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#32545C]">
                    {VI.detailPanel.arenaReflectionHeading}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#516B64]">
                    {VI.detailPanel.arenaReflectionPrompt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEdit(milestone)}
                  className="cursor-pointer rounded-xl border border-[#B4CED4] bg-white px-3 py-1.5 text-xs font-semibold text-[#32545C] transition-colors hover:bg-[#EAF2E8]"
                >
                  {VI.detailPanel.addReflection}
                </button>
              </div>
            )
          )}

          {/* Memory Capsule & Linked Evidence Box */}
          <div className="rounded-2xl border border-[#B8D4C3] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Bookmark className="h-3.5 w-3.5 text-[#426B62]" />
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#426B62]">
                  {VI.companion.detailBox.heading}
                </h3>
              </div>
              {onAddMemory && (
                <button
                  type="button"
                  onClick={() => setMemoryFormOpen((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#B8D4C3] bg-[#EAF2E8] px-2.5 py-1 text-[11px] font-semibold text-[#426B62] transition-colors hover:bg-[#DCE9DD]"
                >
                  <Plus className="h-3 w-3" />
                  <span>
                    {memoryFormOpen
                      ? VI.companion.detailBox.cancelMemoryBtn
                      : VI.companion.detailBox.saveMemoryBtn}
                  </span>
                </button>
              )}
            </div>

            {memoryFormOpen && onAddMemory && (
              <form
                onSubmit={handleSaveMemory}
                className="mt-3 space-y-2 rounded-xl border border-[#B8D4C3]/80 bg-[#F6FAF5] p-3"
              >
                <input
                  type="text"
                  value={memoryTitle}
                  onChange={(e) => setMemoryTitle(e.target.value)}
                  placeholder={VI.companion.detailBox.memoryTitlePlaceholder}
                  aria-label={VI.companion.detailBox.memoryTitleLabel}
                  className="w-full rounded-lg border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                />
                <textarea
                  rows={2}
                  value={memoryStory}
                  onChange={(e) => setMemoryStory(e.target.value)}
                  placeholder={VI.companion.detailBox.memoryStoryPlaceholder}
                  aria-label={VI.companion.detailBox.memoryStoryLabel}
                  className="w-full rounded-lg border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                />
                <input
                  type="text"
                  value={memoryTags}
                  onChange={(e) => setMemoryTags(e.target.value)}
                  placeholder={VI.companion.detailBox.memoryTagsPlaceholder}
                  aria-label={VI.companion.detailBox.memoryTagsLabel}
                  className="w-full rounded-lg border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                />
                <button
                  type="submit"
                  className="w-full cursor-pointer rounded-lg bg-[#426B62] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#34564E]"
                >
                  {VI.companion.detailBox.submitMemoryBtn}
                </button>
              </form>
            )}

            {memories.length === 0 && evidence.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#516B64]">
                {VI.companion.detailBox.emptyBox}
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {memories.length > 0 && (
                  <div className="space-y-2">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#516B64]">
                      {VI.companion.detailBox.memoriesSubheading}
                    </span>
                    {memories.map((mem) => (
                      <div
                        key={mem.id}
                        className="rounded-xl border border-[#B8D4C3]/75 bg-[#EAF2E8]/55 p-2.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#233834]">{mem.title}</p>
                            <span className="text-[10px] text-[#516B64]">{mem.dateStr}</span>
                          </div>
                          {onDeleteMemory && (
                            <button
                              type="button"
                              onClick={() => onDeleteMemory(mem.id)}
                              className="cursor-pointer rounded p-1 text-[#516B64] hover:bg-[#F9EDED] hover:text-[#8E413B]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        {mem.story && (
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#233834]">
                            {mem.story}
                          </p>
                        )}
                        {mem.tags.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {mem.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#426B62]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {evidence.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#516B64]">
                      {VI.companion.detailBox.evidenceSubheading}
                    </span>
                    {evidence.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#B8D4C3]/75 bg-[#F6FAF5] px-2.5 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#233834]">{ev.title}</p>
                          <p className="text-[10px] text-[#516B64]">
                            {VI.companion.evidenceTab.types[ev.type]} · {ev.dateAchieved}
                          </p>
                        </div>
                        {ev.url && (
                          <a
                            href={ev.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 text-[#426B62] hover:text-[#233834]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Pinned Action Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#B8D4C3]/75 bg-[#F6FAF5] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(milestone)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-xs font-semibold text-[#233834] transition-colors hover:bg-[#EAF2E8]"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#426B62]" />
              <span>{VI.detailPanel.edit}</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-xs font-semibold text-[#516B64] transition-colors hover:border-[#9E5952] hover:bg-[#F9EDED] hover:text-[#8E413B]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{VI.detailPanel.delete}</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4ABA7] bg-[#F9EDED] px-2.5 py-1.5">
                <span className="text-xs font-medium text-[#8E413B]">
                  {VI.detailPanel.confirmDelete}
                </span>
                <button
                  type="button"
                  onClick={() => onDelete(milestone.id)}
                  className="cursor-pointer rounded-lg bg-[#8E413B] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#73322D]"
                >
                  {VI.detailPanel.confirmYesDelete}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-[#516B64] hover:bg-white"
                >
                  {VI.detailPanel.cancel}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#B8D4C3] bg-white px-3.5 py-2 text-xs font-semibold text-[#516B64] transition-colors hover:bg-[#EAF2E8] hover:text-[#233834]"
          >
            {VI.detailPanel.done}
          </button>
        </div>
      </aside>
    </div>
  );
}
