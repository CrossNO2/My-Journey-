import { ISLAND_TOPOLOGY, resolveGroundHeight } from '../data/worldTopology';
import type { IslandId } from '../types/journey';

export interface TravelerInputState {
  moveX: number;
  moveZ: number;
  jumpHeld: boolean;
}

export interface TravelerLiveState {
  islandId: IslandId;
  u: number;
  v: number;
  tier: number;
  yaw: number;
  isGliding: boolean;
  nearestMilestoneId: string | null;
  activeInput: TravelerInputState;
}

export type TravelerEvent =
  | { type: 'nearby-milestone'; milestoneId: string | null }
  | { type: 'position-sync-2d'; islandId: IslandId; u: number; v: number; tier: number; yaw: number }
  | { type: 'sync-to-3d'; islandId: IslandId; x: number; y: number; z: number; yaw: number; tier: number };

export type TravelerEventListener = (event: TravelerEvent) => void;

const defaultSpawn = ISLAND_TOPOLOGY.foundation.spawnUV;

/**
 * 60fps mutable state shared between 2D SVG trail exploration and 3D WebGL traveler controller.
 * Mutated directly inside animation frames without triggering React re-renders.
 */
export const travelerLiveState: TravelerLiveState = {
  islandId: 'foundation',
  u: defaultSpawn.u,
  v: defaultSpawn.v,
  tier: defaultSpawn.tier,
  yaw: 0,
  isGliding: false,
  nearestMilestoneId: null,
  activeInput: {
    moveX: 0,
    moveZ: 0,
    jumpHeld: false,
  },
};

const listeners = new Set<TravelerEventListener>();

export function subscribeTravelerEvents(listener: TravelerEventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitEvent(event: TravelerEvent): void {
  listeners.forEach((listener) => {
    listener(event);
  });
}

/**
 * Notifies discrete UI subscribers only when the nearest milestone ID actually changes.
 */
export function emitNearbyMilestone(milestoneId: string | null): void {
  if (travelerLiveState.nearestMilestoneId === milestoneId) {
    return;
  }
  travelerLiveState.nearestMilestoneId = milestoneId;
  emitEvent({ type: 'nearby-milestone', milestoneId });
}

/**
 * Updates travelerLiveState from a 2D IslandExplorer interaction (e.g. selecting/focusing a milestone)
 * and notifies 2D/3D subscribers.
 */
export function setTravelerPositionFrom2D(
  islandId: IslandId,
  u: number,
  v: number,
  tier?: number,
  yaw?: number,
): void {
  const prevU = travelerLiveState.u;
  const prevV = travelerLiveState.v;
  const sameIsland = travelerLiveState.islandId === islandId;

  const nextYaw =
    yaw !== undefined
      ? yaw
      : sameIsland && (Math.abs(u - prevU) > 1e-4 || Math.abs(v - prevV) > 1e-4)
        ? Math.atan2(u - prevU, v - prevV)
        : travelerLiveState.yaw;

  const nextTier = tier ?? ISLAND_TOPOLOGY[islandId].spawnUV.tier;

  travelerLiveState.islandId = islandId;
  travelerLiveState.u = u;
  travelerLiveState.v = v;
  travelerLiveState.tier = nextTier;
  travelerLiveState.yaw = nextYaw;

  emitEvent({
    type: 'position-sync-2d',
    islandId,
    u,
    v,
    tier: nextTier,
    yaw: nextYaw,
  });
}

/**
 * Resolves the current travelerLiveState into world-space 3D coordinates and emits a sync-to-3d event.
 */
export function syncTravelerTo3D(): {
  islandId: IslandId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  tier: number;
} {
  const { islandId, u, v, tier, yaw } = travelerLiveState;
  const topo = ISLAND_TOPOLOGY[islandId];
  const x = topo.center3D.x + u * topo.radius3D;
  const z = topo.center3D.z + v * topo.radius3D;

  const platform = topo.platforms.find((p) => p.tier === tier);
  const preferredY = platform ? topo.center3D.y + platform.centerOffset.y + 0.25 : undefined;
  const { groundY, tier: resolvedTier } = resolveGroundHeight(islandId, x, z, preferredY);

  const payload = {
    islandId,
    x,
    y: groundY,
    z,
    yaw,
    tier: resolvedTier >= 0 ? resolvedTier : tier,
  };

  emitEvent({ type: 'sync-to-3d', ...payload });
  return payload;
}
