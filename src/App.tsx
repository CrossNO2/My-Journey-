import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Map as MapIcon, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { DioramaWorld3D } from './diorama3d/DioramaWorld3D';
import { CompanionModal, type CompanionTab } from './components/CompanionModal';
import { Header } from './components/Header';
import { IslandExplorer } from './components/IslandExplorer';
import { MilestoneDetailPanel } from './components/MilestoneDetailPanel';
import { MilestoneFormModal } from './components/MilestoneFormModal';
import { MobileWorldMap } from './components/MobileWorldMap';
import { SkyPresetSwitcher } from './components/SkyPresetSwitcher';
import { TimelineView } from './components/TimelineView';
import { WorldMap } from './components/WorldMap';
import { INITIAL_MILESTONES } from './data/initialData';
import { VI } from './i18n/vi';
import type { CompanionState, MemoryCapsule } from './types/companion';
import type { IslandId, Milestone, MilestoneStatus, ViewMode } from './types/journey';
import { AmbientJournalSynth } from './utils/ambientAudio';
import {
  getStoredBackupDismissedMs,
  getStoredLastBackupMs,
  recordBackupDismissal,
  recordBackupTimestamp,
  shouldShowBackupReminderFromTimestamps,
} from './utils/backupReminder';
import { loadCompanionState, saveCompanionState } from './utils/companionStorage';
import { proceduralSfx } from './utils/proceduralSfx';
import { isLegacyOrValidMilestone, migrateMilestones } from './utils/migration';
import { resolveMilestoneIsland } from './utils/progress';

const STORAGE_MILESTONES_KEY = 'my-journey-2029:milestones';
const STORAGE_VOLUME_KEY = 'my-journey-2029:music-volume';

function loadInitialMilestones(): Milestone[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_MILESTONES_KEY);
    if (raw === null) {
      return INITIAL_MILESTONES;
    }
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return [];
      }
      if (parsed.every(isLegacyOrValidMilestone)) {
        return migrateMilestones(parsed, { backupToStorage: true });
      }
      const migrated = migrateMilestones(parsed, { backupToStorage: true });
      if (migrated.length > 0) {
        return migrated;
      }
    }
  } catch {
    // Fallback cleanly if localStorage is corrupted or unavailable
  }
  return INITIAL_MILESTONES;
}

function loadInitialVolume(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_VOLUME_KEY);
    if (!raw) return 0.35;
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 0 && num <= 1) {
      return num;
    }
  } catch {
    // Ignore storage read error
  }
  return 0.35;
}

