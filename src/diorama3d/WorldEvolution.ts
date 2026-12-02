import * as THREE from 'three';
import { ISLAND_TOPOLOGY, resolveGroundHeight } from '../data/worldTopology';
import { ISLAND_IDS, type IslandId, type Milestone, type MilestoneStatus } from '../types/journey';
import { proceduralSfx } from '../utils/proceduralSfx';
import {
  calculateIslandProgress,
  calculateMilestoneProgress,
  compareMilestonesChronologically,
  resolveMilestoneIsland,
} from '../utils/progress';
import { DIORAMA_PALETTE } from './palette';
import type { DioramaWorldHandle } from './sceneBuilder';
import type { SkyAtmosphere } from './SkyAtmosphere';
import type { BuiltStructure } from './StructureFactory';

export const GRADUATION_MILESTONE_ID = 'ptit-graduation-2029';

export interface IslandEvolutionInfo {
  ratio: number;
  completedCount: number;
  totalCount: number;
}

export type EvolutionBridgeId =
  | 'foundation-arena'
  | 'foundation-cloud'
  | 'cloud-ai'
  | 'foundation-ai';

export interface BridgeEvolutionState {
  id: EvolutionBridgeId;
  from: IslandId;
  to: IslandId;
  crystallized: boolean;
  progress: number;
}

export interface EvolutionState {
  overall: number;
  islands: Record<IslandId, IslandEvolutionInfo>;
  bridges: BridgeEvolutionState[];
  isGraduated: boolean;
}

/**
 * Computes normalized progress ratios, island summaries, bridge crystallization flags,
 * and graduation state from the milestone list.
 */
export function computeEvolutionState(milestones: Milestone[]): EvolutionState {
  const islands = {} as Record<IslandId, IslandEvolutionInfo>;
  for (const id of ISLAND_IDS) {
    const summary = calculateIslandProgress(milestones, id);
    islands[id] = {
      ratio: Math.max(0, Math.min(1, summary.percentage / 100)),
      completedCount: summary.completedCount,
      totalCount: summary.totalCount,
    };
  }

  const overall =
    milestones.length === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            milestones.reduce((sum, m) => sum + calculateMilestoneProgress(m, milestones), 0) /
              (milestones.length * 100),
          ),
        );

  const bridges: BridgeEvolutionState[] = [
    {
      id: 'foundation-arena',
      from: 'foundation',
      to: 'arena',
      crystallized: islands.foundation.ratio >= 0.5,
      progress: islands.foundation.ratio,
    },
    {
      id: 'foundation-cloud',
      from: 'foundation',
      to: 'cloud',
      crystallized: islands.foundation.ratio >= 0.5,
      progress: islands.foundation.ratio,
    },
    {
      id: 'cloud-ai',
      from: 'cloud',
      to: 'ai-frontier',
      crystallized: islands.cloud.ratio >= 0.5,
      progress: islands.cloud.ratio,
    },
    {
      id: 'foundation-ai',
      from: 'foundation',
      to: 'ai-frontier',
      crystallized: islands.foundation.ratio >= 0.5,
      progress: islands.foundation.ratio,
    },
  ];

  const isGraduated = milestones.some(
    (m) => m.id === GRADUATION_MILESTONE_ID && m.status === 'Completed',
  );

  return { overall, islands, bridges, isGraduated };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface FloraInstanceMeta {
  islandId: IslandId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  baseScale: number;
  threshold: number;
  phase: number;
}

interface ShockwaveSlot {
  active: boolean;
  age: number;
  duration: number;
  origin: THREE.Vector3;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  motes: THREE.Points;
  motesMat: THREE.PointsMaterial;
  motePositions: Float32Array;
  moteVelocities: Float32Array;
}

interface FoundationLantern {
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  baseY: number;
  threshold: number;
  phase: number;
}

interface ArenaBrazier {
  group: THREE.Group;
  outerFlame: THREE.Mesh;
  innerFlame: THREE.Mesh;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  threshold: number;
  phase: number;
}

interface CloudCrystalRing {
  group: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
  threadMat: THREE.LineBasicMaterial;
  threshold: number;
  speed: number;
  tiltX: number;
  tiltZ: number;
}

interface AiNeuralNode {
  crystal: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  threshold: number;
  phase: number;
}

interface LightBridgeEntry {
  id: EvolutionBridgeId;
  tubeMat: THREE.ShaderMaterial;
  dotsMat: THREE.PointsMaterial;
  currentCrystallize: number;
  targetCrystallize: number;
}

const SHOCKWAVE_POOL_SIZE = 4;
const SHOCKWAVE_MOTE_COUNT = 18;
const MAX_CONSTELLATION_NODES = 64;
const FLORA_PER_ISLAND = 35; // 35 * 4 = 140 instances

function createBridgeShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCrystallize: { value: 0 },
      uColor: { value: new THREE.Color(DIORAMA_PALETTE.beaconGold) },
      uCoreColor: { value: new THREE.Color(DIORAMA_PALETTE.beaconCore) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uCrystallize;
      uniform vec3 uColor;
      uniform vec3 uCoreColor;
      varying vec2 vUv;

      void main() {
        if (uCrystallize <= 0.005) discard;
        float scroll1 = sin((vUv.x * 14.0 - uTime * 2.2) * 3.14159265) * 0.5 + 0.5;
        float scroll2 = sin((vUv.x * 7.0 - uTime * 1.1 + 1.4) * 3.14159265) * 0.5 + 0.5;
        float pulse = pow(scroll1, 2.2) * 0.65 + scroll2 * 0.35;
        float endFade = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
        float radial = 0.55 + 0.45 * sin(vUv.y * 3.14159265);
        vec3 col = mix(uColor, uCoreColor, pulse * 0.65);
        float alpha = uCrystallize * endFade * radial * (0.28 + 0.52 * pulse);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export interface WorldEvolutionOptions {
  skyAtmosphere?: SkyAtmosphere;
}

/**
 * Manages progress-driven 3D world evolution and the "Bình Minh 15/09/2029" graduation moment.
 * Recomputes targets only when milestones or dawnPreview change; smoothly damps values in update().
 */
export class WorldEvolutionController {
  private readonly scene: THREE.Scene;
  private readonly root = new THREE.Group();
  private readonly skyAtmosphere: SkyAtmosphere | null;

  private worldHandle: DioramaWorldHandle | null = null;
  private evolutionState: EvolutionState = computeEvolutionState([]);
  private hasInitializedMilestones = false;
  private readonly prevStatuses = new Map<string, MilestoneStatus>();

  private dawnPreviewEnabled = false;
  private prevDawnActive = false;
  private currentDawnBlend = 0;

  private readonly currentIslandRatios: Record<IslandId, number> = {
    foundation: 0,
    arena: 0,
    cloud: 0,
    'ai-frontier': 0,
  };

  // 1. Awakening Flora
  private readonly floraInstanced: THREE.InstancedMesh;
  private readonly floraMeta: FloraInstanceMeta[] = [];
  private readonly floraDummy = new THREE.Object3D();

  // 2. Shockwave pool
  private readonly shockwaves: ShockwaveSlot[] = [];
  private nextShockwaveIdx = 0;

  // 3. Island Landmark Evolutions
  private readonly foundationLanterns: FoundationLantern[] = [];
  private readonly arenaBraziers: ArenaBrazier[] = [];
  private readonly cloudRings: CloudCrystalRing[] = [];
  private readonly aiNodes: AiNeuralNode[] = [];
  private aiOpticalLinksMat!: THREE.LineBasicMaterial;

  // 4. Bridges of Light
  private readonly lightBridges: LightBridgeEntry[] = [];

  // 5. Sky Constellation (Bình Minh 15/09/2029)
  private readonly constellationPoints: THREE.Points;
  private readonly constellationPointsMat: THREE.PointsMaterial;
  private readonly constellationLines: THREE.LineSegments;
  private readonly constellationLinesMat: THREE.LineBasicMaterial;
  private readonly constellationPointPositions = new Float32Array(MAX_CONSTELLATION_NODES * 3);
  private readonly constellationLinePositions = new Float32Array(MAX_CONSTELLATION_NODES * 2 * 3);

  // Scratch colors for zero-GC stepping-stone updates
  private readonly baseStoneColor = new THREE.Color(DIORAMA_PALETTE.cliffHighlight);
  private readonly litStoneColor = new THREE.Color('#FFF4D2');

  constructor(scene: THREE.Scene, options?: WorldEvolutionOptions) {
    this.scene = scene;
    this.skyAtmosphere = options?.skyAtmosphere ?? null;
    this.root.name = 'WorldEvolutionRoot';
    this.scene.add(this.root);

    // 1. Build Awakening Flora (~140 luminous flowers/grass motes)
    const floraResult = this.buildAwakeningFlora();
    this.floraInstanced = floraResult.instanced;
    this.floraMeta = floraResult.meta;
    this.root.add(this.floraInstanced);

    // 2. Build Shockwave Pool
    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i += 1) {
      const slot = this.createShockwaveSlot();
      this.shockwaves.push(slot);
      this.root.add(slot.ring);
      this.root.add(slot.motes);
    }

    // 3. Build 4 Island Landmark Evolutions
    this.buildFoundationLanterns();
    this.buildArenaBraziers();
    this.buildCloudCrystalRings();
    this.buildAiNeuralSummit();

    // 4. Build Bridges of Light
    this.buildLightBridges();

    // 5. Build Sky Constellation buffers
    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.constellationPointPositions, 3),
    );
    ptGeo.setDrawRange(0, 0);
    this.constellationPointsMat = new THREE.PointsMaterial({
      color: '#FFF4D2',
      size: 0.55,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.constellationPoints = new THREE.Points(ptGeo, this.constellationPointsMat);
    this.constellationPoints.frustumCulled = false;
    this.root.add(this.constellationPoints);

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.constellationLinePositions, 3),
    );
    lineGeo.setDrawRange(0, 0);
    this.constellationLinesMat = new THREE.LineBasicMaterial({
      color: '#FFE89E',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.constellationLines = new THREE.LineSegments(lineGeo, this.constellationLinesMat);
    this.constellationLines.frustumCulled = false;
    this.root.add(this.constellationLines);
  }

  private buildAwakeningFlora(): {
    instanced: THREE.InstancedMesh;
    meta: FloraInstanceMeta[];
  } {
    const count = FLORA_PER_ISLAND * ISLAND_IDS.length; // 140
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    geo.scale(1, 1.35, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: DIORAMA_PALETTE.flowerMote,
      emissiveIntensity: 0.42,
      roughness: 0.4,
      flatShading: true,
    });
    const instanced = new THREE.InstancedMesh(geo, mat, count);
    instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const meta: FloraInstanceMeta[] = [];
    const colors = [
      new THREE.Color(DIORAMA_PALETTE.flowerMote),
      new THREE.Color('#FFF4E4'),
      new THREE.Color(DIORAMA_PALETTE.grassSunlit),
    ];

    let seed = 20290915;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    let idx = 0;
    for (const islandId of ISLAND_IDS) {
      const topo = ISLAND_TOPOLOGY[islandId];
      for (let i = 0; i < FLORA_PER_ISLAND; i += 1) {
        let wx = topo.center3D.x;
        let wy = topo.center3D.y + 1.5;
        let wz = topo.center3D.z;

        for (let attempt = 0; attempt < 24; attempt += 1) {
          const angle = nextRand() * Math.PI * 2;
          const rNorm = Math.sqrt(nextRand()) * 0.84;
          const rx = topo.center3D.x + Math.cos(angle) * topo.islandBoundaryRadius * rNorm;
          const rz = topo.center3D.z + Math.sin(angle) * topo.islandBoundaryRadius * rNorm;
          const ground = resolveGroundHeight(islandId, rx, rz);
          if (!ground.isWater) {
            wx = rx;
            wy = ground.groundY + 0.08;
            wz = rz;
            break;
          }
        }

        const baseScale = 0.72 + nextRand() * 0.68;
        const threshold = ((i + 0.5) / FLORA_PER_ISLAND) * 0.88 + 0.04;
        meta.push({
          islandId,
          x: wx,
          y: wy,
          z: wz,
          rotY: nextRand() * Math.PI * 2,
          baseScale,
          threshold,
          phase: nextRand() * Math.PI * 2,
        });

        this.floraDummy.position.set(wx, wy, wz);
        this.floraDummy.rotation.set(0, meta[idx].rotY, 0);
        this.floraDummy.scale.set(0.0001, 0.0001, 0.0001);
        this.floraDummy.updateMatrix();
        instanced.setMatrixAt(idx, this.floraDummy.matrix);
        instanced.setColorAt(idx, colors[idx % colors.length]);
        idx += 1;
      }
    }

    instanced.instanceMatrix.needsUpdate = true;
    if (instanced.instanceColor) {
      instanced.instanceColor.needsUpdate = true;
    }

    return { instanced, meta };
  }

  private createShockwaveSlot(): ShockwaveSlot {
    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: DIORAMA_PALETTE.beaconGold,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.visible = false;

    const motePositions = new Float32Array(SHOCKWAVE_MOTE_COUNT * 3);
    const moteVelocities = new Float32Array(SHOCKWAVE_MOTE_COUNT * 3);
    const motesGeo = new THREE.BufferGeometry();
    motesGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const motesMat = new THREE.PointsMaterial({
      color: '#FFF8E7',
      size: 0.24,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const motes = new THREE.Points(motesGeo, motesMat);
    motes.visible = false;
    motes.frustumCulled = false;

    return {
      active: false,
      age: 0,
      duration: 1.55,
      origin: new THREE.Vector3(),
      ring,
      ringMat,
      motes,
      motesMat,
      motePositions,
      moteVelocities,
    };
  }

  private emitShockwave(worldPos: THREE.Vector3): void {
    const slot = this.shockwaves[this.nextShockwaveIdx];
    this.nextShockwaveIdx = (this.nextShockwaveIdx + 1) % SHOCKWAVE_POOL_SIZE;

    slot.active = true;
    slot.age = 0;
    slot.origin.copy(worldPos);
    slot.ring.position.set(worldPos.x, worldPos.y + 0.16, worldPos.z);
    slot.ring.scale.setScalar(0.35);
    slot.ringMat.opacity = 0.9;
    slot.ring.visible = true;

    for (let i = 0; i < SHOCKWAVE_MOTE_COUNT; i += 1) {
      const angle = (i / SHOCKWAVE_MOTE_COUNT) * Math.PI * 2;
      const radial = 0.35 + (i % 3) * 0.22;
      slot.motePositions[i * 3] = worldPos.x + Math.cos(angle) * radial;
      slot.motePositions[i * 3 + 1] = worldPos.y + 0.2 + (i % 4) * 0.12;
      slot.motePositions[i * 3 + 2] = worldPos.z + Math.sin(angle) * radial;

      slot.moteVelocities[i * 3] = Math.cos(angle) * (0.9 + (i % 3) * 0.35);
      slot.moteVelocities[i * 3 + 1] = 1.65 + (i % 5) * 0.38;
      slot.moteVelocities[i * 3 + 2] = Math.sin(angle) * (0.9 + (i % 3) * 0.35);
    }
    const posAttr = slot.motes.geometry.attributes.position as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    slot.motesMat.opacity = 0.95;
    slot.motes.visible = true;
  }

  private buildFoundationLanterns(): void {
    const topo = ISLAND_TOPOLOGY.foundation;
    const baseY = topo.center3D.y + topo.platforms[0].centerOffset.y;
    const count = 8;
    const thresholds = [0.33, 0.33, 0.66, 0.66, 0.66, 1.0, 1.0, 1.0];

    const postGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.55, 6);
    const postMat = new THREE.MeshStandardMaterial({
      color: DIORAMA_PALETTE.ruinTrim,
      roughness: 0.85,
    });
    const coreGeo = new THREE.OctahedronGeometry(0.14, 0);
    const haloGeo = new THREE.SphereGeometry(0.28, 10, 10);

    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + 0.35;
      const rx = topo.center3D.x + Math.cos(angle) * 7.2;
      const rz = topo.center3D.z + Math.sin(angle) * 5.9;

      const group = new THREE.Group();
      group.position.set(rx, baseY, rz);

      const post = new THREE.Mesh(postGeo, postMat);
      post.position.y = 0.275;
      group.add(post);

      const coreMat = new THREE.MeshStandardMaterial({
        color: '#FFF4D2',
        emissive: DIORAMA_PALETTE.beaconGold,
        emissiveIntensity: 0,
        roughness: 0.3,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.68;
      group.add(core);

      const haloMat = new THREE.MeshBasicMaterial({
        color: DIORAMA_PALETTE.beaconGold,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 0.68;
      group.add(halo);

      this.root.add(group);
      this.foundationLanterns.push({
        group,
        coreMat,
        haloMat,
        baseY,
        threshold: thresholds[i],
        phase: i * 0.85,
      });
    }
  }

  private buildArenaBraziers(): void {
    const topo = ISLAND_TOPOLOGY.arena;
    const baseY = topo.center3D.y + topo.platforms[0].centerOffset.y;
    const offsets = [
      { x: -3.2, z: -2.4, threshold: 0.33 }, // 2027
      { x: 0.2, z: -3.6, threshold: 0.66 }, // 2028
      { x: 3.5, z: -2.1, threshold: 1.0 }, // 2029
    ];

    const bowlGeo = new THREE.CylinderGeometry(0.42, 0.26, 0.42, 8);
    const bowlMat = new THREE.MeshStandardMaterial({
      color: DIORAMA_PALETTE.cliffMid,
      roughness: 0.85,
      flatShading: true,
    });
    const outerGeo = new THREE.ConeGeometry(0.28, 0.85, 7);
    const innerGeo = new THREE.ConeGeometry(0.15, 0.62, 6);

    offsets.forEach(({ x, z, threshold }, i) => {
      const group = new THREE.Group();
      group.position.set(topo.center3D.x + x, baseY, topo.center3D.z + z);

      const bowl = new THREE.Mesh(bowlGeo, bowlMat);
      bowl.position.y = 0.21;
      bowl.castShadow = true;
      bowl.receiveShadow = true;
      group.add(bowl);

      const outerMat = new THREE.MeshBasicMaterial({
        color: '#FFB84D',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const outerFlame = new THREE.Mesh(outerGeo, outerMat);
      outerFlame.position.y = 0.78;
      group.add(outerFlame);

      const innerMat = new THREE.MeshBasicMaterial({
        color: '#6CE5D0',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const innerFlame = new THREE.Mesh(innerGeo, innerMat);
      innerFlame.position.y = 0.7;
      group.add(innerFlame);

      this.root.add(group);
      this.arenaBraziers.push({
        group,
        outerFlame,
        innerFlame,
        outerMat,
        innerMat,
        threshold,
        phase: i * 1.4,
      });
    });
  }

  private buildCloudCrystalRings(): void {
    const topo = ISLAND_TOPOLOGY.cloud;
    const upper = topo.platforms[1];
    const center = new THREE.Vector3(
      topo.center3D.x + upper.centerOffset.x,
      topo.center3D.y + upper.centerOffset.y + 1.4,
      topo.center3D.z + upper.centerOffset.z,
    );

    const configs = [
      { radius: 4.5, threshold: 0.33, speed: 0.28, tiltX: 0.12, tiltZ: -0.08 },
      { radius: 5.1, threshold: 0.66, speed: -0.22, tiltX: -0.15, tiltZ: 0.14 },
      { radius: 5.7, threshold: 1.0, speed: 0.18, tiltX: 0.08, tiltZ: 0.18 },
    ];

    const gemGeo = new THREE.OctahedronGeometry(0.18, 0);

    configs.forEach((cfg, ringIdx) => {
      const group = new THREE.Group();
      group.position.copy(center);
      group.position.y += ringIdx * 0.45;
      group.rotation.set(cfg.tiltX, 0, cfg.tiltZ);

      const ringGeo = new THREE.TorusGeometry(cfg.radius, 0.035, 6, 48);
      ringGeo.rotateX(Math.PI / 2);
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#FFF4E4',
        emissive: '#FFE89E',
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0,
        roughness: 0.25,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      group.add(ringMesh);

      const nodeCount = 4;
      const linePts: THREE.Vector3[] = [];
      for (let n = 0; n < nodeCount; n += 1) {
        const a = (n / nodeCount) * Math.PI * 2;
        const gx = Math.cos(a) * cfg.radius;
        const gz = Math.sin(a) * cfg.radius;
        const gem = new THREE.Mesh(gemGeo, ringMat);
        gem.position.set(gx, 0, gz);
        group.add(gem);
        linePts.push(new THREE.Vector3(0, -0.8, 0), new THREE.Vector3(gx, 0, gz));
      }

      const threadGeo = new THREE.BufferGeometry().setFromPoints(linePts);
      const threadMat = new THREE.LineBasicMaterial({
        color: '#FFF0D4',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const threads = new THREE.LineSegments(threadGeo, threadMat);
      group.add(threads);

      this.root.add(group);
      this.cloudRings.push({
        group,
        ringMat,
        threadMat,
        threshold: cfg.threshold,
        speed: cfg.speed,
        tiltX: cfg.tiltX,
        tiltZ: cfg.tiltZ,
      });
    });
  }

  private buildAiNeuralSummit(): void {
    const topo = ISLAND_TOPOLOGY['ai-frontier'];
    const summit = topo.platforms[1];
    const center = new THREE.Vector3(
      topo.center3D.x + summit.centerOffset.x,
      topo.center3D.y + summit.centerOffset.y + 1.75,
      topo.center3D.z + summit.centerOffset.z,
    );

    const nodeCount = 7;
    const radius = 2.35;
    const nodeGeo = new THREE.OctahedronGeometry(0.19, 0);
    const linkPts: THREE.Vector3[] = [];
    const thresholds = [0.33, 0.33, 0.66, 0.66, 0.66, 1.0, 1.0];

    const nodePositions: THREE.Vector3[] = [];
    for (let i = 0; i < nodeCount; i += 1) {
      const a = (i / nodeCount) * Math.PI * 2;
      const pos = new THREE.Vector3(
        center.x + Math.cos(a) * radius,
        center.y + (i % 2 === 0 ? 0.35 : -0.15),
        center.z + Math.sin(a) * radius,
      );
      nodePositions.push(pos);

      const mat = new THREE.MeshStandardMaterial({
        color: '#FFF8E7',
        emissive: '#FFE89E',
        emissiveIntensity: 0,
        roughness: 0.25,
        flatShading: true,
      });
      const crystal = new THREE.Mesh(nodeGeo, mat);
      crystal.position.copy(pos);
      this.root.add(crystal);

      this.aiNodes.push({
        crystal,
        mat,
        threshold: thresholds[i],
        phase: i * 0.9,
      });

      // Connect each node to summit core and neighbor
      linkPts.push(center.clone().add(new THREE.Vector3(0, 0.85, 0)), pos);
    }

    for (let i = 0; i < nodeCount; i += 1) {
      linkPts.push(nodePositions[i], nodePositions[(i + 1) % nodeCount]);
    }

    const linkGeo = new THREE.BufferGeometry().setFromPoints(linkPts);
    this.aiOpticalLinksMat = new THREE.LineBasicMaterial({
      color: '#FFE89E',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const links = new THREE.LineSegments(linkGeo, this.aiOpticalLinksMat);
    this.root.add(links);
  }

  private buildLightBridges(): void {
    const curves: Array<{ id: EvolutionBridgeId; points: THREE.Vector3[] }> = [
      {
        id: 'foundation-arena',
        points: [
          new THREE.Vector3(-8.2, 1.55, 11.5),
          new THREE.Vector3(0, 2.75, 12.2),
          new THREE.Vector3(8.2, 2.25, 12.0),
        ],
      },
      {
        id: 'foundation-cloud',
        points: [
          new THREE.Vector3(-14.5, 2.05, 3.2),
          new THREE.Vector3(-11.8, 3.65, -2.5),
          new THREE.Vector3(-9.2, 5.15, -7.8),
          new THREE.Vector3(-7.0, 5.95, -11.0),
        ],
      },
      {
        id: 'cloud-ai',
        points: [
          new THREE.Vector3(1.8, 8.75, -13.5),
          new THREE.Vector3(7.5, 7.75, -13.2),
          new THREE.Vector3(12.8, 4.95, -13.0),
        ],
      },
      {
        id: 'foundation-ai',
        points: [
          new THREE.Vector3(-9.0, 0.45, 6.0),
          new THREE.Vector3(-1.0, 0.35, 1.2),
          new THREE.Vector3(6.5, 0.45, -3.5),
          new THREE.Vector3(12.2, 1.15, -7.8),
        ],
      },
    ];

    for (const def of curves) {
      const curve = new THREE.CatmullRomCurve3(def.points);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.14, 8, false);
      const tubeMat = createBridgeShaderMaterial();
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      this.root.add(tubeMesh);

      const dotCount = 20;
      const dotPts = curve.getPoints(dotCount - 1);
      const dotsGeo = new THREE.BufferGeometry().setFromPoints(dotPts);
      const dotsMat = new THREE.PointsMaterial({
        color: '#FFF4D2',
        size: 0.22,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const dots = new THREE.Points(dotsGeo, dotsMat);
      this.root.add(dots);

      this.lightBridges.push({
        id: def.id,
        tubeMat,
        dotsMat,
        currentCrystallize: 0,
        targetCrystallize: 0,
      });
    }
  }

  /**
   * Recomputes all target states from milestones, detects newly completed milestones
   * for shockwaves, brightens nearby stepping stones, and updates the sky constellation.
   */
  public setMilestones(
    milestones: Milestone[],
    structures: Map<string, BuiltStructure>,
    worldHandle?: DioramaWorldHandle | null,
  ): void {
    if (worldHandle !== undefined) {
      this.worldHandle = worldHandle;
    }

    this.evolutionState = computeEvolutionState(milestones);

    // Update bridge targets
    for (const bridge of this.lightBridges) {
      const match = this.evolutionState.bridges.find((b) => b.id === bridge.id);
      bridge.targetCrystallize = match?.crystallized ? 1 : 0;
    }

    // Detect milestone -> 'Completed' transitions (skip initial hydration)
    if (this.hasInitializedMilestones) {
      for (const m of milestones) {
        const prev = this.prevStatuses.get(m.id);
        if (prev !== undefined && prev !== 'Completed' && m.status === 'Completed') {
          const struct = structures.get(m.id);
          if (struct) {
            this.emitShockwave(struct.worldPos);
          }
        }
      }
    } else {
      this.hasInitializedMilestones = true;
    }

    this.prevStatuses.clear();
    for (const m of milestones) {
      this.prevStatuses.set(m.id, m.status);
    }

    // Brighten stepping stones near completed milestones
    if (this.worldHandle) {
      const completedByIsland: Record<IslandId, THREE.Vector3[]> = {
        foundation: [],
        arena: [],
        cloud: [],
        'ai-frontier': [],
      };
      for (const m of milestones) {
        if (m.status !== 'Completed') continue;
        const struct = structures.get(m.id);
        if (struct) {
          completedByIsland[resolveMilestoneIsland(m)].push(struct.worldPos);
        }
      }

      for (const group of this.worldHandle.steppingStones) {
        const targets = completedByIsland[group.islandId];
        for (let i = 0; i < group.positions.length; i += 1) {
          const p = group.positions[i];
          let isLit = false;
          for (let j = 0; j < targets.length; j += 1) {
            const t = targets[j];
            const dx = p.x - t.x;
            const dz = p.z - t.z;
            if (dx * dx + dz * dz <= 3.8 * 3.8 && Math.abs(p.y - t.y) <= 2.6) {
              isLit = true;
              break;
            }
          }
          group.mesh.setColorAt(i, isLit ? this.litStoneColor : this.baseStoneColor);
        }
        if (group.mesh.instanceColor) {
          group.mesh.instanceColor.needsUpdate = true;
        }
      }
    }

    // Rebuild sky constellation geometry from completed milestones
    this.rebuildSkyConstellation(milestones, structures);
    this.syncDawnActivation();
  }

  private rebuildSkyConstellation(
    milestones: Milestone[],
    structures: Map<string, BuiltStructure>,
  ): void {
    const completed = milestones
      .filter((m) => m.status === 'Completed')
      .sort(compareMilestonesChronologically)
      .slice(0, MAX_CONSTELLATION_NODES);

    let nodeCount = 0;
    for (let i = 0; i < completed.length; i += 1) {
      const struct = structures.get(completed[i].id);
      if (!struct) continue;
      // Project milestone position up into a celestial canopy arc
      const px = struct.worldPos.x * 1.18;
      const pz = struct.worldPos.z * 1.18 - 6.0;
      const py = 25.0 + Math.sin((i / Math.max(1, completed.length - 1)) * Math.PI) * 9.5 + (i % 3) * 1.4;

      this.constellationPointPositions[nodeCount * 3] = px;
      this.constellationPointPositions[nodeCount * 3 + 1] = py;
      this.constellationPointPositions[nodeCount * 3 + 2] = pz;
      nodeCount += 1;
    }

    const ptAttr = this.constellationPoints.geometry.attributes.position as THREE.BufferAttribute;
    ptAttr.needsUpdate = true;
    this.constellationPoints.geometry.setDrawRange(0, nodeCount);

    const segCount = Math.max(0, nodeCount - 1);
    for (let i = 0; i < segCount; i += 1) {
      const a = i * 3;
      const b = (i + 1) * 3;
      const out = i * 6;
      this.constellationLinePositions[out] = this.constellationPointPositions[a];
      this.constellationLinePositions[out + 1] = this.constellationPointPositions[a + 1];
      this.constellationLinePositions[out + 2] = this.constellationPointPositions[a + 2];
      this.constellationLinePositions[out + 3] = this.constellationPointPositions[b];
      this.constellationLinePositions[out + 4] = this.constellationPointPositions[b + 1];
      this.constellationLinePositions[out + 5] = this.constellationPointPositions[b + 2];
    }

    const lineAttr = this.constellationLines.geometry.attributes.position as THREE.BufferAttribute;
    lineAttr.needsUpdate = true;
    this.constellationLines.geometry.setDrawRange(0, segCount * 2);
  }

  public setDawnPreview(enabled: boolean): void {
    this.dawnPreviewEnabled = enabled;
    this.syncDawnActivation();
  }

  private syncDawnActivation(): void {
    const isDawnActive = this.evolutionState.isGraduated || this.dawnPreviewEnabled;
    this.skyAtmosphere?.setEvolutionOverride(isDawnActive ? 'dawn' : null);

    if (isDawnActive && !this.prevDawnActive) {
      proceduralSfx.playGraduationDawn();
    }
    this.prevDawnActive = isDawnActive;
  }

  public update(dt: number, elapsed: number): void {
    const safeDt = Math.min(dt, 0.05);
    const lambda = 3.2;

    // Smoothly damp island ratios
    for (const id of ISLAND_IDS) {
      this.currentIslandRatios[id] = THREE.MathUtils.damp(
        this.currentIslandRatios[id],
        this.evolutionState.islands[id].ratio,
        lambda,
        safeDt,
      );
    }

    // 1. Update Awakening Flora
    for (let i = 0; i < this.floraMeta.length; i += 1) {
      const f = this.floraMeta[i];
      const ratio = this.currentIslandRatios[f.islandId];
      const bloom = smoothstep(f.threshold - 0.14, f.threshold + 0.12, ratio);
      const scale = bloom <= 0.002 ? 0.0001 : f.baseScale * bloom;
      const bob = bloom > 0.01 ? Math.sin(elapsed * 2.1 + f.phase) * 0.035 * bloom : 0;

      this.floraDummy.position.set(f.x, f.y + bob, f.z);
      this.floraDummy.rotation.set(0, f.rotY + elapsed * 0.25, 0);
      this.floraDummy.scale.set(scale, scale, scale);
      this.floraDummy.updateMatrix();
      this.floraInstanced.setMatrixAt(i, this.floraDummy.matrix);
    }
    this.floraInstanced.instanceMatrix.needsUpdate = true;

    // 2. Update Shockwave Pool
    for (let i = 0; i < this.shockwaves.length; i += 1) {
      const s = this.shockwaves[i];
      if (!s.active) continue;
      s.age += safeDt;
      const p = Math.min(1, s.age / s.duration);
      const easeOut = 1 - Math.pow(1 - p, 2.4);

      s.ring.scale.setScalar(0.35 + easeOut * 5.2);
      s.ringMat.opacity = (1 - p) * 0.85;

      for (let m = 0; m < SHOCKWAVE_MOTE_COUNT; m += 1) {
        s.motePositions[m * 3] += s.moteVelocities[m * 3] * safeDt;
        s.motePositions[m * 3 + 1] += s.moteVelocities[m * 3 + 1] * safeDt;
        s.motePositions[m * 3 + 2] += s.moteVelocities[m * 3 + 2] * safeDt;
      }
      const posAttr = s.motes.geometry.attributes.position as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
      s.motesMat.opacity = (1 - p) * 0.95;

      if (p >= 1) {
        s.active = false;
        s.ring.visible = false;
        s.motes.visible = false;
      }
    }

    // 3a. Foundation Lanterns
    const fRatio = this.currentIslandRatios.foundation;
    for (let i = 0; i < this.foundationLanterns.length; i += 1) {
      const l = this.foundationLanterns[i];
      const lit = smoothstep(l.threshold - 0.12, l.threshold + 0.05, fRatio);
      l.coreMat.emissiveIntensity = lit * (0.95 + Math.sin(elapsed * 2.4 + l.phase) * 0.18);
      l.haloMat.opacity = lit * (0.28 + Math.sin(elapsed * 2.4 + l.phase) * 0.08);
      l.group.position.y = l.baseY + Math.sin(elapsed * 1.5 + l.phase) * 0.03 * lit;
    }

    // 3b. Arena Braziers (amber-teal spirit flames)
    const aRatio = this.currentIslandRatios.arena;
    for (let i = 0; i < this.arenaBraziers.length; i += 1) {
      const b = this.arenaBraziers[i];
      const lit = smoothstep(b.threshold - 0.12, b.threshold + 0.05, aRatio);
      const flicker = 0.88 + Math.sin(elapsed * 9.5 + b.phase) * 0.14;
      b.outerMat.opacity = lit * 0.72;
      b.innerMat.opacity = lit * 0.86;
      const scale = Math.max(0.001, lit);
      b.outerFlame.scale.set(scale, scale * flicker, scale);
      b.innerFlame.scale.set(scale, scale * (1.05 - (flicker - 0.88)), scale);
    }

    // 3c. Cloud Crystal Rings
    const cRatio = this.currentIslandRatios.cloud;
    for (let i = 0; i < this.cloudRings.length; i += 1) {
      const r = this.cloudRings[i];
      const vis = smoothstep(r.threshold - 0.14, r.threshold + 0.06, cRatio);
      r.ringMat.opacity = vis * 0.82;
      r.threadMat.opacity = vis * 0.38;
      r.group.visible = vis > 0.01;
      r.group.rotation.y = elapsed * r.speed;
      r.group.scale.setScalar(0.85 + vis * 0.15);
    }

    // 3d. AI Frontier Neural Nodes & Optical Links
    const aiRatio = this.currentIslandRatios['ai-frontier'];
    let avgAiLit = 0;
    for (let i = 0; i < this.aiNodes.length; i += 1) {
      const n = this.aiNodes[i];
      const lit = smoothstep(n.threshold - 0.12, n.threshold + 0.06, aiRatio);
      avgAiLit += lit;
      n.mat.emissiveIntensity = lit * (1.05 + Math.sin(elapsed * 2.8 + n.phase) * 0.22);
      n.crystal.rotation.y = elapsed * 0.7 + n.phase;
      n.crystal.scale.setScalar(0.55 + lit * 0.55);
    }
    this.aiOpticalLinksMat.opacity = (avgAiLit / Math.max(1, this.aiNodes.length)) * 0.52;

    // 4. Bridges of Light
    for (let i = 0; i < this.lightBridges.length; i += 1) {
      const br = this.lightBridges[i];
      br.currentCrystallize = THREE.MathUtils.damp(
        br.currentCrystallize,
        br.targetCrystallize,
        lambda,
        safeDt,
      );
      br.tubeMat.uniforms.uTime.value = elapsed;
      br.tubeMat.uniforms.uCrystallize.value = br.currentCrystallize;
      br.dotsMat.opacity = 0.2 + br.currentCrystallize * 0.6;
    }

    // 5. Bình Minh 15/09/2029 (Constellation + Golden Swirl Birds)
    const targetDawn = this.evolutionState.isGraduated || this.dawnPreviewEnabled ? 1 : 0;
    this.currentDawnBlend = THREE.MathUtils.damp(this.currentDawnBlend, targetDawn, 2.2, safeDt);
    this.constellationLinesMat.opacity = this.currentDawnBlend * 0.62;
    this.constellationPointsMat.opacity = this.currentDawnBlend * 0.92;
    this.worldHandle?.setBirdsGraduationSwirl(this.currentDawnBlend);
  }

  public dispose(): void {
    this.skyAtmosphere?.setEvolutionOverride(null);
    this.worldHandle?.setBirdsGraduationSwirl(0);
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.scene.remove(this.root);
  }
}
