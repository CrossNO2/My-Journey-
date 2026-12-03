import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Gauge,
  Pin,
  PinOff,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { VI } from '../i18n/vi';
import type {
  CompanionState,
  DevlogMood,
  EvidenceDomain,
  EvidenceItem,
  EvidenceType,
  WeeklyDevlog,
  WeeklyLoadLog,
} from '../types/companion';
import type { Milestone } from '../types/journey';
import { recordBackupTimestamp } from '../utils/backupReminder';
import {
  computeWorkloadAnalysis,
  getCurrentWeekKey,
} from '../utils/companionStorage';
import {
  downloadMarkdownFile,
  generatePortfolioMarkdown,
} from '../utils/exportPortfolioMd';

export type CompanionTab = 'load' | 'devlog' | 'evidence';

interface CompanionModalProps {
  milestones: Milestone[];
  companionState: CompanionState;
  initialTab?: CompanionTab;
  onChangeCompanionState: (
    updater: CompanionState | ((prev: CompanionState) => CompanionState),
  ) => void;
  onExportJson?: () => void;
  onImportJson?: (file: File) => void;
  onBackupRecorded?: (isoTimestamp: string) => void;
  onClose: () => void;
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
}

const MOOD_OPTIONS: DevlogMood[] = ['calm', 'focused', 'stretched', 'proud'];

const MOOD_STYLES: Record<DevlogMood, string> = {
  calm: 'border-[#B8D4C3] bg-[#EAF2E8] text-[#426B62]',
  focused: 'border-[#AECFC9] bg-[#E4F0EE] text-[#2E5854]',
  stretched: 'border-[#E0C59B] bg-[#FBF4E6] text-[#8F6422]',
  proud: 'border-[#9CC3B0] bg-[#DCEFE5] text-[#2F5B4E]',
};

const EVIDENCE_TYPE_OPTIONS: EvidenceType[] = [
  'github_repo',
  'certificate',
  'contest_result',
  'project_demo',
  'writeup',
];

const EVIDENCE_DOMAIN_OPTIONS: EvidenceDomain[] = [
  'foundations_ptit',
  'competitive_ai_icpc',
  'cloud_devops',
  'ai_infra_mlops',
];

