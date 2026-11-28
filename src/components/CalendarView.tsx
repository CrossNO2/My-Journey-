import { useMemo, useState } from 'react';
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Compass,
  Plus,
} from 'lucide-react';
import { getStatusLabel, VI } from '../i18n/vi';
import type { Milestone } from '../types/journey';
import {
  formatDateRange,
  formatDisplayDate,
  inferDatePrecision,
  inferDateTokenGranularity,
} from '../utils/progress';
import { CATEGORY_STYLES, STATUS_STYLES } from '../utils/theme';

interface CalendarViewProps {
  milestones: Milestone[];
  onSelectMilestone: (milestone: Milestone) => void;
  onAddMilestone: (defaultDate?: string) => void;
}

const WEEKDAYS = VI.calendar.weekdays;

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function parseQuarterIndex(quarterStr: string): number | null {
  const match = /^(\d{4})-Q([1-4])$/i.exec(quarterStr.trim());
  if (!match) return null;
  return Number(match[1]) * 4 + (Number(match[2]) - 1);
}

function getEffectiveGranularity(m: Milestone): 'day' | 'month' | 'quarter' | 'year' | 'undated' {
  const prec = inferDatePrecision(m.date, m.datePrecision);
  if (prec === 'range') {
    return inferDateTokenGranularity(m.date);
  }
  return prec;
}

