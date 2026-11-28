import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Compass,
  Filter,
  GitBranch,
  GraduationCap,
  List,
  Plus,
  Search,
} from 'lucide-react';
import {
  getCategoryLabel,
  getPriorityLabel,
  getStatusLabel,
  VI,
} from '../i18n/vi';
import type { IslandId, Milestone, MilestoneCategory, MilestoneStatus } from '../types/journey';
import { ISLAND_IDS, MILESTONE_CATEGORIES, MILESTONE_STATUSES } from '../types/journey';
import {
  calculateMilestoneProgress,
  compareMilestonesChronologically,
  formatDateRange,
  formatDisplayDate,
  inferDatePrecision,
  inferDateTokenGranularity,
  resolveMilestoneIsland,
} from '../utils/progress';
import { CATEGORY_STYLES, ISLAND_META, PRIORITY_STYLES, STATUS_STYLES } from '../utils/theme';
import { CalendarView } from './CalendarView';

interface TimelineViewProps {
  milestones: Milestone[];
  onSelectMilestone: (milestone: Milestone) => void;
  onAddMilestone: (defaultDate?: string) => void;
}

type TimelineSubMode = 'timeline' | 'calendar';

export function TimelineView({
  milestones,
  onSelectMilestone,
  onAddMilestone,
}: TimelineViewProps) {
  const [subMode, setSubMode] = useState<TimelineSubMode>('timeline');
  const [islandFilter, setIslandFilter] = useState<'All' | IslandId>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | MilestoneCategory>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | MilestoneStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const milestoneById = useMemo(() => {
    const map = new Map<string, Milestone>();
    milestones.forEach((m) => map.set(m.id, m));
    return map;
  }, [milestones]);

  const filteredMilestones = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...milestones]
      .filter((m) => {
        if (islandFilter !== 'All' && resolveMilestoneIsland(m) !== islandFilter) return false;
        if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
        if (statusFilter !== 'All' && m.status !== statusFilter) return false;
        if (
          query &&
          !m.title.toLowerCase().includes(query) &&
          !m.description.toLowerCase().includes(query) &&
          !m.phase.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .sort(compareMilestonesChronologically);
  }, [milestones, islandFilter, categoryFilter, statusFilter, searchQuery]);

  // Group timeline milestones cleanly by Month/Year, Quarter, Year, or Undated / Flexible
  const groupedTimeline = useMemo(() => {
    const groups = new Map<string, { label: string; items: Milestone[] }>();
    const undatedItems: Milestone[] = [];

    filteredMilestones.forEach((milestone) => {
      const precision = inferDatePrecision(milestone.date, milestone.datePrecision);

      if (precision === 'undated' || !milestone.date.trim()) {
        undatedItems.push(milestone);
        return;
      }

      const effectiveGranularity =
        precision === 'range' ? inferDateTokenGranularity(milestone.date) : precision;

      let key: string;
      let label: string;

      if (effectiveGranularity === 'quarter') {
        key = milestone.date.toUpperCase();
        label = formatDisplayDate(milestone.date, 'quarter');
      } else if (effectiveGranularity === 'year') {
        key = milestone.date.slice(0, 4);
        label = key;
      } else {
        // Both 'day' and 'month' (and day/month ranges) group under start YYYY-MM
        key = milestone.date.slice(0, 7);
        label = formatDisplayDate(key, 'month');
      }

      const existing = groups.get(key);
      if (existing) {
        existing.items.push(milestone);
      } else {
        groups.set(key, { label, items: [milestone] });
      }
    });

    const entries = Array.from(groups.entries());
    if (undatedItems.length > 0) {
      entries.push(['undated', { label: VI.timeline.undatedGroup, items: undatedItems }]);
    }
    return entries;
  }, [filteredMilestones]);

  return (
    <section aria-label={VI.timeline.sectionAria} className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
      {/* Calm Journal Span & Graduation Target Banner */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#B8D4C3]/85 bg-[#F6FAF5]/85 px-4 py-2.5 text-xs text-[#516B64] shadow-2xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#233834]">
            <Compass className="h-3.5 w-3.5 text-[#426B62]" />
            <span>{VI.timeline.journeySpan}</span>
          </span>
          <span className="hidden h-3 w-px bg-[#B8D4C3] sm:inline-block" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5 font-medium text-[#426B62]">
            <GraduationCap className="h-3.5 w-3.5 text-[#426B62]" />
            <span>{VI.timeline.graduationTarget}</span>
          </span>
        </div>
        <span className="font-serif-journal text-[11px] italic text-[#516B64]">
          {VI.timeline.progressNote}
        </span>
      </div>

      {/* Toolbar: Mode Toggle, Island / Category / Status Filters, Search, Add Event */}
      <div className="rounded-2xl border border-[#B8D4C3] bg-[#F6FAF5]/90 p-4 shadow-2xs">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Sub-mode Toggle */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-xl border border-[#B8D4C3] bg-[#EAF2E8] p-1">
              <button
                type="button"
                onClick={() => setSubMode('timeline')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  subMode === 'timeline'
                    ? 'bg-white text-[#233834] shadow-2xs'
                    : 'text-[#516B64] hover:text-[#233834]'
                }`}
              >
                <List className="h-3.5 w-3.5 text-[#426B62]" />
                <span>{VI.timeline.chronologicalTab}</span>
              </button>
              <button
                type="button"
                onClick={() => setSubMode('calendar')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  subMode === 'calendar'
                    ? 'bg-white text-[#233834] shadow-2xs'
                    : 'text-[#516B64] hover:text-[#233834]'
                }`}
              >
                <CalendarIcon className="h-3.5 w-3.5 text-[#729F91]" />
                <span>{VI.timeline.calendarTab}</span>
              </button>
            </div>

            <span className="text-xs font-medium text-[#516B64]">
              {VI.timeline.showingCount(filteredMilestones.length, milestones.length)}
            </span>
          </div>

          {/* Search, Island, Category, Status & Add Button */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#729F91]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={VI.timeline.searchPlaceholder}
                className="w-full rounded-xl border border-[#B8D4C3] bg-white py-1.5 pl-8 pr-3 text-xs text-[#233834] placeholder-[#829B93] focus:border-[#426B62] focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5">
              <Compass className="h-3.5 w-3.5 text-[#426B62]" />
              <select
                aria-label={VI.timeline.filterIslandAria}
                value={islandFilter}
                onChange={(e) => setIslandFilter(e.target.value as 'All' | IslandId)}
                className="cursor-pointer bg-transparent text-xs font-medium text-[#233834] focus:outline-none"
              >
                <option value="All">{VI.timeline.allIslands}</option>
                {ISLAND_IDS.map((id) => (
                  <option key={id} value={id}>
                    {ISLAND_META[id].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5">
              <Filter className="h-3.5 w-3.5 text-[#516B64]" />
              <select
                aria-label={VI.timeline.filterCategoryAria}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'All' | MilestoneCategory)}
                className="cursor-pointer bg-transparent text-xs font-medium text-[#233834] focus:outline-none"
              >
                <option value="All">{VI.timeline.allCategories}</option>
                {MILESTONE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {getCategoryLabel(cat)}
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label={VI.timeline.filterStatusAria}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | MilestoneStatus)}
              className="cursor-pointer rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#233834] focus:border-[#426B62] focus:outline-none"
            >
              <option value="All">{VI.timeline.allStatuses}</option>
              {MILESTONE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {getStatusLabel(status)}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onAddMilestone()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#426B62] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#34564E]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{VI.timeline.addEvent}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mode 1: Chronological Timeline */}
      {subMode === 'timeline' ? (
        <div className="mt-5 space-y-6">
          {groupedTimeline.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#B8D4C3] bg-[#F6FAF5]/80 p-10 text-center">
              <p className="font-serif-journal text-lg font-medium text-[#426B62]">
                {VI.timeline.emptyTitle}
              </p>
              <p className="mt-1 text-sm text-[#516B64]">
                {VI.timeline.emptySubtitle}
              </p>
              <button
                type="button"
                onClick={() => {
                  setIslandFilter('All');
                  setCategoryFilter('All');
                  setStatusFilter('All');
                  setSearchQuery('');
                }}
                className="mt-4 cursor-pointer rounded-xl border border-[#B8D4C3] bg-white px-4 py-2 text-xs font-semibold text-[#233834] hover:bg-[#EAF2E8]"
              >
                {VI.timeline.resetFilters}
              </button>
            </div>
          ) : (
            groupedTimeline.map(([groupKey, group]) => (
              <div key={groupKey} className="relative pl-6 sm:pl-8">
                {/* Vertical Spine */}
                <div className="absolute bottom-0 left-2 top-2 w-0.5 rounded-full bg-[#B8D4C3] sm:left-3" />

                <div className="mb-3 flex items-center gap-2.5">
                  <span className="relative -left-[21px] h-3.5 w-3.5 rounded-full border-2 border-[#426B62] bg-[#EAF2E8] sm:-left-[25px]" />
                  <h2 className="font-serif-journal text-lg font-semibold text-[#426B62]">
                    {group.label}
                  </h2>
                </div>

                <div className="space-y-3">
                  {group.items.map((milestone) => {
                    const progress = calculateMilestoneProgress(milestone, milestones);
                    const catStyle = CATEGORY_STYLES[milestone.category];
                    const statusStyle = STATUS_STYLES[milestone.status];
                    const priorityStyle = PRIORITY_STYLES[milestone.priority];
                    const islandMeta = ISLAND_META[resolveMilestoneIsland(milestone)];
                    const parent = milestone.parentId
                      ? milestoneById.get(milestone.parentId)
                      : undefined;
                    const displayDate =
                      milestone.dateDisplay?.trim() ||
                      formatDateRange(
                        milestone.date,
                        milestone.endDate,
                        milestone.datePrecision,
                        milestone.endDatePrecision,
                      );

                    return (
                      <article
                        key={milestone.id}
                        onClick={() => onSelectMilestone(milestone)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectMilestone(milestone);
                          }
                        }}
                        className="group cursor-pointer rounded-2xl border border-[#B8D4C3]/85 bg-[#F6FAF5] p-4 shadow-2xs transition-all hover:border-[#729F91] hover:bg-white sm:p-5"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle.bg} ${statusStyle.text} ${statusStyle.border}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${statusStyle.indicator}`}
                                />
                                {getStatusLabel(milestone.status)}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${islandMeta.bg} ${islandMeta.text} ${islandMeta.border}`}
                              >
                                <Compass className="h-3 w-3" />
                                {islandMeta.label}
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                              >
                                {getCategoryLabel(milestone.category)}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${priorityStyle.bg} ${priorityStyle.text}`}
                              >
                                {VI.timeline.prioritySuffix}: {getPriorityLabel(milestone.priority)}
                              </span>
                              {milestone.isMajor && (
                                <span className="rounded-full border border-[#B8D4C3] bg-[#E3EFE8] px-2.5 py-0.5 text-[11px] font-semibold text-[#426B62]">
                                  {VI.timeline.majorGoal}
                                </span>
                              )}
                            </div>

                            <h3 className="font-serif-journal text-base font-semibold text-[#233834] transition-colors group-hover:text-[#426B62] sm:text-lg">
                              {milestone.title}
                            </h3>

                            <p className="line-clamp-2 text-sm text-[#516B64]">
                              {milestone.description}
                            </p>

                            {parent && (
                              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#426B62]">
                                <GitBranch className="h-3.5 w-3.5" />
                                <span>{VI.timeline.partOf} {parent.title}</span>
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 flex-row items-center justify-between gap-3 sm:flex-col sm:items-end">
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#516B64]">
                              <Clock className="h-3.5 w-3.5 text-[#729F91]" />
                              {displayDate}
                            </span>

                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#DCE9DD]">
                                <div
                                  className="h-full rounded-full bg-[#426B62] transition-all"
                                  style={{ width: `${progress}%` }}
                                />
                              </div>
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#233834]">
                                {milestone.status === 'Completed' && (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#426B62]" />
                                )}
                                {progress}%
                              </span>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        /* Mode 2: Interactive Monthly Calendar */
        <CalendarView
          milestones={filteredMilestones}
          onSelectMilestone={onSelectMilestone}
          onAddMilestone={onAddMilestone}
        />
      )}
    </section>
  );
}