export default function App() {
  const [milestones, setMilestones] = useState<Milestone[]>(loadInitialMilestones);
  const [activeView, setActiveView] = useState<ViewMode>('map');
  const [mapRenderMode, setMapRenderMode] = useState<'3d' | '2d'>('3d');
  const [zenMode, setZenMode] = useState(false);
  const [activeIslandId, setActiveIslandId] = useState<IslandId | null>(null);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [companionState, setCompanionState] = useState<CompanionState>(loadCompanionState);
  const [companionModalOpen, setCompanionModalOpen] = useState(false);
  const [companionInitialTab, setCompanionInitialTab] = useState<CompanionTab>('load');
  const [lastBackupAtMs, setLastBackupAtMs] = useState<number | null>(() => getStoredLastBackupMs());
  const [backupDismissedAtMs, setBackupDismissedAtMs] = useState<number | null>(() =>
    getStoredBackupDismissedMs(),
  );
  const [formState, setFormState] = useState<{
    open: boolean;
    editing: Milestone | null;
    defaultIslandId?: IslandId;
    defaultParentId?: string;
    defaultDate?: string;
  }>({ open: false, editing: null });

  const [musicEnabled, setMusicEnabled] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [musicVolume, setMusicVolume] = useState<number>(loadInitialVolume);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    tone: 'success' | 'error';
  } | null>(null);

  const synthRef = useRef<AmbientJournalSynth | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (text: string, tone: 'success' | 'error' = 'success') => {
    setToastMessage({ text, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3800);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_MILESTONES_KEY, JSON.stringify(milestones));
    } catch {
      // Ignore quota errors
    }
  }, [milestones]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_VOLUME_KEY, String(musicVolume));
    } catch {
      // Ignore storage errors
    }
  }, [musicVolume]);

  useEffect(() => {
    saveCompanionState(companionState);
  }, [companionState]);

  useEffect(() => {
    proceduralSfx.setAudioState({
      enabled: musicEnabled,
      muted: musicMuted,
      volume: musicVolume,
    });
  }, [musicEnabled, musicMuted, musicVolume]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      synthRef.current?.dispose();
      proceduralSfx.dispose();
    };
  }, []);

  const selectedMilestone = useMemo(
    () => milestones.find((m) => m.id === selectedMilestoneId) ?? null,
    [milestones, selectedMilestoneId],
  );

  const handleViewChange = (nextView: ViewMode) => {
    setActiveView(nextView);
    if (nextView !== 'map') {
      setZenMode(false);
    } else {
      setActiveIslandId(null);
    }
  };

  const handleToggleMusic = () => {
    if (!synthRef.current) {
      synthRef.current = new AmbientJournalSynth();
      synthRef.current.setVolume(musicVolume);
      synthRef.current.setMuted(musicMuted);
    }

    if (musicEnabled) {
      synthRef.current.stop();
      setMusicEnabled(false);
    } else {
      synthRef.current.setVolume(musicVolume);
      synthRef.current.setMuted(false);
      setMusicMuted(false);
      synthRef.current.start();
      setMusicEnabled(true);
      proceduralSfx.setAudioState({ enabled: true, muted: false, volume: musicVolume });
      proceduralSfx.unlock();
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !musicMuted;
    setMusicMuted(nextMuted);
    synthRef.current?.setMuted(nextMuted);
  };

  const handleVolumeChange = (nextVolume: number) => {
    setMusicVolume(nextVolume);
    if (nextVolume > 0 && musicMuted) {
      setMusicMuted(false);
      synthRef.current?.setMuted(false);
    }
    synthRef.current?.setVolume(nextVolume);
  };

  const handleSaveMilestone = (saved: Milestone) => {
    const normalizedSaved: Milestone =
      saved.status === 'Completed'
        ? { ...saved, completedAt: saved.completedAt ?? new Date().toISOString() }
        : { ...saved, completedAt: undefined };
    setMilestones((prev) => {
      const exists = prev.some((m) => m.id === normalizedSaved.id);
      if (exists) {
        return prev.map((m) => (m.id === normalizedSaved.id ? normalizedSaved : m));
      }
      return [...prev, normalizedSaved];
    });
    setFormState({ open: false, editing: null });
    setSelectedMilestoneId(normalizedSaved.id);
    showToast(VI.toast.saved(normalizedSaved.title));
  };

  const handleUpdateMilestone = (updated: Milestone) => {
    const normalizedUpdated: Milestone =
      updated.status === 'Completed'
        ? { ...updated, completedAt: updated.completedAt ?? new Date().toISOString() }
        : { ...updated, completedAt: undefined };
    setMilestones((prev) =>
      prev.map((m) => (m.id === normalizedUpdated.id ? normalizedUpdated : m)),
    );
    showToast(VI.toast.updated(normalizedUpdated.title));
  };

  const handleDeleteMilestone = (milestoneId: string) => {
    setMilestones((prev) =>
      prev
        .filter((m) => m.id !== milestoneId)
        .map((m) => (m.parentId === milestoneId ? { ...m, parentId: undefined } : m)),
    );
    setSelectedMilestoneId(null);
    showToast(VI.toast.deleted);
  };

  const handleToggleChecklistItem = (milestoneId: string, itemId: string) => {
    setMilestones((prev) =>
      prev.map((m) => {
        if (m.id !== milestoneId) return m;
        const nextChecklist = m.checklist.map((item) =>
          item.id === itemId ? { ...item, completed: !item.completed } : item,
        );
        return { ...m, checklist: nextChecklist };
      }),
    );
  };

  const handleChangeStatus = (milestoneId: string, status: MilestoneStatus) => {
    setMilestones((prev) =>
      prev.map((m) => {
        if (m.id !== milestoneId) return m;
        if (status === 'Completed') {
          return { ...m, status, completedAt: m.completedAt ?? new Date().toISOString() };
        }
        return { ...m, status, completedAt: undefined };
      }),
    );
    if (status === 'Completed') {
      proceduralSfx.playMilestoneComplete();
    }
  };

  const handleExportJson = () => {
    const payload = {
      version: 4,
      app: VI.brand.exportAppName,
      exportedAt: new Date().toISOString(),
      milestones,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `my-journey-2029-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    const backupIso = recordBackupTimestamp();
    const parsedMs = Date.parse(backupIso);
    setLastBackupAtMs(Number.isNaN(parsedMs) ? Date.now() : parsedMs);
    showToast(VI.toast.exported);
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);

      let candidateList: unknown = parsed;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        candidateList = (parsed as Record<string, unknown>).milestones;
      }

      if (!Array.isArray(candidateList) || candidateList.length === 0) {
        showToast(VI.toast.importInvalidArray, 'error');
        return;
      }

      if (!candidateList.every(isLegacyOrValidMilestone)) {
        showToast(VI.toast.importInvalidFields, 'error');
        return;
      }

      const migrated = migrateMilestones(candidateList, { backupToStorage: true });
      setMilestones(migrated);
      setSelectedMilestoneId(null);
      showToast(VI.toast.importSuccess(migrated.length));
    } catch {
      showToast(VI.toast.importReadError, 'error');
    }
  };

  const handleResetDefaultRoadmap = () => {
    setMilestones(INITIAL_MILESTONES);
    setSelectedMilestoneId(null);
    showToast(VI.toast.resetSuccess);
  };

  const handleAddMemory = (memoryInput: Omit<MemoryCapsule, 'id'>) => {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `mem-${crypto.randomUUID().slice(0, 8)}`
        : `mem-${Date.now().toString(36)}`;
    setCompanionState((prev) => ({
      ...prev,
      memories: [{ id, ...memoryInput }, ...prev.memories],
    }));
    showToast(VI.companion.detailBox.memorySavedToast);
  };

  const handleDeleteMemory = (memoryId: string) => {
    setCompanionState((prev) => ({
      ...prev,
      memories: prev.memories.filter((mem) => mem.id !== memoryId),
    }));
  };

  const modeToggleButton = (
    <div
      role="group"
      aria-label={VI.worldMap.modeToggleAria}
      className="inline-flex items-center rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/95 p-0.5 shadow-sm backdrop-blur-md"
    >
      <button
        type="button"
        onClick={() => setMapRenderMode('3d')}
        aria-pressed={mapRenderMode === '3d'}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
          mapRenderMode === '3d'
            ? 'bg-[#426B62] text-white shadow-xs'
            : 'text-[#516B64] hover:text-[#233834]'
        }`}
      >
        <Box className="h-3.5 w-3.5" />
        <span>{VI.worldMap.diorama3D}</span>
      </button>
      <button
        type="button"
        onClick={() => setMapRenderMode('2d')}
        aria-pressed={mapRenderMode === '2d'}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
          mapRenderMode === '2d'
            ? 'bg-[#426B62] text-white shadow-xs'
            : 'text-[#516B64] hover:text-[#233834]'
        }`}
      >
        <MapIcon className="h-3.5 w-3.5" />
        <span>{VI.worldMap.map2D}</span>
      </button>
    </div>
  );

  const fallback2DContent =
    activeIslandId === null ? (
      <>
        <WorldMap
          milestones={milestones}
          onSelectIsland={(islandId) => setActiveIslandId(islandId)}
          onSelectMilestone={(milestone) => setSelectedMilestoneId(milestone.id)}
        />
        <MobileWorldMap
          milestones={milestones}
          onSelectIsland={(islandId) => setActiveIslandId(islandId)}
          onSelectMilestone={(milestone) => setSelectedMilestoneId(milestone.id)}
        />
      </>
    ) : (
      <IslandExplorer
        islandId={activeIslandId}
        milestones={milestones}
        onBack={() => setActiveIslandId(null)}
        onSelectMilestone={(milestone) => setSelectedMilestoneId(milestone.id)}
        onAddMilestone={(islandId) =>
          setFormState({ open: true, editing: null, defaultIslandId: islandId })
        }
      />
    );

  const isZenActive = zenMode && activeView === 'map' && mapRenderMode === '3d';
  const showBackupReminder = useMemo(
    () =>
      shouldShowBackupReminderFromTimestamps(
        milestones,
        companionState,
        lastBackupAtMs,
        backupDismissedAtMs,
      ),
    [milestones, companionState, lastBackupAtMs, backupDismissedAtMs],
  );

  const handleDismissBackupReminder = () => {
    const iso = recordBackupDismissal();
    const parsedMs = Date.parse(iso);
    setBackupDismissedAtMs(Number.isNaN(parsedMs) ? Date.now() : parsedMs);
  };

  return (
    <div className="min-h-screen overflow-x-hidden pb-12 text-[#233834]">
      <div
        data-zen-active={isZenActive ? 'true' : 'false'}
        className={
          isZenActive
            ? 'pointer-events-none opacity-0 transition-opacity duration-300 [&_*]:pointer-events-none'
            : 'opacity-100 transition-opacity duration-300'
        }
      >
        <Header
          activeView={activeView}
          onViewChange={handleViewChange}
          onAddMilestone={() =>
            setFormState({
              open: true,
              editing: null,
              defaultIslandId: activeView === 'map' ? (activeIslandId ?? undefined) : undefined,
            })
          }
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onOpenCompanion={() => {
            setCompanionInitialTab('load');
            setCompanionModalOpen(true);
          }}
          examMode={companionState.weeklyLoad.examMode}
          musicEnabled={musicEnabled}
          musicMuted={musicMuted}
          musicVolume={musicVolume}
          onToggleMusic={handleToggleMusic}
          onToggleMute={handleToggleMute}
          onVolumeChange={handleVolumeChange}
        />
      </div>

      {/* Compact Non-blocking Mist Green Floating Backup Reminder Toast */}
      {showBackupReminder && !isZenActive && (
        <div className="pointer-events-none fixed bottom-24 right-4 left-4 z-40 flex justify-end sm:left-auto sm:bottom-6 sm:right-6">
          <div
            role="status"
            aria-live="polite"
            className="backup-reminder-toast-enter pointer-events-auto flex w-full max-w-[340px] flex-col gap-2 rounded-2xl border border-[#B8D4C3] bg-[#F6FAF5]/95 px-3.5 py-2.5 text-xs text-[#233834] shadow-[0_12px_28px_rgba(34,27,44,0.14)] backdrop-blur-md"
          >
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#B8D4C3] bg-[#E3EFE8] text-[#426B62]">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
              <p className="min-w-0 flex-1 leading-snug font-medium text-[#233834]">
                {VI.backupReminder.message}
              </p>
            </div>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCompanionInitialTab('evidence');
                  setCompanionModalOpen(true);
                }}
                className="cursor-pointer whitespace-nowrap rounded-lg bg-[#426B62] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#34564E]"
              >
                {VI.backupReminder.openBackupBtn}
              </button>
              <button
                type="button"
                onClick={handleDismissBackupReminder}
                aria-label={VI.backupReminder.dismissAria}
                title={VI.backupReminder.dismissLabel}
                className="cursor-pointer rounded-lg border border-[#B8D4C3] bg-white p-1 text-[#516B64] transition-colors hover:bg-[#EAF2E8] hover:text-[#233834]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback Banner */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-xs font-semibold shadow-lg ${
              toastMessage.tone === 'error'
                ? 'border-[#D4ABA7] bg-[#F9EDED] text-[#8E413B]'
                : 'border-[#B8D4C3] bg-[#E3EFE8] text-[#426B62]'
            }`}
          >
            {toastMessage.text}
          </div>
        </div>
      )}

      <main>
        {activeView === 'map' ? (
          mapRenderMode === '3d' ? (
            <DioramaWorld3D
              milestones={milestones}
              activeIslandId={activeIslandId}
              detailOpen={selectedMilestoneId !== null || companionModalOpen}
              zenMode={isZenActive}
              onZenModeChange={setZenMode}
              onSelectIsland={(islandId) => setActiveIslandId(islandId)}
              onSelectMilestone={(milestone) => setSelectedMilestoneId(milestone.id)}
              onAddMilestone={(islandId) =>
                setFormState({ open: true, editing: null, defaultIslandId: islandId })
              }
              fallbackContent={fallback2DContent}
              modeToggle={modeToggleButton}
            />
          ) : (
            <div>
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-2 px-4 pt-3 sm:px-6 lg:px-8">
                <SkyPresetSwitcher />
                {modeToggleButton}
              </div>
              {fallback2DContent}
            </div>
          )
        ) : (
          <TimelineView
            milestones={milestones}
            onSelectMilestone={(milestone) => setSelectedMilestoneId(milestone.id)}
            onAddMilestone={(defaultDate) =>
              setFormState({ open: true, editing: null, defaultDate })
            }
          />
        )}
      </main>

      {/* Subtle Journal Footer */}
      <footer
        className={`mx-auto mt-8 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-[#B8D4C3]/80 px-4 pt-5 text-xs text-[#516B64] transition-opacity duration-300 sm:flex-row sm:px-6 lg:px-8 ${
          isZenActive ? 'pointer-events-none opacity-0 [&_*]:pointer-events-none' : 'opacity-100'
        }`}
      >
        <p>{VI.footer.caption}</p>
        <button
          type="button"
          onClick={handleResetDefaultRoadmap}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[#516B64] transition-colors hover:bg-[#DCE9DD] hover:text-[#233834]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{VI.footer.resetDefault}</span>
        </button>
      </footer>

      {/* Milestone Detail Slide-Over / Bottom-Sheet Panel */}
      {selectedMilestone && (
        <MilestoneDetailPanel
          key={selectedMilestone.id}
          milestone={selectedMilestone}
          allMilestones={milestones}
          memories={companionState.memories.filter(
            (mem) => mem.milestoneId === selectedMilestone.id,
          )}
          evidence={companionState.evidence.filter((ev) =>
            ev.milestoneIds.includes(selectedMilestone.id),
          )}
          onAddMemory={handleAddMemory}
          onDeleteMemory={handleDeleteMemory}
          onClose={() => setSelectedMilestoneId(null)}
          onEdit={(milestone) => {
            setSelectedMilestoneId(null);
            setFormState({ open: true, editing: milestone });
          }}
          onUpdateMilestone={handleUpdateMilestone}
          onDelete={handleDeleteMilestone}
          onToggleChecklistItem={handleToggleChecklistItem}
          onChangeStatus={handleChangeStatus}
          onAddSubMilestone={(parent) => {
            setSelectedMilestoneId(null);
            setFormState({
              open: true,
              editing: null,
              defaultIslandId: resolveMilestoneIsland(parent),
              defaultParentId: parent.id,
            });
          }}
          onSelectMilestone={(milestone) => setSelectedMilestoneId(milestone.id)}
        />
      )}

      {/* Add / Edit Milestone Modal */}
      {formState.open && (
        <MilestoneFormModal
          key={
            formState.editing?.id ??
            `${formState.defaultIslandId ?? 'default'}-${formState.defaultParentId ?? 'root'}-${formState.defaultDate ?? 'new'}`
          }
          initialMilestone={formState.editing}
          defaultIslandId={formState.defaultIslandId}
          defaultParentId={formState.defaultParentId}
          defaultDate={formState.defaultDate}
          allMilestones={milestones}
          onClose={() => setFormState({ open: false, editing: null })}
          onSave={handleSaveMilestone}
        />
      )}

      {/* Companion Modal (Giai đoạn 4) */}
      {companionModalOpen && (
        <CompanionModal
          key={companionInitialTab}
          milestones={milestones}
          companionState={companionState}
          initialTab={companionInitialTab}
          onChangeCompanionState={setCompanionState}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onBackupRecorded={(iso) => {
            const parsedMs = Date.parse(iso);
            setLastBackupAtMs(Number.isNaN(parsedMs) ? Date.now() : parsedMs);
          }}
          onClose={() => setCompanionModalOpen(false)}
          onNotify={(msg, tone) => showToast(msg, tone)}
        />
      )}
    </div>
  );
}
