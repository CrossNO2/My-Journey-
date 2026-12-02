import * as THREE from 'three';
import {
  anchorTo3D,
  type MilestoneSpatialAnchor,
  type StructureArchetype,
} from '../data/structureRegistry';
import type { Milestone, MilestoneStatus } from '../types/journey';
import { DIORAMA_PALETTE } from './palette';
import { applyFresnelRimLight, type RimLightUniforms } from './shaders';
import type { DioramaTextureSet } from './textures';

export interface BuiltStructure {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  worldPos: THREE.Vector3;
  frontPos: THREE.Vector3;
  labelPos: THREE.Vector3;
  collisionRadius: number;
  interactRadius: number;
  status: MilestoneStatus;
  setProximityGlow: (intensity: number) => void;
  triggerCallReply: (strength?: number) => void;
  update?: (elapsed: number) => void;
}

interface GlowTarget {
  material: THREE.MeshStandardMaterial;
  baseIntensity: number;
  proximityBoost: number;
  pulseAmplitude?: number;
  pulseSpeed?: number;
}

interface ArchetypeMetrics {
  collisionRadius: number;
  interactRadius: number;
  labelHeight: number;
  hitHeight: number;
  hitRadius: number;
}

const ARCHETYPE_METRICS: Record<StructureArchetype, ArchetypeMetrics> = {
  'code-pavilion': {
    collisionRadius: 1.05,
    interactRadius: 2.3,
    labelHeight: 2.35,
    hitHeight: 1.0,
    hitRadius: 1.15,
  },
  'library-arch': {
    collisionRadius: 1.1,
    interactRadius: 2.35,
    labelHeight: 2.4,
    hitHeight: 1.05,
    hitRadius: 1.2,
  },
  'lecture-hall': {
    collisionRadius: 1.2,
    interactRadius: 2.45,
    labelHeight: 2.35,
    hitHeight: 1.0,
    hitRadius: 1.25,
  },
  'ptit-gate': {
    collisionRadius: 1.05,
    interactRadius: 2.35,
    labelHeight: 2.55,
    hitHeight: 1.15,
    hitRadius: 1.2,
  },
  'arena-brazier': {
    collisionRadius: 0.78,
    interactRadius: 2.1,
    labelHeight: 1.85,
    hitHeight: 0.75,
    hitRadius: 0.95,
  },
  'ancient-tree': {
    collisionRadius: 0.92,
    interactRadius: 2.25,
    labelHeight: 2.9,
    hitHeight: 1.3,
    hitRadius: 1.15,
  },
  'cloud-spire': {
    collisionRadius: 0.9,
    interactRadius: 2.25,
    labelHeight: 2.85,
    hitHeight: 1.3,
    hitRadius: 1.1,
  },
  'ai-obelisk': {
    collisionRadius: 0.88,
    interactRadius: 2.25,
    labelHeight: 2.95,
    hitHeight: 1.35,
    hitRadius: 1.1,
  },
  'graduation-sanctuary': {
    collisionRadius: 1.45,
    interactRadius: 2.9,
    labelHeight: 3.7,
    hitHeight: 1.6,
    hitRadius: 1.55,
  },
};

function getStatusAccent(status: MilestoneStatus): {
  color: string;
  emissive: string;
  baseIntensity: number;
  pulseAmplitude: number;
} {
  if (status === 'Completed') {
    return {
      color: DIORAMA_PALETTE.beaconGold,
      emissive: DIORAMA_PALETTE.beaconGold,
      baseIntensity: 0.78,
      pulseAmplitude: 0.06,
    };
  }
  if (status === 'In Progress') {
    return {
      color: '#6EE7B7',
      emissive: '#38BDF8',
      baseIntensity: 0.65,
      pulseAmplitude: 0.42,
    };
  }
  return {
    color: DIORAMA_PALETTE.cliffHighlight,
    emissive: DIORAMA_PALETTE.cliffMid,
    baseIntensity: 0.08,
    pulseAmplitude: 0,
  };
}

function createStoneMat(
  textures: DioramaTextureSet,
  color: string = DIORAMA_PALETTE.cliffHighlight,
  roughness = 0.86,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: textures.stone.map,
    bumpMap: textures.stone.bumpMap,
    bumpScale: 0.1,
    roughness,
  });
}

function createRuinMat(
  textures: DioramaTextureSet,
  color: string = DIORAMA_PALETTE.ruinTrim,
  roughness = 0.84,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: textures.ruinStone.map,
    bumpMap: textures.ruinStone.bumpMap,
    bumpScale: 0.12,
    roughness,
  });
}

