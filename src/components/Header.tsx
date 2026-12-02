import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Compass,
  Download,
  Map as MapIcon,
  Menu,
  Music,
  Plus,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VI } from '../i18n/vi';
import type { ViewMode } from '../types/journey';

interface HeaderProps {
  activeView: ViewMode;
  onViewChange: (view: ViewMode) => void;
  onAddMilestone: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenCompanion: () => void;
  examMode?: boolean;
  musicEnabled: boolean;
  musicMuted: boolean;
  musicVolume: number;
  onToggleMusic: () => void;
  onToggleMute: () => void;
  onVolumeChange: (volume: number) => void;
}

export function Header({
  activeView,
  onViewChange,
  onAddMilestone,
  onExportJson,
  onImportJson,
  onOpenCompanion,
  examMode = false,
  musicEnabled,
  musicMuted,
  musicVolume,
  onToggleMusic,
  onToggleMute,
  onVolumeChange,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onImportJson(file);
      event.target.value = '';
      setMobileMenuOpen(false);
    }
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [mobileMenuOpen]);

  return (
    <header className="relative z-30 border-b border-[#B8D4C3] bg-[#F6FAF5]/95 backdrop-blur-md md:sticky md:top-0">
      <div className="mx-auto max-w-7xl px-4 py-2.5 sm:px-6 sm:py-3 lg:px-8">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
          {/* Brand & Academic Path Subtitle + Mobile Menu Trigger */}
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[#B8D4C3] bg-[#EAF2E8] text-[#426B62] shadow-2xs xl:h-10 xl:w-10">
                <Compass className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 xl:gap-2">
                  <h1 className="font-serif-journal whitespace-nowrap text-base font-semibold tracking-tight text-[#426B62] sm:text-xl">
                    {VI.brand.title}
                  </h1>
                  <span className="whitespace-nowrap rounded-full border border-[#B8D4C3] bg-[#EAF2E8] px-2 py-0.5 text-[10px] font-medium text-[#426B62] sm:text-[11px]">
                    {VI.brand.badge}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[#516B64] sm:text-xs lg:max-w-[280px] xl:max-w-none">
                  {VI.brand.subtitle}
                </p>
              </div>
            </div>

            {/* Mobile Secondary Actions Menu (<768px) */}
            <div ref={mobileMenuRef} className="relative shrink-0 md:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-expanded={mobileMenuOpen}
                aria-haspopup="true"
                aria-label={mobileMenuOpen ? VI.header.closeMenuAria : VI.header.openMenuAria}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#B8D4C3] bg-white text-[#426B62] shadow-2xs transition-colors hover:bg-[#EAF2E8]"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>

              {mobileMenuOpen && (
                <div
                  role="menu"
                  aria-label={VI.header.mobileMenuAria}
                  className="absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-[#B8D4C3] bg-[#F6FAF5] p-3 shadow-lg"
                >
                  <div className="space-y-2.5">
                    {/* Ambient Audio Section */}
                    <div className="rounded-xl border border-[#B8D4C3]/80 bg-white p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={onToggleMusic}
                          aria-pressed={musicEnabled}
                          className={`inline-flex flex-1 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            musicEnabled
                              ? 'bg-[#E3EFE8] text-[#426B62]'
                              : 'text-[#516B64] hover:bg-[#EAF2E8] hover:text-[#233834]'
                          }`}
                        >
                          <Music className="h-3.5 w-3.5 shrink-0" />
                          <span>{musicEnabled ? VI.header.ambientOnMobile : VI.header.ambient}</span>
                        </button>

                        {musicEnabled && (
                          <button
                            type="button"
                            onClick={onToggleMute}
                            aria-label={musicMuted ? VI.header.unmuteAria : VI.header.muteAria}
                            className="cursor-pointer rounded-lg border border-[#B8D4C3] p-1.5 text-[#426B62] hover:bg-[#EAF2E8]"
                          >
                            {musicMuted || musicVolume === 0 ? (
                              <VolumeX className="h-3.5 w-3.5 text-[#729F91]" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      {musicEnabled && (
                        <div className="mt-2 flex items-center gap-2 px-1">
                          <span className="text-[11px] text-[#516B64]">{VI.header.volumeLabel}</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={musicMuted ? 0 : Math.round(musicVolume * 100)}
                            onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                            aria-label={VI.header.volumeAria}
                            className="h-1.5 flex-1 cursor-pointer accent-[#426B62]"
                          />
                        </div>
                      )}
                    </div>

                    {/* Companion Mode CTA in Mobile Menu */}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onOpenCompanion();
                        setMobileMenuOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#B8D4C3] bg-white px-3 py-2 text-xs font-semibold text-[#426B62] transition-colors hover:bg-[#EAF2E8]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>{VI.companion.buttonLabel}</span>
                      </span>
                      {examMode && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF4E6] px-2 py-0.5 text-[10px] font-semibold text-[#8F6422]">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                          {VI.companion.examActiveBadge}
                        </span>
                      )}
                    </button>

                    {/* Backup Actions */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onExportJson();
                          setMobileMenuOpen(false);
                        }}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-3 py-2 text-xs font-semibold text-[#233834] transition-colors hover:bg-[#EAF2E8]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#426B62]" />
                        <span>{VI.header.export}</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-3 py-2 text-xs font-semibold text-[#233834] transition-colors hover:bg-[#EAF2E8]"
                      >
                        <Upload className="h-3.5 w-3.5 text-[#729F91]" />
                        <span>{VI.header.import}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Navigation, Audio Controls, Backup & Primary CTA */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 md:flex-wrap lg:flex-nowrap lg:justify-end">
            {/* View Switcher */}
            <nav
              aria-label={VI.header.navAriaLabel}
              className="inline-flex min-w-0 shrink rounded-xl border border-[#B8D4C3] bg-[#EAF2E8] p-0.5 sm:p-1"
            >
              <button
                type="button"
                onClick={() => onViewChange('map')}
                className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all sm:gap-1.5 sm:px-2.5 sm:text-xs xl:px-3 xl:text-[13px] ${
                  activeView === 'map'
                    ? 'bg-white text-[#233834] shadow-2xs'
                    : 'text-[#516B64] hover:text-[#233834]'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5 shrink-0 text-[#426B62] xl:h-4 xl:w-4" />
                <span>{VI.header.worldMap}</span>
              </button>
              <button
                type="button"
                onClick={() => onViewChange('timeline')}
                className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-all sm:gap-1.5 sm:px-2.5 sm:text-xs xl:px-3 xl:text-[13px] ${
                  activeView === 'timeline'
                    ? 'bg-white text-[#233834] shadow-2xs'
                    : 'text-[#516B64] hover:text-[#233834]'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#729F91] xl:h-4 xl:w-4" />
                <span>{VI.header.timelineAndCalendar}</span>
              </button>
            </nav>

            {/* Desktop Ambient Music Controls (>=768px) */}
            <div className="hidden shrink-0 items-center gap-1 rounded-xl border border-[#B8D4C3] bg-white/90 px-2 py-1 shadow-2xs md:flex">
              <button
                type="button"
                onClick={onToggleMusic}
                aria-pressed={musicEnabled}
                title={musicEnabled ? VI.header.ambientTooltipOn : VI.header.ambientTooltipOff}
                className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                  musicEnabled
                    ? 'bg-[#E3EFE8] text-[#426B62]'
                    : 'text-[#516B64] hover:bg-[#EAF2E8] hover:text-[#233834]'
                }`}
              >
                <Music className="h-3.5 w-3.5" />
                <span>{musicEnabled ? VI.header.ambientOn : VI.header.ambient}</span>
              </button>

              {musicEnabled && (
                <>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={musicMuted ? VI.header.unmuteAria : VI.header.muteAria}
                    title={musicMuted ? VI.header.unmute : VI.header.mute}
                    className="cursor-pointer rounded-md p-1 text-[#516B64] transition-colors hover:bg-[#EAF2E8] hover:text-[#233834]"
                  >
                    {musicMuted || musicVolume === 0 ? (
                      <VolumeX className="h-3.5 w-3.5 text-[#729F91]" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-[#426B62]" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={musicMuted ? 0 : Math.round(musicVolume * 100)}
                    onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                    aria-label={VI.header.volumeAria}
                    className="h-1.5 w-14 cursor-pointer accent-[#426B62]"
                  />
                </>
              )}
            </div>

            {/* Desktop Export / Import Backup (>=768px) */}
            <div className="hidden shrink-0 items-center gap-1.5 md:flex">
              <button
                type="button"
                onClick={onExportJson}
                title={VI.header.exportTooltip}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#233834] transition-colors hover:border-[#729F91] hover:bg-[#EAF2E8]"
              >
                <Download className="h-3.5 w-3.5 text-[#426B62]" />
                <span>{VI.header.export}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title={VI.header.importTooltip}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#233834] transition-colors hover:border-[#729F91] hover:bg-[#EAF2E8]"
              >
                <Upload className="h-3.5 w-3.5 text-[#729F91]" />
                <span>{VI.header.import}</span>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />

            {/* Companion Modal Trigger (Desktop >=768px) */}
            <button
              type="button"
              onClick={onOpenCompanion}
              title={VI.companion.buttonTooltip}
              className="relative hidden shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#426B62] shadow-2xs transition-colors hover:border-[#729F91] hover:bg-[#EAF2E8] md:inline-flex xl:px-3"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{VI.companion.buttonLabel}</span>
              {examMode && (
                <span
                  aria-label={VI.companion.examActiveBadge}
                  className="h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white"
                />
              )}
            </button>

            {/* Add Milestone CTA */}
            <button
              type="button"
              onClick={onAddMilestone}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#426B62] px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#34564E] sm:px-3 xl:px-3.5 xl:py-2 xl:text-sm"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="hidden sm:inline">{VI.header.addMilestone}</span>
              <span className="sm:hidden">{VI.header.addShort}</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