export function CalendarView({
  milestones,
  onSelectMilestone,
  onAddMilestone,
}: CalendarViewProps) {
  const [calendarCursor, setCalendarCursor] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  // Month-precision (or month-range) milestones covering the viewed calendar month
  const monthMilestones = useMemo(() => {
    const viewedYm = `${calendarCursor.year}-${String(calendarCursor.month + 1).padStart(2, '0')}`;
    return milestones.filter((m) => {
      if (getEffectiveGranularity(m) !== 'month') return false;
      const startYm = m.date.slice(0, 7);
      const endYm = m.endDate && m.endDate.trim() ? m.endDate.slice(0, 7) : startYm;
      const effectiveEnd = endYm >= startYm ? endYm : startYm;
      return viewedYm >= startYm && viewedYm <= effectiveEnd;
    });
  }, [calendarCursor, milestones]);

  // Quarter-precision and year-precision milestones spanning the viewed calendar month
  const quarterTargets = useMemo(() => {
    const viewedQuarterIndex = calendarCursor.year * 4 + Math.floor(calendarCursor.month / 3);
    return milestones.filter((m) => {
      const granularity = getEffectiveGranularity(m);
      if (granularity === 'quarter') {
        const startQ = parseQuarterIndex(m.date);
        if (startQ === null) return false;
        const endQ = m.endDate ? (parseQuarterIndex(m.endDate) ?? startQ) : startQ;
        return viewedQuarterIndex >= startQ && viewedQuarterIndex <= Math.max(startQ, endQ);
      }
      if (granularity === 'year') {
        const startY = Number(m.date.slice(0, 4));
        const endY = m.endDate ? Number(m.endDate.slice(0, 4)) : startY;
        if (!Number.isInteger(startY)) return false;
        const effectiveEndY = Number.isInteger(endY) && endY >= startY ? endY : startY;
        return calendarCursor.year >= startY && calendarCursor.year <= effectiveEndY;
      }
      return false;
    });
  }, [calendarCursor, milestones]);

  // Build calendar grid cells (Monday-first) — day-granularity milestones inside day cells
  const calendarGrid = useMemo(() => {
    const { year, month } = calendarCursor;
    const firstDayOfMonth = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    const dayMilestones = milestones.filter((m) => getEffectiveGranularity(m) === 'day');

    const cells: Array<{ isoDate: string; dayNumber: number | null; events: Milestone[] }> = [];

    for (let idx = 0; idx < totalCells; idx += 1) {
      const dayNumber = idx - startOffset + 1;
      if (dayNumber < 1 || dayNumber > daysInMonth) {
        cells.push({ isoDate: `empty-${idx}`, dayNumber: null, events: [] });
        continue;
      }

      const isoDate = toIsoDate(year, month, dayNumber);
      const events = dayMilestones.filter((m) => {
        const endGranularity = m.endDate ? inferDateTokenGranularity(m.endDate) : 'day';
        const end =
          m.endDate && endGranularity === 'day' && m.endDate >= m.date ? m.endDate : m.date;
        return isoDate >= m.date && isoDate <= end;
      });
      cells.push({ isoDate, dayNumber, events });
    }

    return cells;
  }, [calendarCursor, milestones]);

  const monthTitle = `Tháng ${calendarCursor.month + 1}, ${calendarCursor.year}`;
  const viewedQuarterLabel = `Quý ${Math.floor(calendarCursor.month / 3) + 1}/${calendarCursor.year}`;

  const shiftMonth = (delta: number) => {
    setCalendarCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const now = new Date();
  const quickJumpPresets = [
    { label: VI.calendar.today, year: now.getFullYear(), month: now.getMonth() },
    { label: VI.calendar.presets.sem1Exams, year: 2026, month: 11 },
    { label: VI.calendar.presets.systemsVdt, year: 2027, month: 2 },
    { label: VI.calendar.presets.awsProject, year: 2027, month: 11 },
    { label: VI.calendar.presets.graduation, year: 2029, month: 8 },
  ];

  return (
    <div className="mt-5 rounded-3xl border border-[#B8D4C3] bg-[#F6FAF5] p-4 shadow-2xs sm:p-6">
      {/* Calendar Header */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label={VI.calendar.prevMonthAria}
            className="cursor-pointer rounded-xl border border-[#B8D4C3] bg-white p-2 text-[#233834] transition-colors hover:bg-[#EAF2E8]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h2 className="min-w-44 text-center font-serif-journal text-lg font-semibold text-[#426B62]">
            {monthTitle}
          </h2>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label={VI.calendar.nextMonthAria}
            className="cursor-pointer rounded-xl border border-[#B8D4C3] bg-white p-2 text-[#233834] transition-colors hover:bg-[#EAF2E8]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Year/Month Jumps */}
        <div className="flex flex-wrap items-center gap-1.5">
          {quickJumpPresets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setCalendarCursor({ year: preset.year, month: preset.month })}
              className="cursor-pointer rounded-full border border-[#B8D4C3] bg-white px-2.5 py-1 text-[11px] font-medium text-[#516B64] transition-colors hover:border-[#729F91] hover:text-[#426B62]"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dedicated Month Milestones & Quarter Targets Bars (above the day grid) */}
      {(monthMilestones.length > 0 || quarterTargets.length > 0) && (
        <div className="mb-4 space-y-2.5">
          {monthMilestones.length > 0 && (
            <div className="rounded-2xl border border-[#B8D4C3]/85 bg-[#EAF2E8]/75 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#426B62]">
                <CalendarRange className="h-3.5 w-3.5 text-[#426B62]" />
                <span>{VI.calendar.monthMilestones(monthMilestones.length)}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {monthMilestones.map((m) => {
                  const catStyle = CATEGORY_STYLES[m.category];
                  const statusStyle = STATUS_STYLES[m.status];
                  const display =
                    m.dateDisplay?.trim() ||
                    formatDateRange(m.date, m.endDate, m.datePrecision, m.endDatePrecision);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectMilestone(m)}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-xs transition-all hover:shadow-2xs ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                    >
                      <span className={`h-2 w-2 shrink-0 rounded-full ${statusStyle.indicator}`} />
                      <span className="font-semibold">{m.title}</span>
                      <span className="text-[11px] opacity-80">· {display}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {quarterTargets.length > 0 && (
            <div className="rounded-2xl border border-[#B8D4C3]/85 bg-white/85 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#516B64]">
                  <Compass className="h-3.5 w-3.5 text-[#729F91]" />
                  <span>{VI.calendar.quarterTargets(viewedQuarterLabel)}</span>
                </span>
                {quarterTargets.map((m) => {
                  const catStyle = CATEGORY_STYLES[m.category];
                  const statusStyle = STATUS_STYLES[m.status];
                  const display =
                    m.dateDisplay?.trim() ||
                    formatDateRange(m.date, m.endDate, m.datePrecision, m.endDatePrecision);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectMilestone(m)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all hover:opacity-90 ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${statusStyle.indicator}`} />
                      <span>{m.title}</span>
                      <span className="text-[11px] font-medium opacity-80">({display})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <div className="min-w-[680px]">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold uppercase tracking-wider text-[#516B64]">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-2">
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarGrid.map((cell) => {
              if (cell.dayNumber === null) {
                return (
                  <div
                    key={cell.isoDate}
                    className="min-h-24 rounded-xl bg-[#EAF2E8]/60 sm:min-h-28"
                  />
                );
              }

              const todayIso = toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
              const isToday = cell.isoDate === todayIso;

              return (
                <div
                  key={cell.isoDate}
                  className={`group relative flex min-h-24 flex-col rounded-xl border p-1.5 transition-colors sm:min-h-28 sm:p-2 ${
                    isToday
                      ? 'border-[#729F91] bg-[#E6F2EE]'
                      : 'border-[#C8DFCF] bg-white/90 hover:border-[#729F91]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        isToday ? 'bg-[#426B62] text-white' : 'text-[#233834]'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => onAddMilestone(cell.isoDate)}
                      title={VI.calendar.addEventOn(formatDisplayDate(cell.isoDate, 'day'))}
                      aria-label={VI.calendar.addMilestoneAria(cell.isoDate)}
                      className="cursor-pointer rounded-md p-0.5 text-[#729F91] opacity-0 transition-opacity hover:bg-[#EAF2E8] hover:text-[#426B62] group-hover:opacity-100 focus:opacity-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-1 flex flex-col gap-1 overflow-y-auto">
                    {cell.events.slice(0, 3).map((ev) => {
                      const catStyle = CATEGORY_STYLES[ev.category];
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onSelectMilestone(ev)}
                          title={`${ev.title} (${getStatusLabel(ev.status)})`}
                          className={`w-full cursor-pointer truncate rounded-md border px-1.5 py-0.5 text-left text-[10px] font-semibold transition-opacity hover:opacity-85 sm:text-[11px] ${catStyle.bg} ${catStyle.text} ${catStyle.border}`}
                        >
                          {ev.title}
                        </button>
                      );
                    })}
                    {cell.events.length > 3 && (
                      <span className="px-1 text-[10px] font-medium text-[#516B64]">
                        {VI.calendar.moreCount(cell.events.length - 3)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
