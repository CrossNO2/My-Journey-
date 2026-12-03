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
    roughness: 0.72,
    flatShading: false,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.foundationWall,
    roughness: 0.8,
    flatShading: false,
  });
  const warmWindowMat = new THREE.MeshStandardMaterial({
    color: '#FFF4D2',
    emissive: '#FFD98E',
    emissiveIntensity: milestone.status === 'Upcoming' ? 0.35 : 0.75,
    roughness: 0.3,
    flatShading: false,
  });
  glowTargets.push({
    material: warmWindowMat,
    baseIntensity: milestone.status === 'Upcoming' ? 0.35 : 0.75,
    proximityBoost: 0.65,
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
    roughness: 0.28,
    metalness: 0.38,
    flatShading: false,
  });
  glowTargets.push({
    material: goldMat,
    baseIntensity: milestone.status === 'Upcoming' ? 0.15 : 0.45,
    proximityBoost: 0.6,
  });

  // Helper to add a hanging warm lantern at (x, y, z)
  const addHangingLantern = (lx: number, ly: number, lz: number) => {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), barkMat);
    cord.position.set(lx, ly + 0.08, lz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.06, 10), roofMat);
    cap.position.set(lx, ly + 0.01, lz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), warmWindowMat);
    bulb.position.set(lx, ly - 0.05, lz);
    group.add(cord, cap, bulb);
  };

  switch (anchor.archetype) {
    case 'code-pavilion': {
      // Detailed hexagonal coding pavilion: 2-tier stepped plinth, front steps, carved pillars, overhanging eaves & multi-tier roof
      const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.08, 0.14, 12), stoneMat);
      dais1.position.y = 0.07;
      const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.94, 0.12, 12), ruinMat);
      dais2.position.y = 0.2;
      group.add(dais1, dais2);

      // Front doorway stone steps
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.22), stoneMat);
      step1.position.set(0, 0.04, 1.02);
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.16), ruinMat);
      step2.position.set(0, 0.12, 0.92);
      group.add(step1, step2);

      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(angle) * 0.72;
        const pz = Math.sin(angle) * 0.72;
        const colBase = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.1, 10), stoneMat);
        colBase.position.set(px, 0.31, pz);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.072, 0.86, 12), barkMat);
        col.position.set(px, 0.79, pz);
        const colCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.065, 0.09, 10), ruinMat);
        colCap.position.set(px, 1.24, pz);
        group.add(colBase, col, colCap);
      }

      // Overhanging eaves & timber rafters
      const eave = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.18, 0.08, 12), barkMat);
      eave.position.y = 1.3;
      group.add(eave);

      const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(1.16, 0.48, 12), roofMat);
      lowerRoof.position.y = 1.56;
      const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.42, 12), roofMat);
      upperRoof.position.y = 1.88;
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), goldMat);
      finial.position.y = 2.12;
      group.add(lowerRoof, upperRoof, finial);

      addHangingLantern(0, 1.16, 0.82);

      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), accentMat);
      core.position.y = 0.76;
      group.add(core);
      animatedSpinners.push({ obj: core, speedY: 0.9 });
      animatedBobbers.push({ obj: core, baseY: 0.76, amp: 0.07, speed: 2.2 });
      break;
    }

    case 'library-arch': {
      // Classical university library portico: stepped plinth, arched glowing windows, carved columns, overhanging pediment & hanging lantern
      const base1 = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.14, 1.38), stoneMat);
      base1.position.y = 0.07;
      const base2 = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 1.22), ruinMat);
      base2.position.y = 0.2;
      const frontStep = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 0.24), stoneMat);
      frontStep.position.set(0, 0.045, 0.72);
      group.add(base1, base2, frontStep);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.02, 0.42), wallMat);
      backWall.position.set(0, 0.77, -0.26);
      group.add(backWall);

      // Warm glowing arched windows on back wall
      [-0.44, 0, 0.44].forEach((wx) => {
        const winRect = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.05), warmWindowMat);
        winRect.position.set(wx, 0.72, -0.04);
        const winArch = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.1, 0.05, 12, 1, false, 0, Math.PI),
          warmWindowMat,
        );
        winArch.rotation.z = Math.PI / 2;
        winArch.rotation.y = Math.PI / 2;
        winArch.position.set(wx, 0.89, -0.04);
        group.add(winRect, winArch);
      });

      const colPositions: Array<[number, number]> = [
        [-0.72, 0.38],
        [-0.28, 0.38],
        [0.28, 0.38],
        [0.72, 0.38],
      ];
      colPositions.forEach(([cx, cz]) => {
        const colBase = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.09, 12), stoneMat);
        colBase.position.set(cx, 0.305, cz);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.9, 14), ruinMat);
        col.position.set(cx, 0.78, cz);
        const colCap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.09, 0.19), stoneMat);
        colCap.position.set(cx, 1.25, cz);
        group.add(colBase, col, colCap);
      });

      const entablature = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 1.18), ruinMat);
      entablature.position.y = 1.36;
      const eaveTrim = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.07, 1.28), barkMat);
      eaveTrim.position.y = 1.46;
      group.add(entablature, eaveTrim);

      const pediment = new THREE.Mesh(new THREE.ConeGeometry(1.16, 0.56, 4), roofMat);
      pediment.rotation.y = Math.PI / 4;
      pediment.scale.set(1.24, 1, 0.88);
      pediment.position.y = 1.76;
      group.add(pediment);

      addHangingLantern(0, 1.22, 0.38);

      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), accentMat);
      lantern.position.set(0, 0.82, 0.12);
      group.add(lantern);
      animatedBobbers.push({ obj: lantern, baseY: 0.82, amp: 0.05, speed: 2.0 });
      break;
    }

    case 'lecture-hall': {
      // Stepped academic hall with timber eaves, rafters, glowing paned windows & multi-tier hipped roof
      const plinth1 = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.13, 1.54), stoneMat);
      plinth1.position.y = 0.065;
      const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 1.36), ruinMat);
      plinth2.position.y = 0.19;
      const doorStep = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.09, 0.24), stoneMat);
      doorStep.position.set(0, 0.045, 0.78);
      group.add(plinth1, plinth2, doorStep);

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.92, 1.16), wallMat);
      body.position.y = 0.71;
      group.add(body);

      // Doorway & timber frame
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, 0.07), barkMat);
      doorFrame.position.set(0, 0.51, 0.58);
      const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.44, 0.08), roofMat);
      doorPanel.position.set(0, 0.48, 0.59);
      group.add(doorFrame, doorPanel);

      // Glowing paned windows on front & sides
      [-0.56, 0.56].forEach((wx) => {
        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.06), barkMat);
        winFrame.position.set(wx, 0.74, 0.58);
        const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.07), warmWindowMat);
        winGlass.position.set(wx, 0.74, 0.59);
        group.add(winFrame, winGlass);
      });
      [-0.88, 0.88].forEach((sx) => {
        const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.38), warmWindowMat);
        sideWin.position.set(sx, 0.74, 0);
        group.add(sideWin);
      });

      // Overhanging roof eaves + rafters
      const eaves = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 1.44), barkMat);
      eaves.position.y = 1.2;
      group.add(eaves);
      [-0.78, -0.26, 0.26, 0.78].forEach((rx) => {
        const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 1.52), barkMat);
        rafter.position.set(rx, 1.14, 0);
        group.add(rafter);
      });

      const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(1.44, 0.56, 4), roofMat);
      lowerRoof.rotation.y = Math.PI / 4;
      lowerRoof.scale.set(1.18, 1, 0.86);
      lowerRoof.position.y = 1.51;
      const upperCupola = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.2, 8), wallMat);
      upperCupola.position.y = 1.82;
      const cupolaRoof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.28, 8), roofMat);
      cupolaRoof.position.y = 2.04;
      group.add(lowerRoof, upperCupola, cupolaRoof);

      addHangingLantern(-0.24, 1.06, 0.66);
      addHangingLantern(0.24, 1.06, 0.66);
      break;
    }

    case 'ptit-gate': {
      // Iconic PTIT campus stone archway with stepped plinth, carved pillars, curved eaves & hanging lanterns
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.12, 1.04), stoneMat);
      step1.position.y = 0.06;
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.1, 0.86), ruinMat);
      step2.position.y = 0.17;
      group.add(step1, step2);

      [-0.68, 0.68].forEach((px) => {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.46), stoneMat);
        plinth.position.set(px, 0.3, 0);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 1.24, 12), ruinMat);
        pillar.position.set(px, 1.0, 0);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.48), stoneMat);
        cap.position.set(px, 1.66, 0);
        group.add(plinth, pillar, cap);
      });

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.2, 0.48), ruinMat);
      lintel.position.y = 1.8;
      const gateRoof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 0.38, 4), roofMat);
      gateRoof.rotation.y = Math.PI / 4;
      gateRoof.scale.set(1.36, 1, 0.56);
      gateRoof.position.y = 2.08;
      group.add(lintel, gateRoof);

      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), goldMat);
      crest.position.y = 2.34;
      group.add(crest);
      animatedSpinners.push({ obj: crest, speedY: 0.75 });

      const portalGlow = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.18), accentMat);
      portalGlow.position.y = 1.65;
      group.add(portalGlow);

      addHangingLantern(-0.46, 1.56, 0.24);
      addHangingLantern(0.46, 1.56, 0.24);
      break;
    }

    case 'arena-brazier': {
      // Ancient moss-stone fire brazier with stepped octagonal plinth, carved ribs & glowing spirit flame
      const step = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.14, 12), stoneMat);
      step.position.y = 0.07;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.64, 0.22, 12), ruinMat);
      base.position.y = 0.25;
      group.add(step, base);

      const mossCollar = new THREE.Mesh(
        new THREE.TorusGeometry(0.52, 0.075, 10, 20),
        createMossMat(textures, DIORAMA_PALETTE.grassMid),
      );
      mossCollar.rotation.x = Math.PI / 2;
      mossCollar.position.y = 0.38;
      group.add(mossCollar);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.34, 0.34, 14), ruinMat);
      bowl.position.y = 0.56;
      const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.055, 10, 22), stoneMat);
      bowlRim.rotation.x = Math.PI / 2;
      bowlRim.position.y = 0.73;
      group.add(bowl, bowlRim);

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
        flatShading: false,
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
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24 * flameScale, 0.64 * flameScale, 12), flameMat);
      flame.position.y = 0.98;
      group.add(flame);
      animatedSpinners.push({ obj: flame, speedY: 1.1 });
      animatedBobbers.push({ obj: flame, baseY: 0.98, amp: 0.05, speed: 3.1 });
      break;
    }

    case 'ancient-tree': {
      // Sculpted ancient tree with mossy root mound, flared trunk & lush multi-layered rounded foliage crowns
      const rootMound = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.9, 0.24, 16),
        createMossMat(textures, DIORAMA_PALETTE.grassMid),
      );
      rootMound.position.y = 0.12;
      group.add(rootMound);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 1.18, 12), barkMat);
      trunk.position.y = 0.68;
      group.add(trunk);

      const canopySpecs: Array<[number, number, number, number, string]> = [
        [0, 1.48, 0, 0.68, DIORAMA_PALETTE.canopyShadow],
        [-0.36, 1.38, 0.24, 0.48, DIORAMA_PALETTE.canopyLight],
        [0.36, 1.4, -0.2, 0.46, DIORAMA_PALETTE.canopyLight],
        [0.08, 1.88, 0.06, 0.52, DIORAMA_PALETTE.grassSunlit],
        [-0.14, 1.72, -0.26, 0.42, DIORAMA_PALETTE.canopyLight],
      ];
      canopySpecs.forEach(([cx, cy, cz, r, col]) => {
        const crownMat = new THREE.MeshStandardMaterial({
          color: col,
          roughness: 0.8,
          flatShading: false,
        });
        const crown = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), crownMat);
        crown.position.set(cx, cy, cz);
        crown.scale.set(1.08, 0.86, 1.08);
        group.add(crown);
      });

      const spiritOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), accentMat);
      spiritOrb.position.set(0.42, 0.55, 0.42);
      group.add(spiritOrb);
      animatedBobbers.push({ obj: spiritOrb, baseY: 0.55, amp: 0.08, speed: 2.3 });
      break;
    }

    case 'cloud-spire': {
      // Floating-island server/observatory spire with stepped plinth, fluted column & ornate dual orbital rings
      const pad1 = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.96, 0.14, 16), stoneMat);
      pad1.position.y = 0.07;
      const pad2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.12, 16), ruinMat);
      pad2.position.y = 0.2;
      group.add(pad1, pad2);

      const spireMat = new THREE.MeshStandardMaterial({
        color: DIORAMA_PALETTE.aiTowerBody,
        roughness: 0.42,
        metalness: 0.22,
        flatShading: false,
      });
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.46, 1.65, 16), spireMat);
      spire.position.y = 1.08;
      group.add(spire);

      // Glowing server bands
      [0.72, 1.08, 1.44].forEach((by, idx) => {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(0.4 - idx * 0.06, 0.024, 8, 24),
          warmWindowMat,
        );
        band.rotation.x = Math.PI / 2;
        band.position.y = by;
        group.add(band);
      });

      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.048, 10, 28), accentMat);
      haloRing.rotation.x = Math.PI / 2.3;
      haloRing.position.y = 1.5;
      const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.025, 8, 28), goldMat);
      outerHalo.rotation.set(-Math.PI / 3.2, 0.4, 0);
      outerHalo.position.y = 1.5;
      group.add(haloRing, outerHalo);
      animatedSpinners.push({ obj: haloRing, speedZ: 0.95 });
      animatedSpinners.push({ obj: outerHalo, speedY: -0.7 });

      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), accentMat);
      tip.position.y = 2.12;
      group.add(tip);
      animatedSpinners.push({ obj: tip, speedY: 1.0 });
      break;
    }

    case 'ai-obelisk': {
      // Sculpted crystal AI/MLOps obelisk with stepped plinth, glowing runes & ornate dual orbital rings
      const base1 = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.92, 0.16, 12), stoneMat);
      base1.position.y = 0.08;
      const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.14, 12), ruinMat);
      base2.position.y = 0.23;
      group.add(base1, base2);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: DIORAMA_PALETTE.aiSnowCap,
        emissive: statusAccent.emissive,
        emissiveIntensity: statusAccent.baseIntensity * 0.45,
        roughness: 0.22,
        metalness: 0.28,
        flatShading: false,
      });
      glowTargets.push({
        material: crystalMat,
        baseIntensity: statusAccent.baseIntensity * 0.45,
        proximityBoost: 0.75,
        pulseAmplitude: statusAccent.pulseAmplitude * 0.5,
        pulseSpeed: 2.2,
      });

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.36, 1.75, 12), crystalMat);
      shaft.position.y = 1.16;
      group.add(shaft);

      const orbitalRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.042, 10, 28), accentMat);
      orbitalRing.rotation.set(Math.PI / 3, 0.3, 0);
      orbitalRing.position.y = 1.34;
      const goldRing = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.026, 8, 28), goldMat);
      goldRing.rotation.set(-Math.PI / 3.5, -0.4, 0.2);
      goldRing.position.y = 1.34;
      group.add(orbitalRing, goldRing);
      animatedSpinners.push({ obj: orbitalRing, speedY: 1.25 });
      animatedSpinners.push({ obj: goldRing, speedZ: -0.85 });

      const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 1), goldMat);
      crown.position.y = 2.24;
      group.add(crown);
      animatedSpinners.push({ obj: crown, speedY: -1.1 });
      break;
    }

    case 'graduation-sanctuary': {
      // Monumental PTIT Graduation sanctuary pavilion with 3-tier dais, carved pillars, overhanging eaves & golden-ivory beacon spire
      const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.58, 0.18, 16), ruinMat);
      dais1.position.y = 0.09;
      const dais2 = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.28, 0.18, 16), stoneMat);
      dais2.position.y = 0.27;
      const dais3 = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.02, 0.14, 16), ruinMat);
      dais3.position.y = 0.43;
      group.add(dais1, dais2, dais3);

      for (let i = 0; i < 6; i += 1) {
        const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(angle) * 0.84;
        const pz = Math.sin(angle) * 0.84;
        const colBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 12), stoneMat);
        colBase.position.set(px, 0.55, pz);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.098, 1.24, 12), wallMat);
        col.position.set(px, 1.18, pz);
        const colCap = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.09, 0.1, 12), goldMat);
        colCap.position.set(px, 1.82, pz);
        group.add(colBase, col, colCap);
      }

      const canopyRing = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.2, 0.16, 16), ruinMat);
      canopyRing.position.y = 1.92;
      group.add(canopyRing);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.15, 16), goldMat);
      spire.position.y = 2.55;
      group.add(spire);

      const sanctuaryHalo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.036, 10, 28), accentMat);
      sanctuaryHalo.rotation.x = Math.PI / 2.6;
      sanctuaryHalo.position.y = 3.24;
      group.add(sanctuaryHalo);
      animatedSpinners.push({ obj: sanctuaryHalo, speedZ: 0.7 });

      const beaconCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 1), accentMat);
      beaconCrystal.position.y = 3.28;
      group.add(beaconCrystal);
      animatedSpinners.push({ obj: beaconCrystal, speedY: 1.0 });
      animatedBobbers.push({ obj: beaconCrystal, baseY: 3.28, amp: 0.08, speed: 2.0 });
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
