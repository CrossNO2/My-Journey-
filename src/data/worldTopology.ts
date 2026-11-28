import type { IslandId } from '../types/journey';

export const WATER_Y = -0.65;

export interface Vec3D {
  x: number;
  y: number;
  z: number;
}

export interface SpawnUV {
  u: number;
  v: number;
  tier: number;
}

export interface FloatingPlatform {
  id: string;
  tier: number;
  /** Offset relative to island center3D */
  centerOffset: Vec3D;
  radius: number;
  shape?: 'circle' | 'ellipse';
  scaleX?: number;
  scaleZ?: number;
  label: string;
}

export interface IslandTopology {
  id: IslandId;
  center3D: Vec3D;
  radius3D: number;
  islandBoundaryRadius: number;
  platforms: FloatingPlatform[];
  spawnUV: SpawnUV;
}

export interface GroundHeightResult {
  groundY: number;
  isWater: boolean;
  tier: number;
}

export const ISLAND_TOPOLOGY: Record<IslandId, IslandTopology> = {
  foundation: {
    id: 'foundation',
    center3D: { x: -17, y: 0, z: 11 },
    radius3D: 9.6,
    islandBoundaryRadius: 8.8,
    platforms: [
      {
        id: 'foundation-main',
        tier: 0,
        centerOffset: { x: 0, y: 1.52, z: 0 },
        radius: 8.4,
        shape: 'ellipse',
        scaleX: 1.1,
        scaleZ: 0.9,
        label: 'PTIT Basecamp Plateau',
      },
    ],
    spawnUV: { u: -0.45, v: 0.28, tier: 0 },
  },
  arena: {
    id: 'arena',
    center3D: { x: 17, y: 0.8, z: 12 },
    radius3D: 9.2,
    islandBoundaryRadius: 8.4,
    platforms: [
      {
        id: 'arena-main',
        tier: 0,
        centerOffset: { x: 0, y: 1.65, z: 0 },
        radius: 7.9,
        shape: 'ellipse',
        scaleX: 1.06,
        scaleZ: 0.88,
        label: 'Grand Arena Plateau',
      },
    ],
    spawnUV: { u: -0.42, v: -0.18, tier: 0 },
  },
  cloud: {
    id: 'cloud',
    center3D: { x: -4, y: 6.2, z: -13 },
    radius3D: 7.5,
    islandBoundaryRadius: 7.2,
    platforms: [
      {
        id: 'cloud-lower',
        tier: 0,
        centerOffset: { x: -2.8, y: -0.175, z: 1.2 },
        radius: 4.7,
        shape: 'circle',
        label: 'Cloud Engineering Tier',
      },
      {
        id: 'cloud-upper',
        tier: 1,
        centerOffset: { x: 3.2, y: 2.925, z: -1.2 },
        radius: 4.3,
        shape: 'circle',
        label: 'DevOps Summit Tier',
      },
    ],
    spawnUV: { u: -0.37, v: 0.16, tier: 0 },
  },
  'ai-frontier': {
    id: 'ai-frontier',
    center3D: { x: 18, y: 1.0, z: -13 },
    radius3D: 9.4,
    islandBoundaryRadius: 8.6,
    platforms: [
      {
        id: 'ai-base',
        tier: 0,
        centerOffset: { x: 0, y: 1.45, z: 0 },
        radius: 7.8,
        shape: 'ellipse',
        scaleX: 1.08,
        scaleZ: 0.88,
        label: 'AI Frontier Base Plateau',
      },
      {
        id: 'ai-summit',
        tier: 1,
        centerOffset: { x: 2.6, y: 7.55, z: -2.2 },
        radius: 2.0,
        shape: 'circle',
        label: 'Graduation Summit Terrace',
      },
    ],
    spawnUV: { u: -0.24, v: 0.22, tier: 0 },
  },
};

function isPointInsidePlatform(
  platform: FloatingPlatform,
  center3D: Vec3D,
  worldX: number,
  worldZ: number,
): boolean {
  const px = center3D.x + platform.centerOffset.x;
  const pz = center3D.z + platform.centerOffset.z;
  const dx = worldX - px;
  const dz = worldZ - pz;

  if (platform.shape === 'ellipse') {
    const rx = platform.radius * (platform.scaleX ?? 1);
    const rz = platform.radius * (platform.scaleZ ?? 1);
    return (dx * dx) / (rx * rx) + (dz * dz) / (rz * rz) <= 1;
  }

  return dx * dx + dz * dz <= platform.radius * platform.radius;
}

/**
 * Returns the base tier-0 terrain elevation in world Y at (x, z) for the given island,
 * or null if (x, z) lies outside the island's base footprint.
 */
export function getBaseIslandTerrainHeight(
  islandId: IslandId,
  x: number,
  z: number,
): number | null {
  const topo = ISLAND_TOPOLOGY[islandId];
  const basePlatforms = topo.platforms.filter((p) => p.tier === 0);

  for (const platform of basePlatforms) {
    if (isPointInsidePlatform(platform, topo.center3D, x, z)) {
      return topo.center3D.y + platform.centerOffset.y;
    }
  }

  // Soft shoreline apron for islands resting in the sea (non-floating base)
  if (islandId !== 'cloud') {
    const dx = x - topo.center3D.x;
    const dz = z - topo.center3D.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= topo.radius3D) {
      const t = Math.max(0, Math.min(1, (dist - topo.islandBoundaryRadius * 0.88) / (topo.radius3D - topo.islandBoundaryRadius * 0.88)));
      const primaryTop = topo.center3D.y + (basePlatforms[0]?.centerOffset.y ?? 1.5);
      return primaryTop * (1 - t) + (WATER_Y + 0.15) * t;
    }
  }

  return null;
}

/**
 * Resolves the authoritative ground Y, water flag, and tier at world (x, z).
 * When currentY is provided, platforms far above currentY (+1.35 step tolerance) are ignored
 * so a traveler walking underneath an upper terrace stays on the lower tier.
 */
export function resolveGroundHeight(
  islandId: IslandId,
  x: number,
  z: number,
  currentY?: number,
): GroundHeightResult {
  const topo = ISLAND_TOPOLOGY[islandId];
  const sortedPlatforms = [...topo.platforms].sort((a, b) => b.tier - a.tier);

  for (const platform of sortedPlatforms) {
    if (isPointInsidePlatform(platform, topo.center3D, x, z)) {
      const platformY = topo.center3D.y + platform.centerOffset.y;
      if (currentY === undefined || platformY <= currentY + 1.35) {
        return {
          groundY: platformY,
          isWater: false,
          tier: platform.tier,
        };
      }
    }
  }

  const baseHeight = getBaseIslandTerrainHeight(islandId, x, z);
  if (baseHeight !== null) {
    return {
      groundY: baseHeight,
      isWater: false,
      tier: 0,
    };
  }

  return {
    groundY: WATER_Y,
    isWater: true,
    tier: -1,
  };
}
