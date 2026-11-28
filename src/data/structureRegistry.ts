import type { IslandId, Milestone } from '../types/journey';
import { resolveMilestoneIsland } from '../utils/progress';
import { ISLAND_TOPOLOGY, resolveGroundHeight } from './worldTopology';

export type StructureArchetype =
  | 'code-pavilion'
  | 'library-arch'
  | 'lecture-hall'
  | 'ptit-gate'
  | 'arena-brazier'
  | 'ancient-tree'
  | 'cloud-spire'
  | 'ai-obelisk'
  | 'graduation-sanctuary';

export interface MilestoneSpatialAnchor {
  milestoneId: string;
  islandId: IslandId;
  zoneId: string;
  archetype: StructureArchetype;
  /** Normalized island X coordinate in [-1, 1] */
  u: number;
  /** Normalized island Z/Y coordinate in [-1, 1] */
  v: number;
  /** Platform tier (0 = main/lower plateau, 1 = upper terrace/summit) */
  tier: number;
  facingYaw: number;
  orderOnTrail: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export const INITIAL_STRUCTURE_ANCHORS: Record<string, MilestoneSpatialAnchor> = {
  // ==================== FOUNDATION ISLAND ====================
  'sem-1-final-exams': {
    milestoneId: 'sem-1-final-exams',
    islandId: 'foundation',
    zoneId: 'foundation-campus-west',
    archetype: 'lecture-hall',
    u: -0.58,
    v: 0.34,
    tier: 0,
    facingYaw: 0.4,
    orderOnTrail: 1,
  },
  'linux-networking-foundation': {
    milestoneId: 'linux-networking-foundation',
    islandId: 'foundation',
    zoneId: 'foundation-systems-core',
    archetype: 'code-pavilion',
    u: -0.28,
    v: 0.14,
    tier: 0,
    facingYaw: 0.25,
    orderOnTrail: 2,
  },
  'linux-fundamentals-2027': {
    milestoneId: 'linux-fundamentals-2027',
    islandId: 'foundation',
    zoneId: 'foundation-systems-core',
    archetype: 'code-pavilion',
    u: -0.44,
    v: -0.26,
    tier: 0,
    facingYaw: 0.5,
    orderOnTrail: 3,
  },
  'git-github-fundamentals-2027': {
    milestoneId: 'git-github-fundamentals-2027',
    islandId: 'foundation',
    zoneId: 'foundation-systems-core',
    archetype: 'code-pavilion',
    u: -0.16,
    v: 0.36,
    tier: 0,
    facingYaw: -0.2,
    orderOnTrail: 4,
  },
  'dsa-oop-coursework': {
    milestoneId: 'dsa-oop-coursework',
    islandId: 'foundation',
    zoneId: 'foundation-library-north',
    archetype: 'library-arch',
    u: -0.04,
    v: -0.14,
    tier: 0,
    facingYaw: 0.1,
    orderOnTrail: 5,
  },
  'year-1-gpa-target': {
    milestoneId: 'year-1-gpa-target',
    islandId: 'foundation',
    zoneId: 'foundation-library-north',
    archetype: 'lecture-hall',
    u: 0.22,
    v: -0.34,
    tier: 0,
    facingYaw: -0.35,
    orderOnTrail: 6,
  },
  'core-systems-exams': {
    milestoneId: 'core-systems-exams',
    islandId: 'foundation',
    zoneId: 'foundation-east-hall',
    archetype: 'library-arch',
    u: 0.38,
    v: -0.06,
    tier: 0,
    facingYaw: -0.45,
    orderOnTrail: 7,
  },
  'se-minor-coursework': {
    milestoneId: 'se-minor-coursework',
    islandId: 'foundation',
    zoneId: 'foundation-east-gate',
    archetype: 'ptit-gate',
    u: 0.56,
    v: 0.18,
    tier: 0,
    facingYaw: -0.6,
    orderOnTrail: 8,
  },
  'dalat-trip-2027': {
    milestoneId: 'dalat-trip-2027',
    islandId: 'foundation',
    zoneId: 'foundation-pine-grove',
    archetype: 'ancient-tree',
    u: 0.18,
    v: 0.48,
    tier: 0,
    facingYaw: 0,
    orderOnTrail: 9,
  },

  // ==================== GRAND ARENA ISLAND ====================
  'viettel-digital-talent-apply': {
    milestoneId: 'viettel-digital-talent-apply',
    islandId: 'arena',
    zoneId: 'arena-viettel-2027',
    archetype: 'arena-brazier',
    u: -0.48,
    v: -0.22,
    tier: 0,
    facingYaw: 0.4,
    orderOnTrail: 1,
  },
  'icpc-olpai-ptit-qual': {
    milestoneId: 'icpc-olpai-ptit-qual',
    islandId: 'arena',
    zoneId: 'arena-icpc-2027',
    archetype: 'arena-brazier',
    u: -0.14,
    v: -0.42,
    tier: 0,
    facingYaw: 0.1,
    orderOnTrail: 2,
  },
  'olpai-ptit-qual': {
    milestoneId: 'olpai-ptit-qual',
    islandId: 'arena',
    zoneId: 'arena-olpai-2027',
    archetype: 'ancient-tree',
    u: 0.18,
    v: -0.42,
    tier: 0,
    facingYaw: -0.2,
    orderOnTrail: 3,
  },
  'icpc-olpai-finals': {
    milestoneId: 'icpc-olpai-finals',
    islandId: 'arena',
    zoneId: 'arena-icpc-2027',
    archetype: 'arena-brazier',
    u: -0.36,
    v: 0.08,
    tier: 0,
    facingYaw: 0.35,
    orderOnTrail: 4,
  },
  'olpai-ptit-final': {
    milestoneId: 'olpai-ptit-final',
    islandId: 'arena',
    zoneId: 'arena-olpai-2027',
    archetype: 'ancient-tree',
    u: 0.38,
    v: -0.1,
    tier: 0,
    facingYaw: -0.35,
    orderOnTrail: 5,
  },
  'viettel-digital-talent-2028': {
    milestoneId: 'viettel-digital-talent-2028',
    islandId: 'arena',
    zoneId: 'arena-viettel-2028',
    archetype: 'arena-brazier',
    u: -0.18,
    v: 0.28,
    tier: 0,
    facingYaw: 0.2,
    orderOnTrail: 6,
  },
  'icpc-ptit-2028': {
    milestoneId: 'icpc-ptit-2028',
    islandId: 'arena',
    zoneId: 'arena-icpc-2028',
    archetype: 'arena-brazier',
    u: 0.16,
    v: 0.24,
    tier: 0,
    facingYaw: -0.15,
    orderOnTrail: 7,
  },
  'olpai-ptit-2028': {
    milestoneId: 'olpai-ptit-2028',
    islandId: 'arena',
    zoneId: 'arena-olpai-2028',
    archetype: 'ancient-tree',
    u: 0.48,
    v: 0.22,
    tier: 0,
    facingYaw: -0.5,
    orderOnTrail: 8,
  },
  'viettel-digital-talent-2029': {
    milestoneId: 'viettel-digital-talent-2029',
    islandId: 'arena',
    zoneId: 'arena-viettel-2029',
    archetype: 'arena-brazier',
    u: -0.36,
    v: 0.48,
    tier: 0,
    facingYaw: 0.3,
    orderOnTrail: 9,
  },
  'icpc-ptit-2029': {
    milestoneId: 'icpc-ptit-2029',
    islandId: 'arena',
    zoneId: 'arena-icpc-2029',
    archetype: 'arena-brazier',
    u: 0.02,
    v: 0.52,
    tier: 0,
    facingYaw: 0,
    orderOnTrail: 10,
  },
  'olpai-ptit-2029': {
    milestoneId: 'olpai-ptit-2029',
    islandId: 'arena',
    zoneId: 'arena-olpai-2029',
    archetype: 'ancient-tree',
    u: 0.36,
    v: 0.48,
    tier: 0,
    facingYaw: -0.3,
    orderOnTrail: 11,
  },

  // ==================== CLOUD KINGDOM ISLAND ====================
  'aws-cloud-foundation': {
    milestoneId: 'aws-cloud-foundation',
    islandId: 'cloud',
    zoneId: 'cloud-eng-lower',
    archetype: 'cloud-spire',
    u: -0.56,
    v: 0.26,
    tier: 0,
    facingYaw: 0.35,
    orderOnTrail: 1,
  },
  'aws-clf-c02-prep': {
    milestoneId: 'aws-clf-c02-prep',
    islandId: 'cloud',
    zoneId: 'cloud-eng-lower',
    archetype: 'library-arch',
    u: -0.42,
    v: 0.42,
    tier: 0,
    facingYaw: 0.2,
    orderOnTrail: 2,
  },
  'iac-terraform-2027': {
    milestoneId: 'iac-terraform-2027',
    islandId: 'cloud',
    zoneId: 'cloud-eng-lower',
    archetype: 'code-pavilion',
    u: -0.24,
    v: 0.34,
    tier: 0,
    facingYaw: 0.1,
    orderOnTrail: 3,
  },
  'aws-saa-c03-exam': {
    milestoneId: 'aws-saa-c03-exam',
    islandId: 'cloud',
    zoneId: 'cloud-eng-lower',
    archetype: 'cloud-spire',
    u: -0.52,
    v: -0.02,
    tier: 0,
    facingYaw: 0.4,
    orderOnTrail: 4,
  },
  'terraform-associate-exam': {
    milestoneId: 'terraform-associate-exam',
    islandId: 'cloud',
    zoneId: 'cloud-eng-lower',
    archetype: 'cloud-spire',
    u: -0.22,
    v: 0.04,
    tier: 0,
    facingYaw: 0.05,
    orderOnTrail: 5,
  },
  'aws-portfolio-project': {
    milestoneId: 'aws-portfolio-project',
    islandId: 'cloud',
    zoneId: 'cloud-eng-lower',
    archetype: 'code-pavilion',
    u: -0.08,
    v: 0.22,
    tier: 0,
    facingYaw: -0.15,
    orderOnTrail: 6,
  },
  'cloud-engineer-internship': {
    milestoneId: 'cloud-engineer-internship',
    islandId: 'cloud',
    zoneId: 'cloud-eng-bridge',
    archetype: 'ptit-gate',
    u: 0.04,
    v: -0.04,
    tier: 0,
    facingYaw: -0.3,
    orderOnTrail: 7,
  },
  'devops-foundations-2027': {
    milestoneId: 'devops-foundations-2027',
    islandId: 'cloud',
    zoneId: 'cloud-devops-upper',
    archetype: 'cloud-spire',
    u: 0.28,
    v: -0.06,
    tier: 1,
    facingYaw: -0.2,
    orderOnTrail: 8,
  },
  'devops-iac-gitops': {
    milestoneId: 'devops-iac-gitops',
    islandId: 'cloud',
    zoneId: 'cloud-devops-upper',
    archetype: 'cloud-spire',
    u: 0.52,
    v: -0.26,
    tier: 1,
    facingYaw: -0.45,
    orderOnTrail: 9,
  },

  // ==================== AI FRONTIER ISLAND ====================
  'mlops-capstone': {
    milestoneId: 'mlops-capstone',
    islandId: 'ai-frontier',
    zoneId: 'ai-frontier-research',
    archetype: 'ai-obelisk',
    u: -0.24,
    v: 0.22,
    tier: 0,
    facingYaw: 0.35,
    orderOnTrail: 1,
  },
  'ptit-graduation-2029': {
    milestoneId: 'ptit-graduation-2029',
    islandId: 'ai-frontier',
    zoneId: 'ai-frontier-summit',
    archetype: 'graduation-sanctuary',
    u: 0.276,
    v: -0.234,
    tier: 1,
    facingYaw: 0,
    orderOnTrail: 2,
  },
};

function inferArchetype(milestone: Milestone, islandId: IslandId): StructureArchetype {
  if (milestone.id === 'ptit-graduation-2029') return 'graduation-sanctuary';
  if (islandId === 'arena') {
    return milestone.competitionTrail === 'olpai' ? 'ancient-tree' : 'arena-brazier';
  }
  if (islandId === 'cloud') {
    if (milestone.category === 'Projects') return 'code-pavilion';
    if (milestone.category === 'Career') return 'ptit-gate';
    if (milestone.category === 'Certifications') return 'cloud-spire';
    return 'cloud-spire';
  }
  if (islandId === 'ai-frontier') {
    return milestone.isMajor ? 'ai-obelisk' : 'code-pavilion';
  }

  switch (milestone.category) {
    case 'Exams':
    case 'GPA':
      return 'lecture-hall';
    case 'University':
      return 'library-arch';
    case 'Certifications':
    case 'Projects':
      return 'code-pavilion';
    case 'Career':
      return 'ptit-gate';
    case 'Competitions':
      return 'arena-brazier';
    case 'Personal':
      return 'ancient-tree';
    default:
      return 'code-pavilion';
  }
}

function inferTier(milestone: Milestone, islandId: IslandId): number {
  if (islandId === 'cloud' && milestone.subRegion === 'devops') {
    return 1;
  }
  if (islandId === 'ai-frontier' && milestone.id === 'ptit-graduation-2029') {
    return 1;
  }
  return 0;
}

/**
 * Deterministically places a user-created or unmapped milestone onto an unoccupied slot
 * on its target island and tier.
 */
export function autoPlaceMilestone(
  milestone: Milestone,
  existingAnchors: ReadonlyArray<MilestoneSpatialAnchor>,
): MilestoneSpatialAnchor {
  const islandId = resolveMilestoneIsland(milestone);
  const tier = inferTier(milestone, islandId);
  const archetype = inferArchetype(milestone, islandId);

  const sameIsland = existingAnchors.filter((a) => a.islandId === islandId);
  const orderOnTrail = sameIsland.length + 1;

  // Deterministic center & radius per island/tier so new milestones land on walkable ground
  let baseU = 0;
  let baseV = 0;
  let spread = 0.42;

  if (islandId === 'cloud') {
    if (tier === 1) {
      baseU = 0.42;
      baseV = -0.16;
      spread = 0.24;
    } else {
      baseU = -0.37;
      baseV = 0.16;
      spread = 0.26;
    }
  } else if (islandId === 'ai-frontier' && tier === 1) {
    baseU = 0.276;
    baseV = -0.234;
    spread = 0.08;
  }

  // Golden-angle spiral search to avoid overlapping existing anchors
  const goldenAngle = 2.399963229728653;
  let chosenU = baseU;
  let chosenV = baseV;

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const r = spread * Math.sqrt((attempt + 1) / 24);
    const theta = attempt * goldenAngle + (milestone.id.length % 7) * 0.4;
    const candU = Number((baseU + Math.cos(theta) * r).toFixed(3));
    const candV = Number((baseV + Math.sin(theta) * r).toFixed(3));

    const tooClose = sameIsland.some(
      (other) => Math.hypot(other.u - candU, other.v - candV) < 0.16,
    );
    if (!tooClose) {
      chosenU = candU;
      chosenV = candV;
      break;
    }
  }