function createBarkMat(
  textures: DioramaTextureSet,
  color: string = DIORAMA_PALETTE.barkWarm,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: textures.bark.map,
    bumpMap: textures.bark.bumpMap,
    bumpScale: 0.12,
    roughness: 0.9,
  });
}

function createMossMat(
  textures: DioramaTextureSet,
  color: string = DIORAMA_PALETTE.canopyLight,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: textures.moss.map,
    bumpMap: textures.moss.bumpMap,
    bumpScale: 0.12,
    roughness: 0.88,
  });
}

function enableShadows(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

/**
 * Builds a tactile low-poly 3D miniature structure for a milestone based on its
 * resolved spatial anchor archetype, status, and procedural PBR textures.
 */
export function buildStructureForMilestone(
  milestone: Milestone,
  anchor: MilestoneSpatialAnchor,
  textures: DioramaTextureSet,
  rimUniforms?: RimLightUniforms,
): BuiltStructure {
  const pos3D = anchorTo3D(anchor);
  const worldPos = new THREE.Vector3(pos3D.x, pos3D.y, pos3D.z);
  const metrics = ARCHETYPE_METRICS[anchor.archetype];
  const statusAccent = getStatusAccent(milestone.status);

  const group = new THREE.Group();
  group.position.copy(worldPos);
  group.rotation.y = anchor.facingYaw;

  const glowTargets: GlowTarget[] = [];
  const animatedSpinners: Array<{ obj: THREE.Object3D; speedX?: number; speedY?: number; speedZ?: number }> = [];
  const animatedBobbers: Array<{ obj: THREE.Object3D; baseY: number; amp: number; speed: number }> = [];

  const accentMat = new THREE.MeshStandardMaterial({
    color: statusAccent.color,
    emissive: statusAccent.emissive,
    emissiveIntensity: statusAccent.baseIntensity,
    roughness: 0.28,
    metalness: 0.15,
    flatShading: true,
  });
  glowTargets.push({
    material: accentMat,
    baseIntensity: statusAccent.baseIntensity,
    proximityBoost: 0.95,
    pulseAmplitude: statusAccent.pulseAmplitude,
    pulseSpeed: 2.6,
  });

  // Subtle status ring at base for all structures
  const ringMat = new THREE.MeshStandardMaterial({
    color: statusAccent.color,
    emissive: statusAccent.emissive,
    emissiveIntensity: statusAccent.baseIntensity * 0.8,
    roughness: 0.35,
    transparent: true,
    opacity: milestone.status === 'Upcoming' ? 0.35 : 0.78,
  });
  glowTargets.push({
    material: ringMat,
    baseIntensity: statusAccent.baseIntensity * 0.8,
    proximityBoost: 0.85,
    pulseAmplitude: statusAccent.pulseAmplitude * 0.8,
    pulseSpeed: 2.6,
  });
  const baseRing = new THREE.Mesh(
    new THREE.TorusGeometry(metrics.collisionRadius * 0.92, 0.038, 6, 24),
    ringMat,
  );
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = 0.04;
  group.add(baseRing);

  const stoneMat = createStoneMat(textures);
  const ruinMat = createRuinMat(textures);
  const barkMat = createBarkMat(textures);
  const roofMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.foundationRoof,
    roughness: 0.78,
    flatShading: true,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.foundationWall,
    roughness: 0.84,
    flatShading: true,
  });
  if (rimUniforms) {
    applyFresnelRimLight(stoneMat, rimUniforms, 0.36);
    applyFresnelRimLight(ruinMat, rimUniforms, 0.38);
    applyFresnelRimLight(barkMat, rimUniforms, 0.32);
    applyFresnelRimLight(roofMat, rimUniforms, 0.42);
    applyFresnelRimLight(wallMat, rimUniforms, 0.42);
  }
  const goldMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.beaconGold,
    emissive: DIORAMA_PALETTE.beaconGold,
    emissiveIntensity: milestone.status === 'Upcoming' ? 0.15 : 0.45,
    roughness: 0.32,
    metalness: 0.35,
    flatShading: true,
  });
  glowTargets.push({
    material: goldMat,
    baseIntensity: milestone.status === 'Upcoming' ? 0.15 : 0.45,
    proximityBoost: 0.6,
  });

  switch (anchor.archetype) {
    case 'code-pavilion': {
      // Hexagonal coding pavilion with warm timber columns, glowing crystal core & pitched roof
      const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.05, 0.2, 6), ruinMat);
      dais.position.y = 0.1;
      group.add(dais);

      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.95, 6), barkMat);
        col.position.set(Math.cos(angle) * 0.72, 0.65, Math.sin(angle) * 0.72);
        group.add(col);
      }

      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.08, 0.78, 6), roofMat);
      roof.position.y = 1.48;
      group.add(roof);

      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), accentMat);
      core.position.y = 0.72;
      group.add(core);
      animatedSpinners.push({ obj: core, speedY: 0.9 });
      animatedBobbers.push({ obj: core, baseY: 0.72, amp: 0.07, speed: 2.2 });
      break;
    }

    case 'library-arch': {
      // Classical university library portico with stone columns, sandstone pediment & lantern
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.22, 1.25), stoneMat);
      base.position.y = 0.11;
      group.add(base);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.0, 0.22), wallMat);
      backWall.position.set(0, 0.72, -0.35);
      group.add(backWall);

      const colPositions: Array<[number, number]> = [
        [-0.72, 0.36],
        [-0.28, 0.36],
        [0.28, 0.36],
        [0.72, 0.36],
      ];
      colPositions.forEach(([cx, cz]) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 1.02, 8), ruinMat);
        col.position.set(cx, 0.72, cz);
        group.add(col);
      });

      const entablature = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 1.15), ruinMat);
      entablature.position.y = 1.3;
      group.add(entablature);

      const pediment = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.56, 4), roofMat);
      pediment.rotation.y = Math.PI / 4;
      pediment.scale.set(1.2, 1, 0.85);
      pediment.position.y = 1.66;
      group.add(pediment);

      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), accentMat);
      lantern.position.set(0, 0.92, 0.08);
      group.add(lantern);
      animatedBobbers.push({ obj: lantern, baseY: 0.92, amp: 0.05, speed: 2.0 });
      break;
    }

    case 'lecture-hall': {
      // Stepped academic hall with warm roof & lit window slits
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.22, 1.45), stoneMat);
      plinth.position.y = 0.11;
      group.add(plinth);

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.92, 1.18), wallMat);
      body.position.y = 0.68;
      group.add(body);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.38, 0.72, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.15, 1, 0.85);
      roof.position.y = 1.5;
      group.add(roof);

      // Lit window slits on front & sides
      [-0.45, 0, 0.45].forEach((wx) => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.06), accentMat);
        win.position.set(wx, 0.72, 0.6);
        group.add(win);
      });
      break;
    }

    case 'ptit-gate': {
      // Iconic PTIT campus stone archway with golden keystone crest
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 0.9), stoneMat);
      step.position.y = 0.09;
      group.add(step);

      [-0.68, 0.68].forEach((px) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.38, 0.38), ruinMat);
        pillar.position.set(px, 0.86, 0);
        group.add(pillar);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.46), stoneMat);
        cap.position.set(px, 1.58, 0);
        group.add(cap);
      });

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.26, 0.44), ruinMat);
      lintel.position.y = 1.72;
      group.add(lintel);

      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
      crest.position.y = 2.02;
      group.add(crest);
      animatedSpinners.push({ obj: crest, speedY: 0.75 });

      const portalGlow = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.16), accentMat);
      portalGlow.position.y = 1.56;
      group.add(portalGlow);
      break;
    }

    case 'arena-brazier': {
      // Ancient moss-stone fire brazier with glowing spirit flame
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.72, 0.32, 7), stoneMat);
      base.position.y = 0.16;
      group.add(base);

      const mossCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.6, 0.12, 7),
        createMossMat(textures, DIORAMA_PALETTE.grassMid),
      );
      mossCollar.position.y = 0.34;
      group.add(mossCollar);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.34, 0.36, 7), ruinMat);
      bowl.position.y = 0.56;
      group.add(bowl);

      const flameColor =
        milestone.status === 'Completed'
          ? DIORAMA_PALETTE.beaconGold
          : milestone.status === 'In Progress'
            ? '#5EEAD4'
            : DIORAMA_PALETTE.barkWarm;
      const flameMat = new THREE.MeshStandardMaterial({
        color: flameColor,
        emissive: flameColor,
        emissiveIntensity:
          milestone.status === 'Completed'
            ? 0.95
            : milestone.status === 'In Progress'
              ? 0.8
              : 0.12,
        roughness: 0.25,
        flatShading: true,
      });
      glowTargets.push({
        material: flameMat,
        baseIntensity:
          milestone.status === 'Completed'
            ? 0.95
            : milestone.status === 'In Progress'
              ? 0.8
              : 0.12,
        proximityBoost: 1.1,
        pulseAmplitude: milestone.status === 'In Progress' ? 0.48 : 0.08,
        pulseSpeed: 3.4,
      });

      const flameScale = milestone.status === 'Upcoming' ? 0.55 : 1.0;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24 * flameScale, 0.64 * flameScale, 5), flameMat);
      flame.position.y = 0.95;
      group.add(flame);
      animatedSpinners.push({ obj: flame, speedY: 1.1 });
      animatedBobbers.push({ obj: flame, baseY: 0.95, amp: 0.05, speed: 3.1 });
      break;
    }

    case 'ancient-tree': {
      // Layered low-poly ancient tree with warm bark trunk & tiered olive-emerald canopy
      const rootMound = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.88, 0.24, 7),
        createMossMat(textures, DIORAMA_PALETTE.grassMid),
      );
      rootMound.position.y = 0.12;
      group.add(rootMound);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.15, 7), barkMat);
      trunk.position.y = 0.68;
      group.add(trunk);

      const canopyColors = [
        DIORAMA_PALETTE.canopyShadow,
        DIORAMA_PALETTE.canopyLight,
        DIORAMA_PALETTE.grassSunlit,
      ];
      for (let i = 0; i < 3; i += 1) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.95 - i * 0.22, 0.95 - i * 0.12, 7),
          createMossMat(textures, canopyColors[i]),
        );
        cone.position.y = 1.28 + i * 0.52;
        group.add(cone);
      }

      const spiritOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), accentMat);
      spiritOrb.position.set(0.42, 0.55, 0.42);
      group.add(spiritOrb);
      animatedBobbers.push({ obj: spiritOrb, baseY: 0.55, amp: 0.08, speed: 2.3 });
      break;
    }

    case 'cloud-spire': {
      // Floating-island server/observatory spire with glowing status ring
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.22, 8), stoneMat);
      pad.position.y = 0.11;
      group.add(pad);

      const spireMat = new THREE.MeshStandardMaterial({
        color: DIORAMA_PALETTE.aiTowerBody,
        roughness: 0.48,
        metalness: 0.18,
        flatShading: true,
      });
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.48, 1.65, 8), spireMat);
      spire.position.y = 1.04;
      group.add(spire);

      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 8, 20), accentMat);
      haloRing.rotation.x = Math.PI / 2.3;
      haloRing.position.y = 1.45;
      group.add(haloRing);
      animatedSpinners.push({ obj: haloRing, speedZ: 0.95 });

      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), accentMat);
      tip.position.y = 2.08;
      group.add(tip);
      animatedSpinners.push({ obj: tip, speedY: 1.0 });
      break;
    }

    case 'ai-obelisk': {
      // Sculpted crystal AI/MLOps obelisk with orbital data ring
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.85, 0.28, 6), ruinMat);
      base.position.y = 0.14;
      group.add(base);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: DIORAMA_PALETTE.aiSnowCap,
        emissive: statusAccent.emissive,
        emissiveIntensity: statusAccent.baseIntensity * 0.45,
        roughness: 0.25,
        metalness: 0.25,
        flatShading: true,
      });
      glowTargets.push({
        material: crystalMat,
        baseIntensity: statusAccent.baseIntensity * 0.45,
        proximityBoost: 0.75,
        pulseAmplitude: statusAccent.pulseAmplitude * 0.5,
        pulseSpeed: 2.2,
      });

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.36, 1.75, 6), crystalMat);
      shaft.position.y = 1.14;
      group.add(shaft);

      const orbitalRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 24), accentMat);
      orbitalRing.rotation.set(Math.PI / 3, 0.3, 0);
      orbitalRing.position.y = 1.32;
      group.add(orbitalRing);
      animatedSpinners.push({ obj: orbitalRing, speedY: 1.25 });

      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), goldMat);
      crown.position.y = 2.22;
      group.add(crown);
      animatedSpinners.push({ obj: crown, speedY: -1.1 });
      break;
    }

    case 'graduation-sanctuary': {
      // Monumental PTIT Graduation sanctuary pavilion with golden-ivory beacon spire
      const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.52, 0.22, 8), ruinMat);
      dais1.position.y = 0.11;
      const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.22, 8), stoneMat);
      dais2.position.y = 0.33;
      group.add(dais1, dais2);

      for (let i = 0; i < 4; i += 1) {
        const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.32, 8), wallMat);
        col.position.set(Math.cos(angle) * 0.82, 1.08, Math.sin(angle) * 0.82);
        group.add(col);
      }

      const canopyRing = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.15, 0.18, 8), ruinMat);
      canopyRing.position.y = 1.8;
      group.add(canopyRing);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.15, 8), goldMat);
      spire.position.y = 2.45;
      group.add(spire);

      const beaconCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), accentMat);
      beaconCrystal.position.y = 3.22;
      group.add(beaconCrystal);
      animatedSpinners.push({ obj: beaconCrystal, speedY: 1.0 });
      animatedBobbers.push({ obj: beaconCrystal, baseY: 3.22, amp: 0.08, speed: 2.0 });
      break;
    }
  }

  enableShadows(group);

  // Invisible raycast hit sphere
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(metrics.hitRadius, 12, 10),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  hitMesh.position.y = metrics.hitHeight;
  hitMesh.userData = {
    milestoneId: milestone.id,
    islandId: anchor.islandId,
    archetype: anchor.archetype,
  };
  group.add(hitMesh);

  const frontDist = metrics.collisionRadius + 0.9;
  const frontPos = new THREE.Vector3(
    worldPos.x + Math.sin(anchor.facingYaw) * frontDist,
    worldPos.y,
    worldPos.z + Math.cos(anchor.facingYaw) * frontDist,
  );
  const labelPos = new THREE.Vector3(
    worldPos.x,
    worldPos.y + metrics.labelHeight,
    worldPos.z,
  );

  let proximityGlow = 0;
  let callReplyPending = false;
  let callReplyStart = -1;
  let callReplyPeak = 1.0;
  let currentCallGlow = 0;
  const CALL_REPLY_DURATION = 1.35;

  const applyRingAndTargets = (effectiveGlow: number, elapsed?: number) => {
    ringMat.opacity = THREE.MathUtils.clamp(
      (milestone.status === 'Upcoming' ? 0.35 : 0.78) + effectiveGlow * 0.22,
      0,
      1,
    );
    const ringScale = 1 + effectiveGlow * 0.16;
    baseRing.scale.set(ringScale, ringScale, 1);

    glowTargets.forEach((target) => {
      const pulse =
        elapsed !== undefined && target.pulseAmplitude && target.pulseAmplitude > 0
          ? Math.sin(elapsed * (target.pulseSpeed ?? 2.6)) * target.pulseAmplitude
          : 0;
      target.material.emissiveIntensity = Math.max(
        0,
        target.baseIntensity + pulse + effectiveGlow * target.proximityBoost,
      );
    });
  };

  const setProximityGlow = (intensity: number) => {
    proximityGlow = THREE.MathUtils.clamp(intensity, 0, 1);
    applyRingAndTargets(Math.max(proximityGlow, currentCallGlow));
  };

  const triggerCallReply = (strength = 1.0) => {
    callReplyPending = true;
    callReplyPeak = THREE.MathUtils.clamp(strength, 0.2, 1.4);
  };

  const update = (elapsed: number) => {
    if (callReplyPending) {
      callReplyStart = elapsed;
      callReplyPending = false;
    }

    if (callReplyStart >= 0) {
      const age = elapsed - callReplyStart;
      if (age < CALL_REPLY_DURATION) {
        currentCallGlow = Math.sin((age / CALL_REPLY_DURATION) * Math.PI) * callReplyPeak;
      } else {
        currentCallGlow = 0;
        callReplyStart = -1;
      }
    } else {
      currentCallGlow = 0;
    }

    animatedSpinners.forEach((item) => {
      if (item.speedX) item.obj.rotation.x = elapsed * item.speedX;
      if (item.speedY) item.obj.rotation.y = elapsed * item.speedY;
      if (item.speedZ) item.obj.rotation.z = elapsed * item.speedZ;
    });
    animatedBobbers.forEach((item) => {
      item.obj.position.y = item.baseY + Math.sin(elapsed * item.speed) * item.amp;
    });

    applyRingAndTargets(Math.max(proximityGlow, currentCallGlow), elapsed);
  };

  return {
    group,
    hitMesh,
    worldPos,
    frontPos,
    labelPos,
    collisionRadius: metrics.collisionRadius,
    interactRadius: metrics.interactRadius,
    status: milestone.status,
    setProximityGlow,
    triggerCallReply,
    update,
  };
}
