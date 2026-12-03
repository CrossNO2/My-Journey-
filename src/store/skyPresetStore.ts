import { useEffect, useState, useSyncExternalStore } from 'react';

export type SkyTimePreset = 'sunset' | 'dawn' | 'twilight-night' | 'auto';
export type ResolvedSkyPreset = 'sunset' | 'dawn' | 'twilight-night';

export function resolveSkyPreset(preset: SkyTimePreset): ResolvedSkyPreset {
  if (preset !== 'auto') return preset;
  const hour = new Date().getHours();
  if (hour >= 5 && hour <= 10) return 'dawn';
  if (hour >= 11 && hour <= 17) return 'sunset';
  return 'twilight-night';
}

let currentSkyPreset: SkyTimePreset = 'sunset';
const listeners = new Set<() => void>();

export function getSkyPreset(): SkyTimePreset {
  return currentSkyPreset;
}

export function setSkyPreset(next: SkyTimePreset): void {
  if (currentSkyPreset === next) return;
  currentSkyPreset = next;
  listeners.forEach((listener) => {
    listener();
  });
}

export function subscribeSkyPreset(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Shared reactive sky preset hook backed by useSyncExternalStore (zero per-frame renders).
 */
export function useSkyPreset(): [SkyTimePreset, (next: SkyTimePreset) => void] {
  const preset = useSyncExternalStore(subscribeSkyPreset, getSkyPreset, getSkyPreset);
  return [preset, setSkyPreset];
}

/**
 * Resolves the active sky preset ('sunset' | 'dawn' | 'twilight-night'),
 * checking the clock once per minute only when 'auto' is selected.
 */
export function useResolvedSkyPreset(): ResolvedSkyPreset {
  const [preset] = useSkyPreset();
  const [autoResolved, setAutoResolved] = useState<ResolvedSkyPreset>(() =>
    resolveSkyPreset(preset),
  );

  useEffect(() => {
    if (preset !== 'auto') return;
    const sync = () => setAutoResolved(resolveSkyPreset('auto'));
    sync();
    const timer = window.setInterval(sync, 60_000);
    return () => window.clearInterval(timer);
  }, [preset]);

  return preset === 'auto' ? autoResolved : preset;
}