  return {
    milestoneId: milestone.id,
    islandId,
    zoneId: `${islandId}-tier-${tier}`,
    archetype,
    u: chosenU,
    v: chosenV,
    tier,
    facingYaw: Math.atan2(-chosenU, -chosenV),
    orderOnTrail,
  };
}

/**
 * Resolves the spatial anchor for any milestone, returning its curated anchor from
 * INITIAL_STRUCTURE_ANCHORS if present, or deterministically placing it via autoPlaceMilestone.
 */
export function resolveMilestoneAnchor(
  milestone: Milestone,
  allMilestones: ReadonlyArray<Milestone>,
): MilestoneSpatialAnchor {
  const curated = INITIAL_STRUCTURE_ANCHORS[milestone.id];
  if (curated) {
    // Respect user island reassignment if milestone was moved to another island
    const resolvedIsland = resolveMilestoneIsland(milestone);
    if (resolvedIsland === curated.islandId) {
      return curated;
    }
  }

  const knownAnchors: MilestoneSpatialAnchor[] = [];
  for (const item of allMilestones) {
    if (item.id === milestone.id) continue;
    const existing = INITIAL_STRUCTURE_ANCHORS[item.id];
    if (existing && resolveMilestoneIsland(item) === existing.islandId) {
      knownAnchors.push(existing);
    } else {
      knownAnchors.push(autoPlaceMilestone(item, knownAnchors));
    }
  }

  return autoPlaceMilestone(milestone, knownAnchors);
}

/**
 * Converts a MilestoneSpatialAnchor into world-space 3D coordinates using worldTopology.ts.
 */
export function anchorTo3D(anchor: MilestoneSpatialAnchor): Point3D {
  const topo = ISLAND_TOPOLOGY[anchor.islandId];
  const x = topo.center3D.x + anchor.u * topo.radius3D;
  const z = topo.center3D.z + anchor.v * topo.radius3D;

  const targetPlatform = topo.platforms.find((p) => p.tier === anchor.tier);
  const preferredY = targetPlatform
    ? topo.center3D.y + targetPlatform.centerOffset.y + 0.25
    : undefined;

  const { groundY } = resolveGroundHeight(anchor.islandId, x, z, preferredY);
  return { x, y: groundY, z };
}

/**
 * Converts a MilestoneSpatialAnchor into 2D SVG coordinates centered at viewBoxCenter.
 */
export function anchorTo2D(
  anchor: MilestoneSpatialAnchor,
  viewBoxCenter: Point2D,
  radius2D: number,
): Point2D {
  return {
    x: viewBoxCenter.x + anchor.u * radius2D,
    y: viewBoxCenter.y + anchor.v * radius2D,
  };
}