function createCompanionId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function CompanionModal({
  milestones,
  companionState,
  initialTab = 'load',
  onChangeCompanionState,
  onExportJson,
  onImportJson,
  onBackupRecorded,
  onClose,
  onNotify,
}: CompanionModalProps) {
  const [activeTab, setActiveTab] = useState<CompanionTab>(initialTab);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

  // Devlog form state
  const [winsText, setWinsText] = useState('');
  const [blockersText, setBlockersText] = useState('');
  const [nextFocus, setNextFocus] = useState('');
  const [mood, setMood] = useState<DevlogMood>('focused');
  const [devlogMilestoneId, setDevlogMilestoneId] = useState('');

  // Evidence form state
  const [evTitle, setEvTitle] = useState('');
  const [evType, setEvType] = useState<EvidenceType>('github_repo');
  const [evDomain, setEvDomain] = useState<EvidenceDomain>('cloud_devops');
  const [evUrl, setEvUrl] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evImpact, setEvImpact] = useState('');
  const [evMilestoneId, setEvMilestoneId] = useState('');
  const [evPinned, setEvPinned] = useState(true);
  const [pinnedOnlyFilter, setPinnedOnlyFilter] = useState(false);
  const [copiedRecently, setCopiedRecently] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const workloadAnalysis = useMemo(
    () => computeWorkloadAnalysis(milestones, companionState.weeklyLoad),
    [milestones, companionState.weeklyLoad],
  );

  const milestoneLookup = useMemo(() => {
    const map = new Map<string, Milestone>();
    for (const m of milestones) {
      map.set(m.id, m);
    }
    return map;
  }, [milestones]);

  const filteredEvidence = useMemo(() => {
    const list = pinnedOnlyFilter
      ? companionState.evidence.filter((item) => item.pinnedForCv)
      : companionState.evidence;
    return [...list].sort((a, b) => b.dateAchieved.localeCompare(a.dateAchieved));
  }, [companionState.evidence, pinnedOnlyFilter]);

  const markdownPreview = useMemo(
    () =>
      generatePortfolioMarkdown(
        milestones,
        companionState.evidence,
        companionState.memories,
        { pinnedOnly: pinnedOnlyFilter },
      ),
    [milestones, companionState.evidence, companionState.memories, pinnedOnlyFilter],
  );

  const updateWeeklyLoad = (patch: Partial<WeeklyLoadLog>) => {
    onChangeCompanionState((prev) => ({
      ...prev,
      weeklyLoad: {
        ...prev.weeklyLoad,
        weekKey: getCurrentWeekKey(),
        ...patch,
      },
    }));
  };

  const handleSaveDevlog = (event: React.FormEvent) => {
    event.preventDefault();
    const wins = winsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const blockers = blockersText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const focus = nextFocus.trim();

    if (wins.length === 0 && !focus) return;

    const now = new Date().toISOString();
    const entry: WeeklyDevlog = {
      id: createCompanionId('devlog'),
      weekKey: getCurrentWeekKey(),
      createdAt: now,
      updatedAt: now,
      wins,
      blockers,
      nextFocus: focus,
      linkedMilestoneIds: devlogMilestoneId ? [devlogMilestoneId] : [],
      mood,
    };

    onChangeCompanionState((prev) => ({
      ...prev,
      devlogs: [entry, ...prev.devlogs],
    }));

    setWinsText('');
    setBlockersText('');
    setNextFocus('');
    setDevlogMilestoneId('');
    onNotify?.(VI.companion.devlogTab.savedToast, 'success');
  };

  const handleDeleteDevlog = (devlogId: string) => {
    onChangeCompanionState((prev) => ({
      ...prev,
      devlogs: prev.devlogs.filter((d) => d.id !== devlogId),
    }));
  };

  const handleAddEvidence = (event: React.FormEvent) => {
    event.preventDefault();
    const title = evTitle.trim();
    if (!title) return;

    const item: EvidenceItem = {
      id: createCompanionId('ev'),
      title,
      type: evType,
      domain: evDomain,
      url: evUrl.trim() || undefined,
      dateAchieved: evDate || new Date().toISOString().slice(0, 10),
      impactSummary: evImpact.trim(),
      milestoneIds: evMilestoneId ? [evMilestoneId] : [],
      pinnedForCv: evPinned,
    };

    onChangeCompanionState((prev) => ({
      ...prev,
      evidence: [item, ...prev.evidence],
    }));

    setEvTitle('');
    setEvUrl('');
    setEvImpact('');
    setEvMilestoneId('');
    onNotify?.(VI.companion.evidenceTab.savedEvidenceToast, 'success');
  };

  const handleTogglePinEvidence = (evidenceId: string) => {
    onChangeCompanionState((prev) => ({
      ...prev,
      evidence: prev.evidence.map((item) =>
        item.id === evidenceId ? { ...item, pinnedForCv: !item.pinnedForCv } : item,
      ),
    }));
  };

  const handleDeleteEvidence = (evidenceId: string) => {
    onChangeCompanionState((prev) => ({
      ...prev,
      evidence: prev.evidence.filter((item) => item.id !== evidenceId),
    }));
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(markdownPreview);
      const iso = recordBackupTimestamp();
      onBackupRecorded?.(iso);
      setCopiedRecently(true);
      window.setTimeout(() => setCopiedRecently(false), 2000);
      onNotify?.(VI.companion.evidenceTab.copiedToast, 'success');
    } catch {
      onNotify?.('Không thể sao chép tự động. Vui lòng chọn và sao chép thủ công.', 'error');
    }
  };

  const handleDownloadMarkdown = () => {
    const dateSlug = new Date().toISOString().slice(0, 10);
    downloadMarkdownFile(`ptit-2029-portfolio-${dateSlug}.md`, markdownPreview);
    const iso = recordBackupTimestamp();
    onBackupRecorded?.(iso);
    onNotify?.(VI.companion.evidenceTab.downloadedToast, 'success');
  };

  const gaugeStyles =
    workloadAnalysis.level === 'sustainable'
      ? {
          bar: 'bg-[#426B62]',
          badge: 'border-[#B8D4C3] bg-[#EAF2E8] text-[#426B62]',
          label: VI.companion.loadTab.levels.sustainable,
        }
      : workloadAnalysis.level === 'warning'
        ? {
            bar: 'bg-[#C48B28]',
            badge: 'border-[#E0C59B] bg-[#FBF4E6] text-[#8F6422]',
            label: VI.companion.loadTab.levels.warning,
          }
        : {
            bar: 'bg-[#A94438]',
            badge: 'border-[#D4ABA7] bg-[#F9EDED] text-[#8E413B]',
            label: VI.companion.loadTab.levels.overload,
          };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#233834]/40 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="companion-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#B8D4C3] bg-[#F6FAF5] shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#B8D4C3]/80 bg-[#EAF2E8]/70 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#B8D4C3] bg-white text-[#426B62] shadow-2xs">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="companion-modal-title"
                  className="font-serif-journal text-lg font-semibold text-[#426B62] sm:text-xl"
                >
                  {VI.companion.modalTitle}
                </h2>
                {companionState.weeklyLoad.examMode && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#E0C59B] bg-[#FBF4E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#8F6422]">
                    <Flame className="h-3 w-3" />
                    {companionState.weeklyLoad.examLabel?.trim() || VI.companion.examActiveBadge}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[#516B64] sm:text-sm">
                {VI.companion.modalSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={VI.companion.closeAria}
            className="shrink-0 cursor-pointer rounded-xl border border-[#B8D4C3] bg-white p-2 text-[#516B64] transition-colors hover:bg-[#EAF2E8] hover:text-[#233834]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div
          role="tablist"
          aria-label={VI.companion.modalTitle}
          className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-[#B8D4C3]/75 bg-white/70 px-5 py-2.5 sm:px-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'load'}
            onClick={() => setActiveTab('load')}
            className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
              activeTab === 'load'
                ? 'bg-[#426B62] text-white shadow-2xs'
                : 'text-[#516B64] hover:bg-[#EAF2E8] hover:text-[#233834]'
            }`}
          >
            <Gauge className="h-4 w-4" />
            <span>{VI.companion.tabs.load}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'devlog'}
            onClick={() => setActiveTab('devlog')}
            className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
              activeTab === 'devlog'
                ? 'bg-[#426B62] text-white shadow-2xs'
                : 'text-[#516B64] hover:bg-[#EAF2E8] hover:text-[#233834]'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>{VI.companion.tabs.devlog}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                activeTab === 'devlog'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#EAF2E8] text-[#426B62]'
              }`}
            >
              {companionState.devlogs.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'evidence'}
            onClick={() => setActiveTab('evidence')}
            className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
              activeTab === 'evidence'
                ? 'bg-[#426B62] text-white shadow-2xs'
                : 'text-[#516B64] hover:bg-[#EAF2E8] hover:text-[#233834]'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>{VI.companion.tabs.evidence}</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                activeTab === 'evidence'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#EAF2E8] text-[#426B62]'
              }`}
            >
              {companionState.evidence.length}
            </span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {activeTab === 'load' && (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left Column: Sliders & Exam Mode */}
              <div className="space-y-4 lg:col-span-7">
                <div className="rounded-2xl border border-[#B8D4C3] bg-white p-4 shadow-2xs">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="rounded-full border border-[#B8D4C3] bg-[#EAF2E8] px-2.5 py-0.5 text-xs font-semibold text-[#426B62]">
                      {VI.companion.loadTab.weekBadge(companionState.weeklyLoad.weekKey)}
                    </span>
                    <span className="text-xs font-semibold text-[#516B64]">
                      {VI.companion.loadTab.totalHours(workloadAnalysis.totalHours)}
                    </span>
                  </div>

                  <div className="space-y-3.5">
                    {/* Study Hours */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-[#233834]">
                        <label htmlFor="load-study-hours">
                          {VI.companion.loadTab.studyHoursLabel}
                        </label>
                        <span className="text-[#426B62]">
                          {companionState.weeklyLoad.studyHours}h
                        </span>
                      </div>
                      <input
                        id="load-study-hours"
                        type="range"
                        min={0}
                        max={45}
                        value={companionState.weeklyLoad.studyHours}
                        onChange={(e) =>
                          updateWeeklyLoad({ studyHours: Number(e.target.value) })
                        }
                        className="mt-1.5 h-2 w-full cursor-pointer accent-[#426B62]"
                      />
                    </div>

                    {/* Contest Hours */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-[#233834]">
                        <label htmlFor="load-contest-hours">
                          {VI.companion.loadTab.contestHoursLabel}
                        </label>
                        <span className="text-[#426B62]">
                          {companionState.weeklyLoad.contestHours}h
                        </span>
                      </div>
                      <input
                        id="load-contest-hours"
                        type="range"
                        min={0}
                        max={30}
                        value={companionState.weeklyLoad.contestHours}
                        onChange={(e) =>
                          updateWeeklyLoad({ contestHours: Number(e.target.value) })
                        }
                        className="mt-1.5 h-2 w-full cursor-pointer accent-[#729F91]"
                      />
                    </div>

                    {/* Infra Lab Hours */}
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-[#233834]">
                        <label htmlFor="load-infra-hours">
                          {VI.companion.loadTab.infraLabHoursLabel}
                        </label>
                        <span className="text-[#426B62]">
                          {companionState.weeklyLoad.infraLabHours}h
                        </span>
                      </div>
                      <input
                        id="load-infra-hours"
                        type="range"
                        min={0}
                        max={35}
                        value={companionState.weeklyLoad.infraLabHours}
                        onChange={(e) =>
                          updateWeeklyLoad({ infraLabHours: Number(e.target.value) })
                        }
                        className="mt-1.5 h-2 w-full cursor-pointer accent-[#426B62]"
                      />
                    </div>

                    {/* Sleep & Energy 1-5 */}
                    <div className="grid gap-3 pt-1 sm:grid-cols-2">
                      <div>
                        <span className="block text-xs font-semibold text-[#233834]">
                          {VI.companion.loadTab.sleepLabel}
                        </span>
                        <div className="mt-1.5 grid grid-cols-5 gap-1">
                          {([1, 2, 3, 4, 5] as const).map((score) => (
                            <button
                              key={score}
                              type="button"
                              onClick={() => updateWeeklyLoad({ sleepQuality: score })}
                              className={`cursor-pointer rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                                companionState.weeklyLoad.sleepQuality === score
                                  ? 'border-[#426B62] bg-[#426B62] text-white'
                                  : 'border-[#B8D4C3] bg-[#F6FAF5] text-[#516B64] hover:bg-[#EAF2E8]'
                              }`}
                            >
                              {score}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-[#233834]">
                          {VI.companion.loadTab.energyLabel}
                        </span>
                        <div className="mt-1.5 grid grid-cols-5 gap-1">
                          {([1, 2, 3, 4, 5] as const).map((score) => (
                            <button
                              key={score}
                              type="button"
                              onClick={() => updateWeeklyLoad({ energyScore: score })}
                              className={`cursor-pointer rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                                companionState.weeklyLoad.energyScore === score
                                  ? 'border-[#426B62] bg-[#426B62] text-white'
                                  : 'border-[#B8D4C3] bg-[#F6FAF5] text-[#516B64] hover:bg-[#EAF2E8]'
                              }`}
                            >
                              {score}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Exam Mode Card */}
                <div
                  className={`rounded-2xl border p-4 transition-colors ${
                    companionState.weeklyLoad.examMode
                      ? 'border-[#E0C59B] bg-[#FBF4E6]'
                      : 'border-[#B8D4C3] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#233834]">
                        {VI.companion.loadTab.examModeTitle}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#516B64]">
                        {VI.companion.loadTab.examModeDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={companionState.weeklyLoad.examMode}
                      onClick={() =>
                        updateWeeklyLoad({ examMode: !companionState.weeklyLoad.examMode })
                      }
                      className={`shrink-0 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        companionState.weeklyLoad.examMode
                          ? 'border-[#C48B28] bg-[#C48B28] text-white'
                          : 'border-[#B8D4C3] bg-[#EAF2E8] text-[#426B62] hover:bg-[#DCE9DD]'
                      }`}
                    >
                      {VI.companion.loadTab.examModeToggle}
                    </button>
                  </div>

                  {companionState.weeklyLoad.examMode && (
                    <div className="mt-3">
                      <label
                        htmlFor="exam-label-input"
                        className="block text-[11px] font-semibold text-[#8F6422]"
                      >
                        {VI.companion.loadTab.examLabelInput}
                      </label>
                      <input
                        id="exam-label-input"
                        type="text"
                        value={companionState.weeklyLoad.examLabel ?? ''}
                        onChange={(e) => updateWeeklyLoad({ examLabel: e.target.value })}
                        placeholder={VI.companion.loadTab.examLabelPlaceholder}
                        className="mt-1 w-full rounded-xl border border-[#E0C59B] bg-white px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#C48B28]"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Gauge & Schedule Conflicts */}
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-2xl border border-[#B8D4C3] bg-white p-4 shadow-2xs">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#516B64]">
                      {VI.companion.loadTab.loadIndexTitle}
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${gaugeStyles.badge}`}
                    >
                      {gaugeStyles.label}
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="font-serif-journal text-4xl font-semibold text-[#233834]">
                      {workloadAnalysis.loadIndex}
                    </span>
                    <span className="text-xs text-[#516B64]">/ 100</span>
                  </div>

                  <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-[#EAF2E8]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${gaugeStyles.bar}`}
                      style={{ width: `${workloadAnalysis.loadIndex}%` }}
                    />
                  </div>

                  <p className="mt-3 rounded-xl bg-[#F6FAF5] p-3 text-xs leading-relaxed text-[#233834]">
                    {workloadAnalysis.recommendation}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#B8D4C3] bg-white p-4 shadow-2xs">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#C48B28]" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#516B64]">
                      {VI.companion.loadTab.conflictsHeading}
                    </h3>
                  </div>

                  {workloadAnalysis.conflicts.length === 0 ? (
                    <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#EAF2E8]/70 p-3 text-xs text-[#426B62]">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{VI.companion.loadTab.noConflicts}</span>
                    </div>
                  ) : (
                    <ul className="mt-3 space-y-2">
                      {workloadAnalysis.conflicts.map((conflict) => (
                        <li
                          key={conflict.id}
                          className="rounded-xl border border-[#E0C59B]/80 bg-[#FBF4E6]/70 p-2.5 text-xs"
                        >
                          <p className="font-semibold text-[#233834]">
                            {conflict.academicMilestone.title} ↔{' '}
                            {conflict.concurrentMilestone.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#8F6422]">
                            {conflict.overlapDescription}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'devlog' && (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Quick 3-line Check-in Form */}
              <form
                onSubmit={handleSaveDevlog}
                className="space-y-3.5 rounded-2xl border border-[#B8D4C3] bg-white p-4 shadow-2xs lg:col-span-5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-serif-journal text-base font-semibold text-[#426B62]">
                    {VI.companion.devlogTab.heading}
                  </h3>
                  <span className="rounded-full bg-[#EAF2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#426B62]">
                    {getCurrentWeekKey()}
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="devlog-wins"
                    className="block text-xs font-semibold text-[#233834]"
                  >
                    {VI.companion.devlogTab.winsLabel}
                  </label>
                  <textarea
                    id="devlog-wins"
                    rows={3}
                    value={winsText}
                    onChange={(e) => setWinsText(e.target.value)}
                    placeholder={VI.companion.devlogTab.winsPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="devlog-blockers"
                    className="block text-xs font-semibold text-[#233834]"
                  >
                    {VI.companion.devlogTab.blockersLabel}
                  </label>
                  <textarea
                    id="devlog-blockers"
                    rows={2}
                    value={blockersText}
                    onChange={(e) => setBlockersText(e.target.value)}
                    placeholder={VI.companion.devlogTab.blockersPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="devlog-next-focus"
                    className="block text-xs font-semibold text-[#233834]"
                  >
                    {VI.companion.devlogTab.nextFocusLabel}
                  </label>
                  <input
                    id="devlog-next-focus"
                    type="text"
                    value={nextFocus}
                    onChange={(e) => setNextFocus(e.target.value)}
                    placeholder={VI.companion.devlogTab.nextFocusPlaceholder}
                    className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                  />
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#233834]">
                    {VI.companion.devlogTab.moodLabel}
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2">
                    {MOOD_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setMood(option)}
                        className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all ${
                          mood === option
                            ? 'border-[#426B62] bg-[#426B62] text-white'
                            : 'border-[#B8D4C3] bg-[#F6FAF5] text-[#516B64] hover:bg-[#EAF2E8]'
                        }`}
                      >
                        {VI.companion.devlogTab.moods[option]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="devlog-milestone"
                    className="block text-xs font-semibold text-[#233834]"
                  >
                    {VI.companion.devlogTab.linkedMilestoneLabel}
                  </label>
                  <select
                    id="devlog-milestone"
                    value={devlogMilestoneId}
                    onChange={(e) => setDevlogMilestoneId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                  >
                    <option value="">{VI.companion.devlogTab.noMilestoneOption}</option>
                    {milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#426B62] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#34564E]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{VI.companion.devlogTab.saveButton}</span>
                </button>
              </form>

              {/* Chronological List */}
              <div className="space-y-3 lg:col-span-7">
                {companionState.devlogs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#B8D4C3] bg-white/70 p-8 text-center text-xs text-[#516B64]">
                    {VI.companion.devlogTab.emptyList}
                  </div>
                ) : (
                  companionState.devlogs.map((log) => (
                    <article
                      key={log.id}
                      className="rounded-2xl border border-[#B8D4C3] bg-white p-4 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#EAF2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#426B62]">
                            {log.weekKey}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${MOOD_STYLES[log.mood]}`}
                          >
                            {VI.companion.devlogTab.moods[log.mood]}
                          </span>
                          <span className="text-[11px] text-[#516B64]">
                            {log.createdAt.slice(0, 10)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteDevlog(log.id)}
                          aria-label={VI.companion.devlogTab.deleteAria}
                          className="cursor-pointer rounded-lg p-1.5 text-[#516B64] transition-colors hover:bg-[#F9EDED] hover:text-[#8E413B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {log.wins.length > 0 && (
                        <ul className="mt-2.5 space-y-1 text-xs text-[#233834]">
                          {log.wins.map((win, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#426B62]" />
                              <span>{win}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {log.blockers.length > 0 && (
                        <p className="mt-2 rounded-lg bg-[#FBF4E6]/70 px-2.5 py-1.5 text-xs text-[#8F6422]">
                          Điểm nghẽn: {log.blockers.join('; ')}
                        </p>
                      )}

                      {log.nextFocus && (
                        <p className="mt-2 text-xs font-medium text-[#426B62]">
                          → Trọng tâm tuần tới: {log.nextFocus}
                        </p>
                      )}

                      {log.linkedMilestoneIds.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {log.linkedMilestoneIds.map((mId) => {
                            const linked = milestoneLookup.get(mId);
                            if (!linked) return null;
                            return (
                              <span
                                key={mId}
                                className="rounded-full border border-[#B8D4C3] bg-[#F6FAF5] px-2 py-0.5 text-[10px] font-medium text-[#516B64]"
                              >
                                {linked.title}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'evidence' && (
            <div className="space-y-5">
              <div className="grid gap-5 lg:grid-cols-12">
                {/* Add Evidence Form */}
                <form
                  onSubmit={handleAddEvidence}
                  className="space-y-3 rounded-2xl border border-[#B8D4C3] bg-white p-4 shadow-2xs lg:col-span-5"
                >
                  <h3 className="font-serif-journal text-base font-semibold text-[#426B62]">
                    {VI.companion.evidenceTab.formHeading}
                  </h3>

                  <div>
                    <label
                      htmlFor="ev-title"
                      className="block text-xs font-semibold text-[#233834]"
                    >
                      {VI.companion.evidenceTab.titleLabel}
                    </label>
                    <input
                      id="ev-title"
                      type="text"
                      required
                      value={evTitle}
                      onChange={(e) => setEvTitle(e.target.value)}
                      placeholder={VI.companion.evidenceTab.titlePlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="ev-type"
                        className="block text-xs font-semibold text-[#233834]"
                      >
                        {VI.companion.evidenceTab.typeLabel}
                      </label>
                      <select
                        id="ev-type"
                        value={evType}
                        onChange={(e) => setEvType(e.target.value as EvidenceType)}
                        className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                      >
                        {EVIDENCE_TYPE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {VI.companion.evidenceTab.types[opt]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="ev-domain"
                        className="block text-xs font-semibold text-[#233834]"
                      >
                        {VI.companion.evidenceTab.domainLabel}
                      </label>
                      <select
                        id="ev-domain"
                        value={evDomain}
                        onChange={(e) => setEvDomain(e.target.value as EvidenceDomain)}
                        className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                      >
                        {EVIDENCE_DOMAIN_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {VI.companion.evidenceTab.domains[opt]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="ev-url"
                        className="block text-xs font-semibold text-[#233834]"
                      >
                        {VI.companion.evidenceTab.urlLabel}
                      </label>
                      <input
                        id="ev-url"
                        type="url"
                        value={evUrl}
                        onChange={(e) => setEvUrl(e.target.value)}
                        placeholder={VI.companion.evidenceTab.urlPlaceholder}
                        className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="ev-date"
                        className="block text-xs font-semibold text-[#233834]"
                      >
                        {VI.companion.evidenceTab.dateLabel}
                      </label>
                      <input
                        id="ev-date"
                        type="date"
                        value={evDate}
                        onChange={(e) => setEvDate(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="ev-impact"
                      className="block text-xs font-semibold text-[#233834]"
                    >
                      {VI.companion.evidenceTab.impactLabel}
                    </label>
                    <textarea
                      id="ev-impact"
                      rows={2}
                      value={evImpact}
                      onChange={(e) => setEvImpact(e.target.value)}
                      placeholder={VI.companion.evidenceTab.impactPlaceholder}
                      className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-3 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ev-milestone"
                      className="block text-xs font-semibold text-[#233834]"
                    >
                      {VI.companion.evidenceTab.milestoneLabel}
                    </label>
                    <select
                      id="ev-milestone"
                      value={evMilestoneId}
                      onChange={(e) => setEvMilestoneId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[#B8D4C3] bg-[#F6FAF5] px-2.5 py-2 text-xs text-[#233834] outline-hidden focus:border-[#426B62]"
                    >
                      <option value="">{VI.companion.devlogTab.noMilestoneOption}</option>
                      {milestones.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#233834]">
                    <input
                      type="checkbox"
                      checked={evPinned}
                      onChange={(e) => setEvPinned(e.target.checked)}
                      className="h-4 w-4 rounded border-[#B8D4C3] accent-[#426B62]"
                    />
                    <span>{VI.companion.evidenceTab.pinForCvLabel}</span>
                  </label>

                  <button
                    type="submit"
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#426B62] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#34564E]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{VI.companion.evidenceTab.addButton}</span>
                  </button>
                </form>

                {/* Evidence List & Filter */}
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPinnedOnlyFilter((prev) => !prev)}
                      aria-pressed={pinnedOnlyFilter}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        pinnedOnlyFilter
                          ? 'border-[#426B62] bg-[#426B62] text-white'
                          : 'border-[#B8D4C3] bg-white text-[#426B62] hover:bg-[#EAF2E8]'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                      <span>{VI.companion.evidenceTab.pinnedFilter}</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyMarkdown}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-3 py-1.5 text-xs font-semibold text-[#233834] transition-colors hover:bg-[#EAF2E8]"
                      >
                        {copiedRecently ? (
                          <Check className="h-3.5 w-3.5 text-[#426B62]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#426B62]" />
                        )}
                        <span>{VI.companion.evidenceTab.copyMd}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadMarkdown}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#426B62] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#34564E]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{VI.companion.evidenceTab.downloadMd}</span>
                      </button>
                    </div>
                  </div>

                  {filteredEvidence.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#B8D4C3] bg-white/70 p-6 text-center text-xs text-[#516B64]">
                      {VI.companion.evidenceTab.emptyEvidence}
                    </div>
                  ) : (
                    <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                      {filteredEvidence.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-[#B8D4C3] bg-white p-3.5 shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full bg-[#EAF2E8] px-2 py-0.5 text-[10px] font-semibold text-[#426B62]">
                                  {VI.companion.evidenceTab.types[item.type]}
                                </span>
                                <span className="rounded-full border border-[#B8D4C3] bg-[#F6FAF5] px-2 py-0.5 text-[10px] font-medium text-[#516B64]">
                                  {VI.companion.evidenceTab.domains[item.domain]}
                                </span>
                                <span className="text-[11px] text-[#516B64]">
                                  {item.dateAchieved}
                                </span>
                              </div>
                              <div className="mt-1 flex items-center gap-1.5">
                                <h4 className="truncate text-sm font-semibold text-[#233834]">
                                  {item.title}
                                </h4>
                                {item.url && (
                                  <a
                                    href={item.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={item.title}
                                    className="text-[#426B62] hover:text-[#233834]"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </a>
                                )}
                              </div>
                              {item.impactSummary && (
                                <p className="mt-1 text-xs leading-relaxed text-[#516B64]">
                                  {item.impactSummary}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleTogglePinEvidence(item.id)}
                                title={VI.companion.evidenceTab.pinForCvLabel}
                                className={`cursor-pointer rounded-lg border p-1.5 transition-colors ${
                                  item.pinnedForCv
                                    ? 'border-[#426B62] bg-[#EAF2E8] text-[#426B62]'
                                    : 'border-[#B8D4C3] bg-white text-[#516B64] hover:bg-[#F6FAF5]'
                                }`}
                              >
                                {item.pinnedForCv ? (
                                  <Pin className="h-3.5 w-3.5" />
                                ) : (
                                  <PinOff className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEvidence(item.id)}
                                className="cursor-pointer rounded-lg p-1.5 text-[#516B64] transition-colors hover:bg-[#F9EDED] hover:text-[#8E413B]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* JSON Journey Backup & Restore Card */}
                  {onExportJson && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B8D4C3] bg-[#EAF2E8]/70 p-3.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#426B62]" />
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold text-[#233834]">
                            {VI.companion.evidenceTab.backupCardHeading}
                          </h4>
                          <p className="mt-0.5 text-[11px] text-[#516B64]">
                            {VI.companion.evidenceTab.backupCardDesc}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={onExportJson}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#426B62] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#34564E]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{VI.companion.evidenceTab.exportJsonBtn}</span>
                        </button>
                        {onImportJson && (
                          <>
                            <button
                              type="button"
                              onClick={() => backupFileInputRef.current?.click()}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-3 py-1.5 text-xs font-semibold text-[#233834] transition-colors hover:bg-[#F6FAF5]"
                            >
                              <Upload className="h-3.5 w-3.5 text-[#729F91]" />
                              <span>{VI.companion.evidenceTab.importJsonBtn}</span>
                            </button>
                            <input
                              ref={backupFileInputRef}
                              type="file"
                              accept="application/json,.json"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  onImportJson(file);
                                  e.target.value = '';
                                }
                              }}
                              className="hidden"
                            />
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Live Markdown Preview */}
                  <div className="rounded-2xl border border-[#B8D4C3] bg-white p-3.5">
                    <div className="mb-2 flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-[#516B64]">
                        {VI.companion.evidenceTab.previewHeading}
                      </h4>
                      <span className="text-[11px] text-[#729F91]">Markdown (.md)</span>
                    </div>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-[#F6FAF5] p-3 font-mono text-[11px] leading-relaxed text-[#233834]">
                      {markdownPreview}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
