import * as THREE from 'three';
import {
  anchorTo3D,
  resolveMilestoneAnchor,
  type MilestoneSpatialAnchor,
} from '../data/structureRegistry';
import { computeWorldTravelerState } from '../data/worldGeometry';
import { ISLAND_TOPOLOGY, resolveGroundHeight } from '../data/worldTopology';
import type { IslandId, Milestone } from '../types/journey';
import { DIORAMA_PALETTE } from './palette';
import {
  applyFresnelRimLight,
  createLightMotesMaterial,
  createLightPillarMaterial,
  createPortalVortexMaterial,
  createSkyDomeMaterial,
  createSunbeamMaterial,
  createWaterMaterial,
  createWindGrassMaterial,
  type RimLightUniforms,
} from './shaders';
import {
  createAuroraRibbon,
  createSkyStars,
  type SkyAtmosphere,
} from './SkyAtmosphere';
import { buildStructureForMilestone, type BuiltStructure } from './StructureFactory';
import { createDioramaTextures, type PbrTextureBundle } from './textures';

const SUN_DIRECTION = new THREE.Vector3(28, 42, 24).normalize();

export interface IslandGroupEntry {
  id: IslandId;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  anchor: THREE.Vector3;
  cameraOffset: THREE.Vector3;
  labelAnchor: THREE.Vector3;
}

export interface MilestonePinEntry {
  id: string;
  milestone: Milestone;
  islandId: IslandId;
  worldPos: THREE.Vector3;
  hitMesh: THREE.Mesh;
}

export interface TravelerBirdGuideState {
  active: boolean;
  position: THREE.Vector3;
  yaw: number;
  isGliding: boolean;
}

export interface SteppingStoneGroup {
  islandId: IslandId;
  mesh: THREE.InstancedMesh;
  positions: THREE.Vector3[];
}

export interface TeleportPortal {
  id: string;
  fromIsland: IslandId;
  toIsland: IslandId;
  worldPos: THREE.Vector3;
  frontPos: THREE.Vector3;
  labelPos: THREE.Vector3;
  hitMesh: THREE.Mesh;
  interactRadius: number;
  setGlow: (intensity: number) => void;
}

export interface UpdraftCurrent {
  id: string;
  islandId: IslandId;
  position: THREE.Vector3;
  radius: number;
  topY: number;
}

export interface StarlightMote {
  id: string;
  islandId: IslandId;
  position: THREE.Vector3;
  collected: boolean;
  respawnTimer: number;
}

export interface DioramaWorldHandle {
  islandGroups: Record<IslandId, IslandGroupEntry>;
  milestonePins: MilestonePinEntry[];
  structures: Map<string, BuiltStructure>;
  steppingStones: SteppingStoneGroup[];
  teleportPortals: TeleportPortal[];
  updrafts: UpdraftCurrent[];
  starlightMotes: StarlightMote[];
  collectStarlightMote: (id: string) => void;
  currentBeaconPos: THREE.Vector3;
  graduationAnchor: THREE.Vector3;
  setBirdsGraduationSwirl: (amount: number) => void;
  update: (elapsed: number, dt?: number, travelerState?: TravelerBirdGuideState) => void;
  dispose: () => void;
}

// Helper to create a smooth organic closed 2D shape from polar points
function createOrganicShape(
  radii: number[],
  scaleX = 1,
  scaleZ = 1,
): THREE.Shape {
  const shape = new THREE.Shape();
  const count = radii.length;
  const pts: THREE.Vector2[] = [];

  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    pts.push(
      new THREE.Vector2(
        Math.cos(angle) * radii[i] * scaleX,
        Math.sin(angle) * radii[i] * scaleZ,
      ),
    );
  }

  shape.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < count; i += 1) {
    const curr = pts[i];
    const next = pts[(i + 1) % count];
    const midX = (curr.x + next.x) * 0.5;
    const midY = (curr.y + next.y) * 0.5;
    shape.quadraticCurveTo(curr.x, curr.y, midX, midY);
  }
  shape.closePath();
  return shape;
}

function createExtrudedLayer(
  shape: THREE.Shape,
  depth: number,
  bevelSize: number,
  color: string,
  roughness = 0.88,
  pbrTextures?: PbrTextureBundle,
  bumpScale = 0.18,
  rimUniforms?: RimLightUniforms,
): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    curveSegments: 36,
    steps: 1,
    bevelSize,
    bevelThickness: bevelSize * 0.75,
  });
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    color: pbrTextures ? '#ffffff' : color,
    map: pbrTextures?.map ?? null,
    bumpMap: pbrTextures?.bumpMap ?? null,
    bumpScale: pbrTextures ? bumpScale : 0,
    roughnessMap: pbrTextures?.roughnessMap ?? null,
    roughness,
    metalness: 0.03,
    flatShading: false,
  });
  if (rimUniforms) {
    applyFresnelRimLight(mat, rimUniforms, 0.36);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createLowPolyTree(
  x: number,
  y: number,
  z: number,
  scale = 1,
  foliageColor: string = DIORAMA_PALETTE.canopyShadow,
  layers = 2,
  barkTextures?: PbrTextureBundle,
): THREE.Group {
  const tree = new THREE.Group();
  tree.position.set(x, y, z);

  // Curved, tapered trunk
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.05 * scale, 0.42 * scale, 0.03 * scale),
    new THREE.Vector3(-0.02 * scale, 0.85 * scale, -0.02 * scale),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 10, 0.115 * scale, 10, false);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: barkTextures ? '#ffffff' : DIORAMA_PALETTE.barkShadow,
    map: barkTextures?.map ?? null,
    bumpMap: barkTextures?.bumpMap ?? null,
    bumpScale: barkTextures ? 0.14 : 0,
    roughness: 0.9,
    flatShading: false,
  });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({
    color: foliageColor,
    roughness: 0.8,
    flatShading: false,
  });

  // Fuller multi-layered rounded foliage clusters
  const clusterOffsets: Array<[number, number, number, number]> = [
    [0, 1.08, 0, 0.58],
    [-0.32, 0.98, 0.2, 0.42],
    [0.32, 1.0, -0.18, 0.4],
    [0.05, 1.42, 0.04, 0.44],
  ];
  if (layers >= 3) {
    clusterOffsets.push(
      [-0.18, 1.28, -0.26, 0.36],
      [0.2, 1.32, 0.24, 0.34],
      [0, 1.7, 0, 0.32],
    );
  }

  clusterOffsets.forEach(([cx, cy, cz, r]) => {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(r * scale, 14, 10), leafMat);
    crown.position.set(cx * scale, cy * scale, cz * scale);
    crown.scale.set(1.08, 0.86, 1.08);
    crown.castShadow = true;
    crown.receiveShadow = true;
    tree.add(crown);
  });

  return tree;
}

function createHitSphere(radius: number, userData: Record<string, unknown>): THREE.Mesh {
  const geo = new THREE.SphereGeometry(radius, 12, 10);
  const mat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData = userData;
  return mesh;
}

/**
 * Lightweight 2-wing chevron BufferGeometry for flocking luminous light-birds.
 * Oriented facing +Z with wings swept back toward -Z.
 */
function createChevronBirdGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    // Left wing triangle
    0.0, 0.02, 0.24,
    -0.36, 0.10, -0.14,
    0.0, 0.0, -0.05,
    // Right wing triangle
    0.0, 0.02, 0.24,
    0.0, 0.0, -0.05,
    0.36, 0.10, -0.14,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Stylized 3-blade low-poly grass tuft BufferGeometry for InstancedMesh meadows.
 */
function createGrassTuftGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    // Center tall blade
    -0.055, 0.0, 0.0,
    0.055, 0.0, 0.0,
    0.015, 0.35, 0.02,
    // Left-angled blade
    -0.03, 0.0, 0.05,
    0.04, 0.0, -0.04,
    -0.11, 0.27, 0.07,
    // Right-angled blade
    -0.04, 0.0, -0.04,
    0.04, 0.0, 0.05,
    0.11, 0.29, -0.06,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export interface BuildDioramaOptions {
  isMobile?: boolean;
  birdCount?: number;
  skyAtmosphere?: SkyAtmosphere;
}

/**
 * Builds the complete 3D Miniature Diorama World inside the provided Three.js Scene.
 */
export function buildDioramaWorld(
  scene: THREE.Scene,
  milestones: Milestone[],
  options?: BuildDioramaOptions,
): DioramaWorldHandle {
  const worldRoot = new THREE.Group();
  scene.add(worldRoot);
  const rimUniforms = options?.skyAtmosphere?.rimUniforms;

  // Cached procedural PBR textures for this world build
  const textures = createDioramaTextures();

  // ==================== 1. SKY DOME & STYLIZED WATER ====================
  const skyDomeGeo = new THREE.SphereGeometry(175, 32, 24);
  const skyDomeMat = createSkyDomeMaterial(SUN_DIRECTION);
  const skyDomeMesh = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  worldRoot.add(skyDomeMesh);

  // Island Anchor Positions (shared with water shoreline shader)
  const islandAnchors: Record<IslandId, THREE.Vector3> = {
    foundation: new THREE.Vector3(-17, 0, 11),
    arena: new THREE.Vector3(17, 0.8, 12),
    cloud: new THREE.Vector3(-4, 6.2, -13),
    'ai-frontier': new THREE.Vector3(18, 1.0, -13),
  };

  // (x, z, radius, shorelineFoamStrength)
  const islandWaterUniforms: THREE.Vector4[] = [
    new THREE.Vector4(islandAnchors.foundation.x, islandAnchors.foundation.z, 9.6, 1.0),
    new THREE.Vector4(islandAnchors.arena.x, islandAnchors.arena.z, 9.2, 1.0),
    new THREE.Vector4(islandAnchors.cloud.x, islandAnchors.cloud.z, 6.5, 0.25),
    new THREE.Vector4(islandAnchors['ai-frontier'].x, islandAnchors['ai-frontier'].z, 9.4, 1.0),
  ];

  const seaGeo = new THREE.PlaneGeometry(210, 210, 96, 96);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = createWaterMaterial(SUN_DIRECTION, islandWaterUniforms);
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.y = -0.65;
  worldRoot.add(seaMesh);

  // Distant Silhouetted Mountain, Sky Sanctuary Arches, Monoliths & Cloud Sea (r ~ 66..96)
  const distantVistaGroup = new THREE.Group();
  const distantPeakMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.distantPeak,
    roughness: 0.95,
    flatShading: true,
  });
  const distantPeakFarMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.distantPeakFar,
    roughness: 0.95,
    flatShading: true,
  });
  const distantCloudMat = new THREE.MeshBasicMaterial({
    color: DIORAMA_PALETTE.distantCloud,
    transparent: true,
    opacity: 0.72,
  });
  const distantCloudUpperMat = new THREE.MeshBasicMaterial({
    color: DIORAMA_PALETTE.cloudMid,
    transparent: true,
    opacity: 0.54,
  });

  const distantMonoliths: Array<{ mesh: THREE.Mesh; baseY: number; phase: number; speed: number }> = [];

  const vistaCount = 16;
  for (let i = 0; i < vistaCount; i += 1) {
    const angle = (i / vistaCount) * Math.PI * 2 + (i % 2) * 0.12;
    const dist = 80 + (i % 4) * 4.5;
    const vx = Math.cos(angle) * dist;
    const vz = Math.sin(angle) * dist;
    const peakHeight = 11 + (i % 5) * 3.8;
    const peakRadius = 8.5 + (i % 3) * 3.2;

    const peak = new THREE.Mesh(
      new THREE.ConeGeometry(peakRadius, peakHeight, 6),
      i % 2 === 0 ? distantPeakMat : distantPeakFarMat,
    );
    peak.position.set(vx, peakHeight * 0.42 - 1.2, vz);
    peak.rotation.y = angle;
    distantVistaGroup.add(peak);
  }

  // Ancient Stone Sky-Arches (6 monumental sanctuary arches around the horizon)
  const archPillarGeo = new THREE.CylinderGeometry(0.95, 1.45, 13.5, 6);
  const archSpanGeo = new THREE.TorusGeometry(4.6, 0.85, 6, 12, Math.PI);
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2 + 0.28;
    const dist = 69 + (i % 3) * 7.5;
    const archGroup = new THREE.Group();
    archGroup.position.set(Math.cos(angle) * dist, -0.8 + (i % 2) * 1.4, Math.sin(angle) * dist);
    archGroup.rotation.y = angle + Math.PI * 0.5;
    const archMat = i % 2 === 0 ? distantPeakMat : distantPeakFarMat;

    const leftPillar = new THREE.Mesh(archPillarGeo, archMat);
    leftPillar.position.set(-4.6, 6.2, 0);
    leftPillar.rotation.z = -0.05;
    const rightPillar = new THREE.Mesh(archPillarGeo, archMat);
    rightPillar.position.set(4.6, 6.2, 0);
    rightPillar.rotation.z = 0.05;
    const archCrown = new THREE.Mesh(archSpanGeo, archMat);
    archCrown.position.set(0, 12.6, 0);
    archGroup.add(leftPillar, rightPillar, archCrown);
    const scale = 0.85 + (i % 3) * 0.22;
    archGroup.scale.setScalar(scale);
    distantVistaGroup.add(archGroup);
  }

  // Floating Stone Monoliths (12 slender obelisks suspended in distant mist)
  const monolithGeo = new THREE.CylinderGeometry(0.55, 1.05, 8.5, 5);
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 + 0.19;
    const dist = 66.5 + (i % 5) * 6.2;
    const baseY = 6.5 + (i % 4) * 2.8;
    const monolith = new THREE.Mesh(
      monolithGeo,
      i % 2 === 0 ? distantPeakFarMat : distantPeakMat,
    );
    monolith.position.set(Math.cos(angle) * dist, baseY, Math.sin(angle) * dist);
    monolith.rotation.set(((i % 3) - 1) * 0.08, angle * 0.7, ((i % 2) - 0.5) * 0.11);
    const s = 0.75 + (i % 4) * 0.22;
    monolith.scale.set(s, s * (1.0 + (i % 3) * 0.18), s);
    distantVistaGroup.add(monolith);
    distantMonoliths.push({
      mesh: monolith,
      baseY,
      phase: i * 0.85,
      speed: 0.45 + (i % 3) * 0.12,
    });
  }

  // Tilted Ancient Stone Rings (5 giant Sky-style rings)
  const ringGeo = new THREE.TorusGeometry(6.2, 0.52, 6, 18);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2 + 0.52;
    const dist = 73 + (i % 3) * 9.5;
    const ring = new THREE.Mesh(
      ringGeo,
      i % 2 === 0 ? distantPeakFarMat : distantPeakMat,
    );
    ring.position.set(Math.cos(angle) * dist, 10.5 + (i % 3) * 3.2, Math.sin(angle) * dist);
    ring.rotation.set(0.35 + (i % 3) * 0.14, angle + 0.4, 0.25 - (i % 2) * 0.35);
    ring.scale.setScalar(0.85 + (i % 3) * 0.25);
    distantVistaGroup.add(ring);
  }

  // Multi-Layered Horizon Cloud Sea (24 soft cloud clusters across 2 altitude bands)
  const cloudPuffGeoA = new THREE.SphereGeometry(3.8, 14, 10);
  const cloudPuffGeoB = new THREE.SphereGeometry(2.8, 14, 10);
  const cloudPuffGeoC = new THREE.SphereGeometry(2.3, 14, 10);
  for (let i = 0; i < 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2 + (i % 2) * 0.08;
    const isUpperBand = i % 2 === 1;
    const dist = (isUpperBand ? 76 : 68) + (i % 5) * 4.8;
    const yPos = isUpperBand ? 8.2 + (i % 3) * 2.1 : 1.6 + (i % 3) * 1.25;
    const mat = isUpperBand ? distantCloudUpperMat : distantCloudMat;

    const cloudBank = new THREE.Group();
    cloudBank.position.set(Math.cos(angle) * dist, yPos, Math.sin(angle) * dist);
    cloudBank.rotation.y = angle + Math.PI * 0.5;
    const puffA = new THREE.Mesh(cloudPuffGeoA, mat);
    puffA.scale.set(1.45, 0.62, 0.95);
    const puffB = new THREE.Mesh(cloudPuffGeoB, mat);
    puffB.position.set(3.2, -0.35, 0.45);
    puffB.scale.set(1.3, 0.58, 0.9);
    const puffC = new THREE.Mesh(cloudPuffGeoC, mat);
    puffC.position.set(-2.9, -0.42, -0.35);
    puffC.scale.set(1.25, 0.55, 0.88);
    cloudBank.add(puffA, puffB, puffC);
    distantVistaGroup.add(cloudBank);
  }
  worldRoot.add(distantVistaGroup);

  const swayingTrees: Array<{ group: THREE.Group; phase: number; speed: number }> = [];
  const pillarMaterials: THREE.ShaderMaterial[] = [];

  // ==================== 3. FOUNDATION ISLAND (ĐẢO NỀN TẢNG) ====================
  const foundationGroup = new THREE.Group();
  foundationGroup.position.copy(islandAnchors.foundation);
  worldRoot.add(foundationGroup);

  const foundLowerShape = createOrganicShape([9.4, 8.8, 9.8, 9.1, 8.6, 9.5, 9.0, 8.5], 1.15, 0.95);
  const foundLower = createExtrudedLayer(
    foundLowerShape,
    1.2,
    0.25,
    DIORAMA_PALETTE.cliffShadow,
    0.92,
    textures.stone,
    0.24,
    rimUniforms,
  );
  foundLower.position.y = -1.1;
  foundationGroup.add(foundLower);

  const foundUpperShape = createOrganicShape([8.8, 8.2, 9.1, 8.5, 8.0, 8.9, 8.4, 7.9], 1.13, 0.93);
  const foundUpper = createExtrudedLayer(
    foundUpperShape,
    0.9,
    0.2,
    DIORAMA_PALETTE.cliffMid,
    0.88,
    textures.stone,
    0.2,
    rimUniforms,
  );
  foundUpper.position.y = 0.05;
  foundationGroup.add(foundUpper);

  const foundGrassShape = createOrganicShape([8.4, 7.8, 8.6, 8.0, 7.6, 8.4, 7.9, 7.5], 1.1, 0.9);
  const foundGrass = createExtrudedLayer(
    foundGrassShape,
    0.45,
    0.18,
    DIORAMA_PALETTE.grassMid,
    0.9,
    textures.moss,
    0.16,
    rimUniforms,
  );
  foundGrass.position.y = 0.95;
  foundationGroup.add(foundGrass);

  const foundTopY = 1.52;

  // PTIT Campus Archway (West-South entry)
  const archGroup = new THREE.Group();
  archGroup.position.set(-4.2, foundTopY, 2.5);
  archGroup.rotation.y = 0.45;
  const pillarMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.foundationWall,
    map: textures.ruinStone.map,
    bumpMap: textures.ruinStone.bumpMap,
    bumpScale: 0.12,
    roughness: 0.78,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.foundationRoof,
    roughness: 0.78,
    flatShading: true,
  });
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.9, 0.45), pillarMat);
  leftPillar.position.set(-0.95, 0.95, 0);
  leftPillar.castShadow = true;
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.9, 0.45), pillarMat);
  rightPillar.position.set(0.95, 0.95, 0);
  rightPillar.castShadow = true;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.36, 0.65), roofMat);
  lintel.position.set(0, 2.02, 0);
  lintel.castShadow = true;
  const archCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.beaconGold,
    roughness: 0.4,
    metalness: 0.2,
    flatShading: true,
  }));
  archCrest.position.set(0, 2.42, 0);
  archGroup.add(leftPillar, rightPillar, lintel, archCrest);
  foundationGroup.add(archGroup);

  // CS Library (North-West hall)
  const libraryGroup = new THREE.Group();
  libraryGroup.position.set(-2.5, foundTopY, -2.6);
  const libBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 2.0), pillarMat);
  libBase.position.y = 0.68;
  libBase.castShadow = true;
  libBase.receiveShadow = true;
  const libRoof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 0.95, 4), roofMat);
  libRoof.position.y = 1.82;
  libRoof.rotation.y = Math.PI / 4;
  libRoof.castShadow = true;
  libraryGroup.add(libBase, libRoof);
  foundationGroup.add(libraryGroup);

  // Engineering Hall (Center-East)
  const engHall = new THREE.Group();
  engHall.position.set(3.2, foundTopY, -1.6);
  const engBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 1.8), pillarMat);
  engBody.position.y = 0.8;
  engBody.castShadow = true;
  engBody.receiveShadow = true;
  const engRoof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.3, 2.1), roofMat);
  engRoof.position.y = 1.72;
  engRoof.castShadow = true;
  engHall.add(engBody, engRoof);
  foundationGroup.add(engHall);

  // Coding Pavilion (Octagonal open pavilion)
  const pavilion = new THREE.Group();
  pavilion.position.set(0.5, foundTopY, 0.6);
  const pavFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.48, 0.25, 8),
    new THREE.MeshStandardMaterial({
      color: DIORAMA_PALETTE.ruinTrim,
      map: textures.ruinStone.map,
      bumpMap: textures.ruinStone.bumpMap,
      bumpScale: 0.14,
      roughness: 0.84,
    }),
  );
  pavFloor.position.y = 0.12;
  pavFloor.receiveShadow = true;
  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(1.65, 0.9, 8), roofMat);
  pavRoof.position.y = 1.55;
  pavRoof.castShadow = true;
  pavilion.add(pavFloor, pavRoof);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.15, 6), pillarMat);
    col.position.set(Math.cos(a) * 1.0, 0.72, Math.sin(a) * 1.0);
    col.castShadow = true;
    pavilion.add(col);
  }
  foundationGroup.add(pavilion);

  // Study Cabins (South-East)
  const cabinPositions: Array<[number, number, number]> = [
    [3.8, 2.2, 0.3],
    [1.8, 3.6, -0.4],
  ];
  cabinPositions.forEach(([cx, cz, rot]) => {
    const cabin = new THREE.Group();
    cabin.position.set(cx, foundTopY, cz);
    cabin.rotation.y = rot;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.85, 1.0), pillarMat);
    body.position.y = 0.42;
    body.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.6, 4), roofMat);
    roof.position.y = 1.14;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    cabin.add(body, roof);
    foundationGroup.add(cabin);
  });

  // Stone Footpaths on Foundation
  const stoneMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.ruinTrim,
    map: textures.ruinStone.map,
    bumpMap: textures.ruinStone.bumpMap,
    bumpScale: 0.14,
    roughness: 0.88,
  });
  const foundPathCoords: Array<[number, number]> = [
    [-3.1, 1.8], [-1.8, 1.3], [-0.6, 0.9], [1.6, -0.2], [2.4, -0.9],
    [-1.4, -0.8], [-2.0, -1.6], [1.2, 1.9], [2.4, 2.3],
  ];
  foundPathCoords.forEach(([px, pz]) => {
    const step = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.1, 16), stoneMat);
    step.position.set(px, foundTopY + 0.04, pz);
    step.receiveShadow = true;
    foundationGroup.add(step);
  });

  // Low-poly trees on Foundation
  const foundTrees: Array<[number, number, number, string]> = [
    [-6.2, -1.2, 1.1, DIORAMA_PALETTE.canopyShadow],
    [-5.3, -3.5, 0.9, DIORAMA_PALETTE.canopyLight],
    [-0.2, -4.6, 1.15, DIORAMA_PALETTE.grassMid],
    [5.8, -2.5, 1.0, DIORAMA_PALETTE.canopyLight],
    [6.1, 1.4, 0.95, DIORAMA_PALETTE.canopyShadow],
    [-5.5, 4.1, 0.85, DIORAMA_PALETTE.grassSunlit],
  ];
  foundTrees.forEach(([tx, tz, sc, col], idx) => {
    const tree = createLowPolyTree(tx, foundTopY, tz, sc, col, 2, textures.bark);
    foundationGroup.add(tree);
    swayingTrees.push({ group: tree, phase: idx * 0.9, speed: 1.1 + (idx % 3) * 0.2 });
  });

  const foundationHit = createHitSphere(9.5, { islandId: 'foundation' });
  foundationHit.position.set(0, 1.5, 0);
  foundationGroup.add(foundationHit);

  // ==================== 4. ARENA ISLAND (ĐẤU TRƯỜNG ĐẠI NGÀN) ====================
  const arenaGroup = new THREE.Group();
  arenaGroup.position.copy(islandAnchors.arena);
  worldRoot.add(arenaGroup);

  const arenaLowerShape = createOrganicShape([8.6, 9.2, 8.4, 9.0, 8.2, 8.9, 8.5, 8.1], 1.12, 0.95);
  const arenaLower = createExtrudedLayer(
    arenaLowerShape,
    1.6,
    0.25,
    DIORAMA_PALETTE.cliffShadow,
    0.92,
    textures.stone,
    0.24,
    rimUniforms,
  );
  arenaLower.position.y = -1.6;
  arenaGroup.add(arenaLower);

  const arenaStoneShape = createOrganicShape([8.1, 8.6, 7.9, 8.4, 7.7, 8.3, 8.0, 7.6], 1.1, 0.92);
  const arenaStoneBase = createExtrudedLayer(
    arenaStoneShape,
    1.0,
    0.2,
    DIORAMA_PALETTE.cliffMid,
    0.88,
    textures.stone,
    0.2,
    rimUniforms,
  );
  arenaStoneBase.position.y = 0.0;
  arenaGroup.add(arenaStoneBase);

  const arenaTopShape = createOrganicShape([7.6, 8.1, 7.5, 7.9, 7.2, 7.8, 7.5, 7.1], 1.06, 0.88);
  const arenaPlateau = createExtrudedLayer(
    arenaTopShape,
    0.5,
    0.16,
    DIORAMA_PALETTE.grassDeep,
    0.92,
    textures.moss,
    0.18,
    rimUniforms,
  );
  arenaPlateau.position.y = 1.02;
  arenaGroup.add(arenaPlateau);

  const arenaTopY = 1.65;

  // Stepped circular ancient stone arena
  const arenaRingMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.ruinTrim,
    map: textures.ruinStone.map,
    bumpMap: textures.ruinStone.bumpMap,
    bumpScale: 0.16,
    roughness: 0.88,
  });
  const arenaDarkStoneMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cliffShadow,
    map: textures.stone.map,
    bumpMap: textures.stone.bumpMap,
    bumpScale: 0.18,
    roughness: 0.9,
  });

  const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.35, 48), arenaDarkStoneMat);
  ring1.position.set(0, arenaTopY + 0.17, 0);
  ring1.receiveShadow = true;
  ring1.castShadow = true;
  const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.85, 0.32, 48), arenaRingMat);
  ring2.position.set(0, arenaTopY + 0.45, 0);
  ring2.receiveShadow = true;
  ring2.castShadow = true;
  const dais = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.55, 0.25, 48),
    new THREE.MeshStandardMaterial({
      color: DIORAMA_PALETTE.cliffHighlight,
      map: textures.ruinStone.map,
      bumpMap: textures.ruinStone.bumpMap,
      bumpScale: 0.12,
      roughness: 0.78,
    }),
  );
  dais.position.set(0, arenaTopY + 0.7, 0);
  dais.receiveShadow = true;
  arenaGroup.add(ring1, ring2, dais);

  // Moss-covered stone ruins around the arena
  const ruinAngles = [0.3, 1.4, 2.7, 3.8, 5.1];
  ruinAngles.forEach((angle, idx) => {
    const r = 4.2;
    const rx = Math.cos(angle) * r;
    const rz = Math.sin(angle) * r;
    const height = idx % 2 === 0 ? 1.65 : 1.05;
    const ruin = new THREE.Mesh(new THREE.BoxGeometry(0.55, height, 0.55), arenaRingMat);
    ruin.position.set(rx, arenaTopY + height * 0.5, rz);
    ruin.rotation.y = angle;
    ruin.castShadow = true;
    ruin.receiveShadow = true;
    arenaGroup.add(ruin);

    // Moss cap on ruin
    const moss = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.14, 0.6),
      new THREE.MeshStandardMaterial({
        color: DIORAMA_PALETTE.arenaMoss,
        map: textures.moss.map,
        bumpMap: textures.moss.bumpMap,
        bumpScale: 0.12,
        roughness: 0.9,
      }),
    );
    moss.position.set(rx, arenaTopY + height + 0.05, rz);
    moss.rotation.y = angle;
    arenaGroup.add(moss);
  });

  // 3 Annual Competition Trail Waystones (2027 / 2028 / 2029)
  const waystoneAngles = [-2.2, -0.9, 0.5];
  waystoneAngles.forEach((angle, idx) => {
    const dist = 5.4;
    const wx = Math.cos(angle) * dist;
    const wz = Math.sin(angle) * dist;
    const waystone = new THREE.Group();
    waystone.position.set(wx, arenaTopY, wz);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.3 + idx * 0.15, 0.35), arenaRingMat);
    slab.position.y = (1.3 + idx * 0.15) * 0.5;
    slab.castShadow = true;
    const rune = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({
        color: DIORAMA_PALETTE.flowerMote,
        emissive: DIORAMA_PALETTE.birdTrail,
        emissiveIntensity: 0.45,
        flatShading: true,
      }),
    );
    rune.position.y = 1.45 + idx * 0.15;
    waystone.add(slab, rune);
    arenaGroup.add(waystone);
  });

  // Dense primordial forest trees
  const arenaTreeAngles = [0.1, 0.85, 1.75, 2.35, 3.1, 3.6, 4.4, 4.95, 5.7, 6.0];
  arenaTreeAngles.forEach((a, i) => {
    const dist = 5.7 + (i % 2) * 1.1;
    const scale = 1.05 + (i % 3) * 0.25;
    const tree = createLowPolyTree(
      Math.cos(a) * dist,
      arenaTopY,
      Math.sin(a) * dist,
      scale,
      i % 2 === 0 ? DIORAMA_PALETTE.canopyShadow : DIORAMA_PALETTE.grassDeep,
      3,
      textures.bark,
    );
    arenaGroup.add(tree);
    swayingTrees.push({ group: tree, phase: i * 0.75 + 1.2, speed: 1.0 + (i % 4) * 0.18 });
  });

  const arenaHit = createHitSphere(9.0, { islandId: 'arena' });
  arenaHit.position.set(0, 1.8, 0);
  arenaGroup.add(arenaHit);

  // ==================== 5. CLOUD KINGDOM (VƯƠNG QUỐC TRÊN MÂY) ====================
  const cloudGroup = new THREE.Group();
  cloudGroup.position.copy(islandAnchors.cloud);
  worldRoot.add(cloudGroup);

  // Lower tier: Cloud Engineering (offset left & lower)
  const lowerCloudTier = new THREE.Group();
  lowerCloudTier.position.set(-2.8, -0.6, 1.2);
  cloudGroup.add(lowerCloudTier);

  const lowerRockGeo = new THREE.ConeGeometry(4.6, 3.2, 48);
  lowerRockGeo.rotateX(Math.PI);
  const cloudRockMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cliffMid,
    map: textures.stone.map,
    bumpMap: textures.stone.bumpMap,
    bumpScale: 0.18,
    roughness: 0.88,
  });
  if (rimUniforms) {
    applyFresnelRimLight(cloudRockMat, rimUniforms, 0.36);
  }
  const lowerRock = new THREE.Mesh(lowerRockGeo, cloudRockMat);
  lowerRock.position.y = -1.6;
  lowerRock.castShadow = true;
  lowerCloudTier.add(lowerRock);

  const lowerGrassMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.grassSunlit,
    map: textures.moss.map,
    bumpMap: textures.moss.bumpMap,
    bumpScale: 0.14,
    roughness: 0.86,
  });
  if (rimUniforms) {
    applyFresnelRimLight(lowerGrassMat, rimUniforms, 0.36);
  }
  const lowerGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(4.7, 4.4, 0.45, 48),
    lowerGrassMat,
  );
  lowerGrass.position.y = 0.2;
  lowerGrass.receiveShadow = true;
  lowerGrass.castShadow = true;
  lowerCloudTier.add(lowerGrass);

  // Upper tier: DevOps (offset right & higher)
  const upperCloudTier = new THREE.Group();
  upperCloudTier.position.set(3.2, 2.5, -1.2);
  cloudGroup.add(upperCloudTier);

  const upperRockGeo = new THREE.ConeGeometry(4.2, 3.4, 48);
  upperRockGeo.rotateX(Math.PI);
  const upperRock = new THREE.Mesh(upperRockGeo, cloudRockMat);
  upperRock.position.y = -1.7;
  upperRock.castShadow = true;
  upperCloudTier.add(upperRock);

  const upperGrassMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.grassMid,
    map: textures.moss.map,
    bumpMap: textures.moss.bumpMap,
    bumpScale: 0.14,
    roughness: 0.86,
  });
  if (rimUniforms) {
    applyFresnelRimLight(upperGrassMat, rimUniforms, 0.36);
  }
  const upperGrass = new THREE.Mesh(
    new THREE.CylinderGeometry(4.3, 4.0, 0.45, 48),
    upperGrassMat,
  );
  upperGrass.position.y = 0.2;
  upperGrass.receiveShadow = true;
  upperGrass.castShadow = true;
  upperCloudTier.add(upperGrass);

  // Cloud Observatory & Server Towers
  const towerMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cloudLit,
    roughness: 0.55,
    flatShading: false,
  });
  const glowTealMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.aiConduitGlow,
    emissive: DIORAMA_PALETTE.birdTrail,
    emissiveIntensity: 0.42,
    roughness: 0.38,
    flatShading: false,
  });

  // Lower tier server cluster
  [-1.2, 0.8].forEach((tx, idx) => {
    const h = 1.8 + idx * 0.6;
    const srv = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, h, 8), towerMat);
    srv.position.set(tx, 0.4 + h * 0.5, -0.8 + idx * 0.5);
    srv.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 6, 16), glowTealMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(tx, 0.4 + h * 0.72, -0.8 + idx * 0.5);
    lowerCloudTier.add(srv, ring);
  });

  // Upper tier observatory dome
  const obsTower = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 2.1, 10), towerMat);
  obsTower.position.set(0.3, 1.45, -0.3);
  obsTower.castShadow = true;
  const obsDome = new THREE.Mesh(new THREE.SphereGeometry(0.92, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), glowTealMat);
  obsDome.position.set(0.3, 2.5, -0.3);
  upperCloudTier.add(obsTower, obsDome);

  // Sky-bridge connecting lower Cloud Eng and upper DevOps tiers
  const skyBridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.2, -0.2, 0.6),
    new THREE.Vector3(0.2, 1.25, 0.0),
    new THREE.Vector3(1.6, 2.75, -0.7),
  ]);
  const skyBridgeGeo = new THREE.TubeGeometry(skyBridgeCurve, 16, 0.24, 6, false);
  const skyBridgeMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.ruinTrim,
    map: textures.ruinStone.map,
    bumpMap: textures.ruinStone.bumpMap,
    bumpScale: 0.12,
    roughness: 0.78,
  });
  const skyBridge = new THREE.Mesh(skyBridgeGeo, skyBridgeMat);
  skyBridge.castShadow = true;
  cloudGroup.add(skyBridge);

  // Volumetric Cloud Puffs
  const cloudPuffs: Array<{ mesh: THREE.Group; baseY: number; speed: number; phase: number }> = [];
  const puffMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cloudLit,
    emissive: DIORAMA_PALETTE.cloudMid,
    emissiveIntensity: 0.16,
    roughness: 0.88,
    flatShading: false,
  });
  if (rimUniforms) {
    applyFresnelRimLight(puffMat, rimUniforms, 0.55);
  }
  const puffPositions: Array<[number, number, number, number]> = [
    [-5.8, -1.8, 2.6, 1.1],
    [0.2, -1.5, 3.8, 0.95],
    [5.8, 1.2, 0.8, 1.2],
    [1.0, 3.1, -4.4, 1.0],
    [-4.5, 0.8, -2.5, 0.9],
  ];
  puffPositions.forEach(([px, py, pz, sc], idx) => {
    const puff = new THREE.Group();
    puff.position.set(px, py, pz);
    const spheres: Array<[number, number, number, number]> = [
      [0, 0, 0, 0.95 * sc],
      [-0.75 * sc, -0.1 * sc, 0.1 * sc, 0.72 * sc],
      [0.78 * sc, -0.12 * sc, -0.1 * sc, 0.68 * sc],
      [0.1 * sc, 0.35 * sc, 0.15 * sc, 0.62 * sc],
    ];
    spheres.forEach(([sx, sy, sz, r]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), puffMat);
      m.position.set(sx, sy, sz);
      m.castShadow = true;
      puff.add(m);
    });
    cloudGroup.add(puff);
    cloudPuffs.push({ mesh: puff, baseY: py, speed: 0.7 + idx * 0.15, phase: idx * 1.3 });
  });

  // Animated Cascading Waterfall Ribbon + Mist Particles
  const waterfallCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.0, -0.4, 4.8),
    new THREE.Vector3(-3.3, -2.8, 5.7),
    new THREE.Vector3(-3.4, -6.8, 6.2),
  ]);
  const waterfallGeo = new THREE.TubeGeometry(waterfallCurve, 18, 0.36, 6, false);
  const waterfallMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.waterfall,
    emissive: DIORAMA_PALETTE.sunHalo,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.86,
    roughness: 0.25,
    flatShading: false,
  });
  const waterfallMesh = new THREE.Mesh(waterfallGeo, waterfallMat);
  cloudGroup.add(waterfallMesh);

  const mistParticles: Array<{ mesh: THREE.Mesh; basePos: THREE.Vector3; phase: number }> = [];
  const mistMat = new THREE.MeshBasicMaterial({
    color: DIORAMA_PALETTE.waterfallFoam,
    transparent: true,
    opacity: 0.65,
  });
  for (let i = 0; i < 8; i += 1) {
    const mist = new THREE.Mesh(new THREE.SphereGeometry(0.26 + (i % 3) * 0.1, 6, 6), mistMat);
    const angle = (i / 8) * Math.PI * 2;
    const basePos = new THREE.Vector3(-3.4 + Math.cos(angle) * 0.7, -6.5, 6.2 + Math.sin(angle) * 0.7);
    mist.position.copy(basePos);
    cloudGroup.add(mist);
    mistParticles.push({ mesh: mist, basePos, phase: i * 0.8 });
  }

  const cloudHit = createHitSphere(8.8, { islandId: 'cloud' });
  cloudHit.position.set(0.2, 1.0, 0);
  cloudGroup.add(cloudHit);

  // ==================== 6. AI FRONTIER (MIỀN BIÊN GIỚI AI) ====================
  const aiGroup = new THREE.Group();
  aiGroup.position.copy(islandAnchors['ai-frontier']);
  worldRoot.add(aiGroup);

  const aiLowerShape = createOrganicShape([9.0, 8.2, 9.2, 8.6, 8.0, 9.1, 8.3, 8.5], 1.15, 0.95);
  const aiLower = createExtrudedLayer(
    aiLowerShape,
    1.5,
    0.25,
    DIORAMA_PALETTE.cliffShadow,
    0.92,
    textures.stone,
    0.24,
    rimUniforms,
  );
  aiLower.position.y = -1.6;
  aiGroup.add(aiLower);

  const aiStoneShape = createOrganicShape([8.4, 7.8, 8.6, 8.0, 7.5, 8.4, 7.8, 8.0], 1.12, 0.92);
  const aiStone = createExtrudedLayer(
    aiStoneShape,
    0.9,
    0.2,
    DIORAMA_PALETTE.cliffMid,
    0.88,
    textures.stone,
    0.2,
    rimUniforms,
  );
  aiStone.position.y = -0.05;
  aiGroup.add(aiStone);

  const aiTopShape = createOrganicShape([7.8, 7.3, 8.0, 7.5, 7.0, 7.9, 7.3, 7.5], 1.08, 0.88);
  const aiTop = createExtrudedLayer(
    aiTopShape,
    0.45,
    0.18,
    DIORAMA_PALETTE.grassSunlit,
    0.88,
    textures.moss,
    0.16,
    rimUniforms,
  );
  aiTop.position.y = 0.88;
  aiGroup.add(aiTop);

  const aiTopY = 1.45;

  // Sculpted Snowy Mountain Peaks
  const rockSlopeMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cliffShadow,
    map: textures.stone.map,
    bumpMap: textures.stone.bumpMap,
    bumpScale: 0.2,
    roughness: 0.88,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.aiSnowCap,
    roughness: 0.6,
    flatShading: true,
  });
  if (rimUniforms) {
    applyFresnelRimLight(rockSlopeMat, rimUniforms, 0.36);
    applyFresnelRimLight(snowCapMat, rimUniforms, 0.48);
  }

  const peaks: Array<[number, number, number, number]> = [
    [2.6, -2.2, 3.6, 6.2], // Highest Graduation Peak
    [-2.4, -3.0, 2.8, 4.4],
    [4.4, 1.6, 2.5, 3.8],
  ];
  peaks.forEach(([px, pz, rad, h]) => {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 24), rockSlopeMat);
    peak.position.set(px, aiTopY + h * 0.5 - 0.1, pz);
    peak.castShadow = true;
    peak.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.46, h * 0.42, 24), snowCapMat);
    cap.position.set(px, aiTopY + h * 0.8 - 0.05, pz);
    cap.castShadow = true;
    aiGroup.add(peak, cap);
  });

  // Elevated GPU & AI Research Towers
  const gpuTowerPositions: Array<[number, number, number]> = [
    [-3.6, 0.8, 2.8],
    [-1.4, 2.6, 2.2],
    [0.8, 3.1, 2.5],
  ];
  gpuTowerPositions.forEach(([tx, tz, th]) => {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.1, th, 1.1), towerMat);
    tower.position.set(tx, aiTopY + th * 0.5, tz);
    tower.castShadow = true;
    tower.receiveShadow = true;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 1.16), glowTealMat);
    strip.position.set(tx, aiTopY + th * 0.78, tz);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.65, 6), glowTealMat);
    spire.position.set(tx, aiTopY + th + 0.3, tz);
    aiGroup.add(tower, strip, spire);
  });

  // Luminous sage/teal data conduit tubes + animated pulse spheres
  const conduitCurve1 = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.6, aiTopY + 1.8, 0.8),
    new THREE.Vector3(-1.4, aiTopY + 2.4, 2.6),
    new THREE.Vector3(0.8, aiTopY + 2.2, 3.1),
    new THREE.Vector3(2.6, aiTopY + 5.8, -2.2),
  ]);
  const conduitMesh1 = new THREE.Mesh(
    new THREE.TubeGeometry(conduitCurve1, 28, 0.09, 6, false),
    glowTealMat,
  );
  aiGroup.add(conduitMesh1);

  const conduitPulses: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }> = [];
  for (let i = 0; i < 3; i += 1) {
    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: DIORAMA_PALETTE.sunCore }),
    );
    aiGroup.add(pulse);
    conduitPulses.push({ mesh: pulse, curve: conduitCurve1, offset: i / 3 });
  }

  // Tốt nghiệp PTIT · 15/09/2029 Summit Light Pillar (structure built by StructureFactory)
  const gradLocalPos = new THREE.Vector3(2.6, aiTopY + 6.1, -2.2);

  // Prominent Sky-style Ascension Light Pillar on Tốt nghiệp PTIT 15/09/2029 summit
  const gradPillarMat = createLightPillarMaterial(DIORAMA_PALETTE.sunCore, 1.55);
  pillarMaterials.push(gradPillarMat);
  const gradPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.42, 16.0, 18, 1, true),
    gradPillarMat,
  );
  gradPillar.position.set(gradLocalPos.x, gradLocalPos.y + 8.1, gradLocalPos.z);
  aiGroup.add(gradPillar);

  const graduationAnchor = new THREE.Vector3(
    islandAnchors['ai-frontier'].x + gradLocalPos.x,
    islandAnchors['ai-frontier'].y + gradLocalPos.y + 2.75,
    islandAnchors['ai-frontier'].z + gradLocalPos.z,
  );

  const aiHit = createHitSphere(9.4, { islandId: 'ai-frontier' });
  aiHit.position.set(0, 2.2, 0);
  aiGroup.add(aiHit);

  // ==================== 7. PHYSICAL 3D BRIDGES ====================
  const timberMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.barkWarm,
    map: textures.bark.map,
    bumpMap: textures.bark.bumpMap,
    bumpScale: 0.12,
    roughness: 0.88,
  });

  // 7a. Timber/stone arch bridge (foundation -> arena)
  const fToACurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-8.2, 1.4, 11.5),
    new THREE.Vector3(0, 2.6, 12.2),
    new THREE.Vector3(8.2, 2.1, 12.0),
  ]);
  for (let i = 0; i <= 14; i += 1) {
    const t = i / 14;
    const pt = fToACurve.getPoint(t);
    const tangent = fToACurve.getTangent(t);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 1.5), timberMat);
    plank.position.copy(pt);
    plank.lookAt(pt.clone().add(tangent));
    plank.rotateY(Math.PI / 2);
    plank.castShadow = true;
    plank.receiveShadow = true;
    worldRoot.add(plank);
  }

  // 7b. Floating cloud stepping stones (foundation -> cloud)
  const fToCCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-14.5, 1.8, 3.2),
    new THREE.Vector3(-11.8, 3.4, -2.5),
    new THREE.Vector3(-9.2, 4.9, -7.8),
    new THREE.Vector3(-7.0, 5.7, -11.0),
  ]);
  for (let i = 0; i < 6; i += 1) {
    const t = (i + 0.5) / 6;
    const pt = fToCCurve.getPoint(t);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.72, 0.38, 24), stoneMat);
    stone.position.copy(pt);
    stone.castShadow = true;
    stone.receiveShadow = true;
    worldRoot.add(stone);
  }

  // 7c. Sea stepping path (foundation -> ai-frontier)
  const fToAiCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-9.0, 0.2, 6.0),
    new THREE.Vector3(-1.0, 0.05, 1.2),
    new THREE.Vector3(6.5, 0.15, -3.5),
    new THREE.Vector3(12.2, 0.9, -7.8),
  ]);
  for (let i = 0; i < 8; i += 1) {
    const t = (i + 0.4) / 8;
    const pt = fToAiCurve.getPoint(t);
    const islet = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.45, 24), stoneMat);
    islet.position.copy(pt);
    islet.receiveShadow = true;
    islet.castShadow = true;
    worldRoot.add(islet);
  }

  // 7d. High-altitude sky bridge (cloud -> ai-frontier)
  const cToAiCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.8, 8.6, -13.5),
    new THREE.Vector3(7.5, 7.6, -13.2),
    new THREE.Vector3(12.8, 4.8, -13.0),
  ]);
  const cToAiBridge = new THREE.Mesh(
    new THREE.TubeGeometry(cToAiCurve, 20, 0.22, 6, false),
    skyBridgeMat,
  );
  cToAiBridge.castShadow = true;
  worldRoot.add(cToAiBridge);

  // ==================== 8. 1-1 MILESTONE STRUCTURES & STEPPING-STONE TRAILS ====================
  const milestonePins: MilestonePinEntry[] = [];
  const structures = new Map<string, BuiltStructure>();
  const anchorsByIsland: Record<IslandId, MilestoneSpatialAnchor[]> = {
    foundation: [],
    arena: [],
    cloud: [],
    'ai-frontier': [],
  };

  milestones.forEach((milestone) => {
    const anchor = resolveMilestoneAnchor(milestone, milestones);
    anchorsByIsland[anchor.islandId].push(anchor);

    const built = buildStructureForMilestone(milestone, anchor, textures, rimUniforms);
    worldRoot.add(built.group);
    structures.set(milestone.id, built);

    if (milestone.isMajor && milestone.id !== 'ptit-graduation-2029') {
      const majorColor =
        milestone.status === 'Upcoming'
          ? DIORAMA_PALETTE.pillarSage
          : DIORAMA_PALETTE.pillarMajor;
      const pillarMat = createLightPillarMaterial(majorColor, 1.15);
      pillarMaterials.push(pillarMat);
      const pillarMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.22, 7.2, 14, 1, true),
        pillarMat,
      );
      pillarMesh.position.y = 4.6;
      built.group.add(pillarMesh);
    }

    milestonePins.push({
      id: milestone.id,
      milestone,
      islandId: anchor.islandId,
      worldPos: built.labelPos.clone(),
      hitMesh: built.hitMesh,
    });
  });

  // Build 3D stepping-stone trails along each island's ordered milestone anchors
  const steppingStoneGeo = new THREE.CylinderGeometry(0.26, 0.32, 0.09, 16);
  const steppingStoneMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.stone.map,
    bumpMap: textures.stone.bumpMap,
    bumpScale: 0.08,
    roughness: 0.88,
  });
  const baseStoneColor = new THREE.Color(DIORAMA_PALETTE.cliffHighlight);
  const steppingStones: SteppingStoneGroup[] = [];
  const dummy = new THREE.Object3D();

  (Object.keys(anchorsByIsland) as IslandId[]).forEach((islandId) => {
    const ordered = [...anchorsByIsland[islandId]].sort(
      (a, b) => a.orderOnTrail - b.orderOnTrail,
    );
    if (ordered.length < 2) return;

    const curvePoints = ordered.map((a) => {
      const pt = anchorTo3D(a);
      return new THREE.Vector3(pt.x, pt.y, pt.z);
    });
    const curve = new THREE.CatmullRomCurve3(curvePoints);
    const length = curve.getLength();
    if (length <= 0.5) return;

    const stoneCount = Math.max(6, Math.min(54, Math.round(length / 1.1)));
    const instancedStones = new THREE.InstancedMesh(
      steppingStoneGeo,
      steppingStoneMat,
      stoneCount,
    );
    instancedStones.receiveShadow = true;
    instancedStones.castShadow = true;
    const stonePositions: THREE.Vector3[] = [];

    for (let i = 0; i < stoneCount; i += 1) {
      const t = stoneCount === 1 ? 0.5 : i / (stoneCount - 1);
      const pt = curve.getPointAt(t);
      const { groundY } = resolveGroundHeight(islandId, pt.x, pt.z, pt.y);
      dummy.position.set(pt.x, groundY + 0.04, pt.z);
      dummy.rotation.set(0, (i * 1.37) % (Math.PI * 2), 0);
      const scaleXZ = 0.85 + ((i * 29) % 10) * 0.03;
      dummy.scale.set(scaleXZ, 1, scaleXZ * 0.9);
      dummy.updateMatrix();
      instancedStones.setMatrixAt(i, dummy.matrix);
      instancedStones.setColorAt(i, baseStoneColor);
      stonePositions.push(new THREE.Vector3(pt.x, groundY + 0.04, pt.z));
    }
    instancedStones.instanceMatrix.needsUpdate = true;
    if (instancedStones.instanceColor) {
      instancedStones.instanceColor.needsUpdate = true;
    }
    steppingStones.push({ islandId, mesh: instancedStones, positions: stonePositions });
    worldRoot.add(instancedStones);
  });

  // ==================== 8b. GLOWING STONE PATH LANTERNS ====================
  const lanternPlacements: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (let sIdx = 0; sIdx < steppingStones.length; sIdx += 1) {
    const group = steppingStones[sIdx];
    const pts = group.positions;
    let sideToggle = 0;
    for (let i = 2; i < pts.length - 1; i += 4) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const tz = next.z - prev.z;
      const tLen = Math.hypot(tx, tz) || 1;
      const nx = -tz / tLen;
      const nz = tx / tLen;
      const side = sideToggle % 2 === 0 ? 1 : -1;
      sideToggle += 1;

      const lx = pts[i].x + nx * 0.52 * side;
      const lz = pts[i].z + nz * 0.52 * side;
      const { groundY, isWater } = resolveGroundHeight(group.islandId, lx, lz, pts[i].y);
      if (!isWater) {
        lanternPlacements.push({
          x: lx,
          y: groundY,
          z: lz,
          yaw: Math.atan2(tx, tz),
        });
      }
    }
  }

  if (lanternPlacements.length > 0) {
    const lanternPostGeo = new THREE.CylinderGeometry(0.075, 0.115, 0.44, 6);
    const lanternPostMat = new THREE.MeshStandardMaterial({
      color: DIORAMA_PALETTE.cliffMid,
      roughness: 0.86,
      flatShading: true,
    });
    if (rimUniforms) {
      applyFresnelRimLight(lanternPostMat, rimUniforms, 0.36);
    }
    const lanternCoreGeo = new THREE.OctahedronGeometry(0.085, 0);
    const lanternCoreMat = new THREE.MeshStandardMaterial({
      color: '#FFF8E7',
      emissive: '#FFE89E',
      emissiveIntensity: 1.5,
      roughness: 0.22,
    });

    const lanternPostsInstanced = new THREE.InstancedMesh(
      lanternPostGeo,
      lanternPostMat,
      lanternPlacements.length,
    );
    lanternPostsInstanced.castShadow = true;
    lanternPostsInstanced.receiveShadow = true;

    const lanternCoresInstanced = new THREE.InstancedMesh(
      lanternCoreGeo,
      lanternCoreMat,
      lanternPlacements.length,
    );

    for (let i = 0; i < lanternPlacements.length; i += 1) {
      const lp = lanternPlacements[i];
      dummy.position.set(lp.x, lp.y + 0.22, lp.z);
      dummy.rotation.set(0, lp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lanternPostsInstanced.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lp.x, lp.y + 0.48, lp.z);
      dummy.rotation.set(0, lp.yaw + Math.PI * 0.25, 0);
      dummy.scale.set(0.95, 1.15, 0.95);
      dummy.updateMatrix();
      lanternCoresInstanced.setMatrixAt(i, dummy.matrix);
    }
    lanternPostsInstanced.instanceMatrix.needsUpdate = true;
    lanternCoresInstanced.instanceMatrix.needsUpdate = true;
    worldRoot.add(lanternPostsInstanced, lanternCoresInstanced);
  }

  // ==================== 8b-2. ISLAND-TO-ISLAND TELEPORT PORTALS ====================
  const portalSpecs: Array<{
    fromIsland: IslandId;
    toIsland: IslandId;
    localX: number;
    localY: number;
    localZ: number;
  }> = [
    // Foundation -> Arena, Cloud, AI Frontier
    { fromIsland: 'foundation', toIsland: 'arena', localX: 6.4, localY: foundTopY, localZ: 0.8 },
    { fromIsland: 'foundation', toIsland: 'cloud', localX: 1.8, localY: foundTopY, localZ: -5.6 },
    { fromIsland: 'foundation', toIsland: 'ai-frontier', localX: 5.4, localY: foundTopY, localZ: -4.4 },
    // Arena -> Foundation, Cloud
    { fromIsland: 'arena', toIsland: 'foundation', localX: -6.2, localY: arenaTopY, localZ: 0.4 },
    { fromIsland: 'arena', toIsland: 'cloud', localX: -4.8, localY: arenaTopY, localZ: -4.6 },
    // Cloud -> Foundation, AI Frontier
    { fromIsland: 'cloud', toIsland: 'foundation', localX: -5.4, localY: -0.175, localZ: 4.0 },
    { fromIsland: 'cloud', toIsland: 'ai-frontier', localX: 6.2, localY: 2.925, localZ: -1.6 },
    // AI Frontier -> Cloud, Foundation
    { fromIsland: 'ai-frontier', toIsland: 'cloud', localX: -6.2, localY: aiTopY, localZ: -0.6 },
    { fromIsland: 'ai-frontier', toIsland: 'foundation', localX: -4.4, localY: aiTopY, localZ: 4.8 },
  ];

  const portalStoneMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cliffHighlight,
    map: textures.ruinStone.map,
    bumpMap: textures.ruinStone.bumpMap,
    bumpScale: 0.14,
    roughness: 0.82,
    flatShading: false,
  });
  const portalDarkStoneMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cliffMid,
    map: textures.stone.map,
    bumpMap: textures.stone.bumpMap,
    bumpScale: 0.12,
    roughness: 0.88,
    flatShading: false,
  });
  if (rimUniforms) {
    applyFresnelRimLight(portalStoneMat, rimUniforms, 0.4);
    applyFresnelRimLight(portalDarkStoneMat, rimUniforms, 0.36);
  }

  const teleportPortals: TeleportPortal[] = [];
  const portalVortexMaterials: THREE.ShaderMaterial[] = [];
  const portalKeystones: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];

  portalSpecs.forEach((spec, idx) => {
    const fromCenter = islandAnchors[spec.fromIsland];
    const toCenter = islandAnchors[spec.toIsland];
    const worldPos = new THREE.Vector3(
      fromCenter.x + spec.localX,
      fromCenter.y + spec.localY,
      fromCenter.z + spec.localZ,
    );

    // Orient archway to face toward the island center (so traveler approaches the front)
    const toIslandCenterX = fromCenter.x - worldPos.x;
    const toIslandCenterZ = fromCenter.z - worldPos.z;
    const facingYaw = Math.atan2(toIslandCenterX, toIslandCenterZ);

    const portalGroup = new THREE.Group();
    portalGroup.position.copy(worldPos);
    portalGroup.rotation.y = facingYaw;
    worldRoot.add(portalGroup);

    // Stepped stone dais
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.06, 0.14, 16), portalDarkStoneMat);
    dais.position.y = 0.07;
    dais.castShadow = true;
    dais.receiveShadow = true;
    portalGroup.add(dais);

    // Sculpted twin stone pillars + arch ring
    [-0.58, 0.58].forEach((px) => {
      const pBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.14, 12), portalDarkStoneMat);
      pBase.position.set(px, 0.21, 0);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.24, 12), portalStoneMat);
      pillar.position.set(px, 0.88, 0);
      pillar.castShadow = true;
      portalGroup.add(pBase, pillar);
    });

    const archMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.12, 12, 24, Math.PI),
      portalStoneMat,
    );
    archMesh.position.y = 1.48;
    archMesh.castShadow = true;
    portalGroup.add(archMesh);

    // Floating rune keystone above arch
    const keystoneMat = new THREE.MeshStandardMaterial({
      color: '#6EE7B7',
      emissive: '#FFE89E',
      emissiveIntensity: 0.55,
      roughness: 0.25,
      flatShading: false,
    });
    const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), keystoneMat);
    keystone.position.y = 2.24;
    portalGroup.add(keystone);
    portalKeystones.push({ mesh: keystone, baseY: 2.24, phase: idx * 0.9 });

    // Glowing swirling energy vortex disc inside arch
    const vortexMat = createPortalVortexMaterial();
    portalVortexMaterials.push(vortexMat);
    const vortexDisc = new THREE.Mesh(new THREE.CircleGeometry(0.56, 28), vortexMat);
    vortexDisc.position.y = 1.15;
    vortexDisc.scale.set(0.95, 1.38, 1);
    portalGroup.add(vortexDisc);

    // Raycast hit sphere
    const hitMesh = createHitSphere(1.05, {
      teleportToIsland: spec.toIsland,
      portalId: `portal-${spec.fromIsland}-to-${spec.toIsland}`,
    });
    hitMesh.position.y = 1.15;
    portalGroup.add(hitMesh);

    const frontPos = new THREE.Vector3(
      worldPos.x + Math.sin(facingYaw) * 1.45,
      worldPos.y,
      worldPos.z + Math.cos(facingYaw) * 1.45,
    );
    const labelPos = new THREE.Vector3(worldPos.x, worldPos.y + 2.65, worldPos.z);

    // Subtle directional hint toward destination island
    void toCenter;

    teleportPortals.push({
      id: `portal-${spec.fromIsland}-to-${spec.toIsland}`,
      fromIsland: spec.fromIsland,
      toIsland: spec.toIsland,
      worldPos,
      frontPos,
      labelPos,
      hitMesh,
      interactRadius: 2.25,
      setGlow: (intensity: number) => {
        const clamped = THREE.MathUtils.clamp(intensity, 0, 2.2);
        vortexMat.uniforms.uGlow.value = clamped;
        keystoneMat.emissiveIntensity = 0.55 + clamped * 0.95;
      },
    });
  });

  // ==================== 8c. WIND-SWAYING MEADOW GRASS (~280 TUFTS) ====================
  const windGrassGeo = createGrassTuftGeometry();
  const windGrassMat = createWindGrassMaterial(rimUniforms, 0.34);
  const grassQuota: Array<{ islandId: IslandId; count: number }> = [
    { islandId: 'foundation', count: 80 },
    { islandId: 'arena', count: 80 },
    { islandId: 'cloud', count: 60 },
    { islandId: 'ai-frontier', count: 60 },
  ];
  const grassPlacements: Array<{ x: number; y: number; z: number; yaw: number; scale: number; tint: number }> = [];
  const GOLDEN_ANGLE = 2.399963229728653;

  for (let q = 0; q < grassQuota.length; q += 1) {
    const { islandId, count } = grassQuota[q];
    const topo = ISLAND_TOPOLOGY[islandId];
    const islandAnchorsList = anchorsByIsland[islandId].map((a) => anchorTo3D(a));

    for (let i = 0; i < count; i += 1) {
      const platform = topo.platforms[i % topo.platforms.length];
      const rNorm = Math.sqrt((i + 0.5) / count);
      const theta = i * GOLDEN_ANGLE + q * 1.1;
      const rx = platform.radius * (platform.scaleX ?? 1) * 0.82;
      const rz = platform.radius * (platform.scaleZ ?? 1) * 0.82;
      const wx = topo.center3D.x + platform.centerOffset.x + Math.cos(theta) * rNorm * rx;
      const wz = topo.center3D.z + platform.centerOffset.z + Math.sin(theta) * rNorm * rz;
      const preferredY = topo.center3D.y + platform.centerOffset.y + 0.25;

      const { groundY, isWater } = resolveGroundHeight(islandId, wx, wz, preferredY);
      if (isWater) continue;

      let nearStructure = false;
      for (let a = 0; a < islandAnchorsList.length; a += 1) {
        const ap = islandAnchorsList[a];
        const dx = wx - ap.x;
        const dz = wz - ap.z;
        if (dx * dx + dz * dz < 1.35 * 1.35) {
          nearStructure = true;
          break;
        }
      }
      if (nearStructure) continue;

      grassPlacements.push({
        x: wx,
        y: groundY,
        z: wz,
        yaw: (theta * 1.7) % (Math.PI * 2),
        scale: 0.78 + ((i * 17) % 11) * 0.045,
        tint: ((i * 23 + q * 7) % 100) / 100,
      });
    }
  }

  if (grassPlacements.length > 0) {
    const grassInstanced = new THREE.InstancedMesh(
      windGrassGeo,
      windGrassMat,
      grassPlacements.length,
    );
    grassInstanced.receiveShadow = true;
    const grassDeepCol = new THREE.Color(DIORAMA_PALETTE.grassDeep);
    const grassMidCol = new THREE.Color(DIORAMA_PALETTE.grassMid);
    const grassSunCol = new THREE.Color(DIORAMA_PALETTE.grassSunlit);
    const tmpGrassCol = new THREE.Color();

    for (let i = 0; i < grassPlacements.length; i += 1) {
      const gp = grassPlacements[i];
      dummy.position.set(gp.x, gp.y - 0.015, gp.z);
      dummy.rotation.set(0, gp.yaw, 0);
      dummy.scale.set(gp.scale, gp.scale * (0.9 + gp.tint * 0.28), gp.scale);
      dummy.updateMatrix();
      grassInstanced.setMatrixAt(i, dummy.matrix);

      if (gp.tint < 0.35) {
        tmpGrassCol.copy(grassDeepCol).lerp(grassMidCol, gp.tint / 0.35);
      } else {
        tmpGrassCol.copy(grassMidCol).lerp(grassSunCol, (gp.tint - 0.35) / 0.65);
      }
      grassInstanced.setColorAt(i, tmpGrassCol);
    }
    grassInstanced.instanceMatrix.needsUpdate = true;
    if (grassInstanced.instanceColor) {
      grassInstanced.instanceColor.needsUpdate = true;
    }
    worldRoot.add(grassInstanced);
  }

  // ==================== 9. "BẠN ĐANG Ở ĐÂY" BEACON ====================
  const travelerState = computeWorldTravelerState(milestones);
  const currentBeaconPos = new THREE.Vector3();

  if (travelerState.graduationCompleted) {
    currentBeaconPos.copy(graduationAnchor);
  } else {
    const anchor = islandAnchors[travelerState.currentIslandId];
    currentBeaconPos.set(anchor.x, anchor.y + 3.4, anchor.z);
  }

  const beaconGroup = new THREE.Group();
  beaconGroup.position.copy(currentBeaconPos);
  const beaconDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({
      color: DIORAMA_PALETTE.beaconGold,
      emissive: DIORAMA_PALETTE.beaconGold,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      flatShading: true,
    }),
  );
  const beaconRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.06, 8, 24),
    new THREE.MeshBasicMaterial({ color: DIORAMA_PALETTE.beaconCore }),
  );
  beaconRing.rotation.x = Math.PI / 2;
  const beaconPillarMat = createLightPillarMaterial(DIORAMA_PALETTE.sunCore, 1.38);
  pillarMaterials.push(beaconPillarMat);
  const beaconPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.54, 0.26, 9.5, 16, 1, true),
    beaconPillarMat,
  );
  beaconPillar.position.y = 4.6;
  beaconGroup.add(beaconDiamond, beaconRing, beaconPillar);
  worldRoot.add(beaconGroup);

  // ==================== 9b. DRIFTING GOLDEN LIGHT-MOTES / FIREFLIES ====================
  const moteCount = 480;
  const motePositions = new Float32Array(moteCount * 3);
  const motePhases = new Float32Array(moteCount);
  const moteScales = new Float32Array(moteCount);
  const moteColorMix = new Float32Array(moteCount);

  const moteZones: Array<{ center: THREE.Vector3; radius: number; yMin: number; yMax: number }> = [
    { center: islandAnchors.foundation, radius: 10.5, yMin: 1.2, yMax: 7.5 },
    { center: islandAnchors.arena, radius: 10.5, yMin: 1.6, yMax: 8.5 },
    { center: islandAnchors.cloud.clone().add(new THREE.Vector3(-2.4, 0, 1.0)), radius: 7.2, yMin: -0.5, yMax: 5.5 },
    { center: islandAnchors.cloud.clone().add(new THREE.Vector3(3.0, 2.5, -1.0)), radius: 6.8, yMin: 0.0, yMax: 6.5 },
    { center: islandAnchors['ai-frontier'], radius: 10.5, yMin: 1.4, yMax: 11.5 },
  ];

  // Deterministic pseudo-random helper for consistent mote distribution
  let seed = 20290915;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < moteCount; i += 1) {
    const zone = moteZones[i % moteZones.length];
    const angle = nextRand() * Math.PI * 2;
    const r = Math.sqrt(nextRand()) * zone.radius;
    const y = zone.yMin + nextRand() * (zone.yMax - zone.yMin);

    motePositions[i * 3] = zone.center.x + Math.cos(angle) * r;
    motePositions[i * 3 + 1] = zone.center.y + y;
    motePositions[i * 3 + 2] = zone.center.z + Math.sin(angle) * r;

    motePhases[i] = nextRand() * Math.PI * 2;
    moteScales[i] = 0.65 + nextRand() * 1.15;
    moteColorMix[i] = nextRand() < 0.72 ? 0.0 : 1.0; // 72% golden #FFE8B3, 28% mist-white #F6FAF5
  }

  const motesGeo = new THREE.BufferGeometry();
  motesGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  motesGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhases, 1));
  motesGeo.setAttribute('aScale', new THREE.BufferAttribute(moteScales, 1));
  motesGeo.setAttribute('aColorMix', new THREE.BufferAttribute(moteColorMix, 1));

  const motesMat = createLightMotesMaterial();
  const motesPoints = new THREE.Points(motesGeo, motesMat);
  worldRoot.add(motesPoints);

  // ==================== 9c. VOLUMETRIC SUNBEAMS / GOD-RAYS ====================
  const sunbeamMaterials: THREE.ShaderMaterial[] = [];
  const sunbeamEntries: Array<{ material: THREE.ShaderMaterial; baseOpacity: number }> = [];
  const sunbeamConfigs: Array<{ target: THREE.Vector3; radiusTop: number; radiusBottom: number; height: number; opacity: number }> = [
    { target: islandAnchors.foundation.clone().add(new THREE.Vector3(0, 1.5, 0)), radiusTop: 2.2, radiusBottom: 7.5, height: 42, opacity: 0.14 },
    { target: islandAnchors.arena.clone().add(new THREE.Vector3(0, 2.0, 0)), radiusTop: 2.0, radiusBottom: 6.8, height: 42, opacity: 0.13 },
    { target: islandAnchors.cloud.clone().add(new THREE.Vector3(0.2, 2.2, 0)), radiusTop: 1.9, radiusBottom: 6.2, height: 38, opacity: 0.16 },
    { target: graduationAnchor.clone().add(new THREE.Vector3(0, -1.5, 0)), radiusTop: 2.4, radiusBottom: 7.8, height: 46, opacity: 0.19 },
  ];

  const upVec = new THREE.Vector3(0, 1, 0);
  const beamQuat = new THREE.Quaternion().setFromUnitVectors(upVec, SUN_DIRECTION);

  sunbeamConfigs.forEach((cfg) => {
    const beamMat = createSunbeamMaterial(DIORAMA_PALETTE.sunCore, cfg.opacity);
    sunbeamMaterials.push(beamMat);
    sunbeamEntries.push({ material: beamMat, baseOpacity: cfg.opacity });
    const beamGeo = new THREE.CylinderGeometry(cfg.radiusTop, cfg.radiusBottom, cfg.height, 24, 1, true);
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.quaternion.copy(beamQuat);
    beamMesh.position.copy(cfg.target).addScaledVector(SUN_DIRECTION, cfg.height * 0.42);
    worldRoot.add(beamMesh);
  });

  // ==================== 9c-2. TWILIGHT STARS & AURORA RIBBON ====================
  const { points: skyStarsPoints, material: starsMat } = createSkyStars(
    options?.isMobile ? 200 : 340,
  );
  worldRoot.add(skyStarsPoints);

  const { mesh: auroraMesh, material: auroraMat } = createAuroraRibbon(
    islandAnchors['ai-frontier'],
  );
  worldRoot.add(auroraMesh);

  // ==================== 9c-3. DRIFTING STYLIZED CLOUD LAYER (INSTANCED) ====================
  interface DriftingCloudPuff {
    baseX: number;
    baseY: number;
    baseZ: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
    driftRadius: number;
    driftSpeed: number;
    bobAmp: number;
    phase: number;
    rotY: number;
  }

  const driftingCloudAnchorCenters: Array<{ x: number; y: number; z: number; spread: number; count: number }> = [
    // Around tier 2 of Vương Quốc Trên Mây
    {
      x: islandAnchors.cloud.x + 3.2,
      y: islandAnchors.cloud.y + 1.8,
      z: islandAnchors.cloud.z - 1.2,
      spread: 6.4,
      count: 14,
    },
    // Below island rims
    { x: islandAnchors.foundation.x, y: -1.4, z: islandAnchors.foundation.z + 1.0, spread: 10.5, count: 10 },
    { x: islandAnchors.arena.x, y: -1.2, z: islandAnchors.arena.z, spread: 10.0, count: 10 },
    { x: islandAnchors['ai-frontier'].x, y: -1.3, z: islandAnchors['ai-frontier'].z, spread: 10.2, count: 10 },
  ];

  const driftingCloudPuffs: DriftingCloudPuff[] = [];
  driftingCloudAnchorCenters.forEach((zone, zIdx) => {
    for (let i = 0; i < zone.count; i += 1) {
      const angle = (i / zone.count) * Math.PI * 2 + zIdx * 0.7 + nextRand() * 0.45;
      const dist = zone.spread * (0.72 + nextRand() * 0.42);
      const baseScale = 1.05 + nextRand() * 1.15;
      driftingCloudPuffs.push({
        baseX: zone.x + Math.cos(angle) * dist,
        baseY: zone.y + (nextRand() - 0.5) * 1.4,
        baseZ: zone.z + Math.sin(angle) * dist,
        scaleX: baseScale * (1.2 + nextRand() * 0.55),
        scaleY: baseScale * (0.55 + nextRand() * 0.25),
        scaleZ: baseScale * (0.95 + nextRand() * 0.45),
        driftRadius: 0.45 + nextRand() * 0.65,
        driftSpeed: 0.14 + nextRand() * 0.14,
        bobAmp: 0.16 + nextRand() * 0.18,
        phase: nextRand() * Math.PI * 2,
        rotY: nextRand() * Math.PI * 2,
      });
    }
  });

  const driftingCloudGeo = new THREE.SphereGeometry(1.0, 16, 12);
  const driftingCloudMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cloudLit,
    emissive: DIORAMA_PALETTE.cloudMid,
    emissiveIntensity: 0.14,
    roughness: 0.90,
    metalness: 0.0,
    transparent: true,
    opacity: 0.78,
    flatShading: false,
  });
  if (rimUniforms) {
    applyFresnelRimLight(driftingCloudMat, rimUniforms, 0.55);
  }
  const driftingCloudInstanced = new THREE.InstancedMesh(
    driftingCloudGeo,
    driftingCloudMat,
    driftingCloudPuffs.length,
  );
  driftingCloudInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  worldRoot.add(driftingCloudInstanced);
  const cloudDummy = new THREE.Object3D();

  options?.skyAtmosphere?.bindWorldMaterials({
    skyDomeMat,
    waterMat: seaMat,
    sunbeamEntries,
    starsMat,
    auroraMat,
    cloudMat: driftingCloudMat,
    puffMat,
    distantCloudMats: [distantCloudMat, distantCloudUpperMat],
  });

  // ==================== 9d. FLOCKING LUMINOUS LIGHT-BIRDS ====================
  const birdCount = options?.birdCount ?? (options?.isMobile ? 30 : 75);
  const birdGeo = createChevronBirdGeometry();
  const birdMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.birdBody,
    emissive: DIORAMA_PALETTE.birdTrail,
    emissiveIntensity: 0.72,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const birdInstanced = new THREE.InstancedMesh(birdGeo, birdMat, birdCount);
  birdInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  worldRoot.add(birdInstanced);

  const birdFlockCenters: THREE.Vector3[] = [
    graduationAnchor.clone().add(new THREE.Vector3(0, 1.5, 0)),
    islandAnchors.cloud.clone().add(new THREE.Vector3(0.5, 5.0, -0.5)),
    islandAnchors.foundation.clone().add(new THREE.Vector3(0, 6.5, 0)),
    islandAnchors.arena.clone().add(new THREE.Vector3(0, 7.0, 0)),
  ];

  interface BirdOrbitParams {
    centerIdx: number;
    baseRadius: number;
    baseHeight: number;
    heightSpan: number;
    angularSpeed: number;
    phase: number;
    scale: number;
    flapSpeed: number;
    companionBlend: number;
    companionTimer: number;
    companionCooldown: number;
    wingSide: -1 | 1;
    wingSlot: number;
    currentPos: THREE.Vector3;
    initialized: boolean;
  }

  const birdOrbits: BirdOrbitParams[] = [];
  const summitBirdQuota = Math.round(birdCount * 0.45);
  for (let i = 0; i < birdCount; i += 1) {
    // Bias ~45% of birds around the Graduation Summit & sunbeams
    const centerIdx = i < summitBirdQuota ? 0 : (i % (birdFlockCenters.length - 1)) + 1;
    birdOrbits.push({
      centerIdx,
      baseRadius: 2.6 + nextRand() * 6.8,
      baseHeight: -1.5 + nextRand() * 4.5,
      heightSpan: 2.5 + nextRand() * 4.5,
      angularSpeed: (0.28 + nextRand() * 0.34) * (nextRand() < 0.85 ? 1 : -1),
      phase: nextRand() * Math.PI * 2,
      scale: 0.7 + nextRand() * 0.75,
      flapSpeed: 6.5 + nextRand() * 4.5,
      companionBlend: 0,
      companionTimer: 0,
      companionCooldown: 0,
      wingSide: i % 2 === 0 ? 1 : -1,
      wingSlot: 0,
      currentPos: new THREE.Vector3(),
      initialized: false,
    });
  }

  // Preallocated scratch objects for zero per-frame GC
  const birdDummy = new THREE.Object3D();
  const birdPos = new THREE.Vector3();
  const birdOrbitPos = new THREE.Vector3();
  const birdLookTarget = new THREE.Vector3();
  const birdWingTarget = new THREE.Vector3();
  const birdCompanionLook = new THREE.Vector3();
  const travelerFwd = new THREE.Vector3();
  const travelerRight = new THREE.Vector3();
  const MAX_COMPANION_BIRDS = Math.min(7, Math.max(5, Math.floor(birdCount * 0.15)));
  const BIRD_ATTRACT_RADIUS_SQ = 22 * 22;
  const bestCandidateIdx = new Int32Array(8);
  const bestCandidateDistSq = new Float32Array(8);
  const birdCenterVec = new THREE.Vector3();
  const baseBirdColor = new THREE.Color(DIORAMA_PALETTE.birdBody);
  const goldBirdColor = new THREE.Color('#FFE89E');
  const baseBirdEmissive = new THREE.Color(DIORAMA_PALETTE.birdTrail);
  const goldBirdEmissive = new THREE.Color('#FFD166');
  let birdGraduationSwirl = 0;
  const setBirdsGraduationSwirl = (amount: number) => {
    birdGraduationSwirl = THREE.MathUtils.clamp(amount, 0, 1);
    birdMat.color.copy(baseBirdColor).lerp(goldBirdColor, birdGraduationSwirl);
    birdMat.emissive.copy(baseBirdEmissive).lerp(goldBirdEmissive, birdGraduationSwirl);
    birdMat.emissiveIntensity = 0.72 + birdGraduationSwirl * 0.45;
  };

  // ==================== 9e. UPDRAFT WIND CURRENTS (6 SWIRLING STREAMS) ====================
  const updraftSpecs: Array<{
    id: string;
    islandId: IslandId;
    x: number;
    y: number;
    z: number;
    radius: number;
    topY: number;
  }> = [
    // 1. Cloud Kingdom lower -> upper tier launch pad
    {
      id: 'updraft-cloud-launch',
      islandId: 'cloud',
      x: islandAnchors.cloud.x - 0.1,
      y: islandAnchors.cloud.y - 0.175,
      z: islandAnchors.cloud.z + 0.55,
      radius: 1.7,
      topY: islandAnchors.cloud.y + 5.1, // 11.3 > upper tier grass (9.125) + 1.8
    },
    // 2. Cloud Kingdom upper scenic rim
    {
      id: 'updraft-cloud-rim',
      islandId: 'cloud',
      x: islandAnchors.cloud.x + 6.2,
      y: islandAnchors.cloud.y + 2.925,
      z: islandAnchors.cloud.z - 3.2,
      radius: 1.45,
      topY: islandAnchors.cloud.y + 8.0,
    },
    // 3. Foundation Island scenic overlook rim
    {
      id: 'updraft-foundation-overlook',
      islandId: 'foundation',
      x: islandAnchors.foundation.x - 4.8,
      y: islandAnchors.foundation.y + foundTopY,
      z: islandAnchors.foundation.z - 3.6,
      radius: 1.5,
      topY: islandAnchors.foundation.y + foundTopY + 5.8,
    },
    // 4. Foundation coast wind geyser
    {
      id: 'updraft-foundation-coast',
      islandId: 'foundation',
      x: islandAnchors.foundation.x + 4.8,
      y: islandAnchors.foundation.y + foundTopY,
      z: islandAnchors.foundation.z + 3.8,
      radius: 1.5,
      topY: islandAnchors.foundation.y + foundTopY + 5.6,
    },
    // 5. Forest Arena canopy rim
    {
      id: 'updraft-arena-canopy',
      islandId: 'arena',
      x: islandAnchors.arena.x + 4.2,
      y: islandAnchors.arena.y + arenaTopY,
      z: islandAnchors.arena.z + 3.6,
      radius: 1.5,
      topY: islandAnchors.arena.y + arenaTopY + 6.2,
    },
    // 6. AI Frontier slope toward Graduation Summit
    {
      id: 'updraft-ai-slope',
      islandId: 'ai-frontier',
      x: islandAnchors['ai-frontier'].x + 0.3,
      y: islandAnchors['ai-frontier'].y + aiTopY,
      z: islandAnchors['ai-frontier'].z - 2.7,
      radius: 1.6,
      topY: islandAnchors['ai-frontier'].y + 9.8, // Lifts smoothly onto Graduation Summit (8.55)
    },
  ];

  const updrafts: UpdraftCurrent[] = [];
  const updraftVisuals: Array<{
    spiralGroup: THREE.Group;
    height: number;
    phase: number;
    rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offset: number }>;
  }> = [];

  const updraftRibbonMat = new THREE.MeshBasicMaterial({
    color: '#B8F3E8',
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const updraftBaseMat = new THREE.MeshBasicMaterial({
    color: '#FFE89E',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const updraftBaseGeo = new THREE.RingGeometry(0.45, 0.72, 24);
  updraftBaseGeo.rotateX(-Math.PI / 2);
  const updraftPulseRingGeo = new THREE.TorusGeometry(0.62, 0.032, 6, 24);
  updraftPulseRingGeo.rotateX(Math.PI / 2);

  updraftSpecs.forEach((spec, idx) => {
    const height = Math.max(2.5, spec.topY - spec.y);
    const position = new THREE.Vector3(spec.x, spec.y, spec.z);
    updrafts.push({
      id: spec.id,
      islandId: spec.islandId,
      position,
      radius: spec.radius,
      topY: spec.topY,
    });

    const container = new THREE.Group();
    container.position.copy(position);
    worldRoot.add(container);

    const baseRing = new THREE.Mesh(updraftBaseGeo, updraftBaseMat);
    baseRing.position.y = 0.06;
    container.add(baseRing);

    const spiralGroup = new THREE.Group();
    container.add(spiralGroup);

    // Two opposing helical wind ribbons
    for (let strand = 0; strand < 2; strand += 1) {
      const pts: THREE.Vector3[] = [];
      const steps = 22;
      const startAngle = strand * Math.PI;
      for (let s = 0; s <= steps; s += 1) {
        const t = s / steps;
        const a = startAngle + t * Math.PI * 3.4;
        const r = spec.radius * (0.48 + 0.18 * Math.sin(t * Math.PI));
        pts.push(new THREE.Vector3(Math.cos(a) * r, t * height, Math.sin(a) * r));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.045, 5, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, updraftRibbonMat);
      spiralGroup.add(tubeMesh);
    }

    // Three rising pulse rings
    const rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offset: number }> = [];
    for (let rIdx = 0; rIdx < 3; rIdx += 1) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: rIdx % 2 === 0 ? '#B8F3E8' : '#FFF4D2',
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(updraftPulseRingGeo, ringMat);
      container.add(ringMesh);
      rings.push({ mesh: ringMesh, mat: ringMat, offset: rIdx / 3 });
    }

    updraftVisuals.push({
      spiralGroup,
      height,
      phase: idx * 1.1,
      rings,
    });
  });

  // ==================== 9f. COLLECTIBLE STARLIGHT MOTES (16 INSTANCED) ====================
  const starMoteCoords: Array<{ id: string; islandId: IslandId; x: number; z: number; preferY?: number }> = [
    // Foundation (4)
    { id: 'star-found-1', islandId: 'foundation', x: islandAnchors.foundation.x - 4.8, z: islandAnchors.foundation.z - 3.6 },
    { id: 'star-found-2', islandId: 'foundation', x: islandAnchors.foundation.x + 4.8, z: islandAnchors.foundation.z + 3.8 },
    { id: 'star-found-3', islandId: 'foundation', x: islandAnchors.foundation.x - 1.2, z: islandAnchors.foundation.z + 4.6 },
    { id: 'star-found-4', islandId: 'foundation', x: islandAnchors.foundation.x + 2.2, z: islandAnchors.foundation.z - 4.4 },
    // Arena (4)
    { id: 'star-arena-1', islandId: 'arena', x: islandAnchors.arena.x + 4.2, z: islandAnchors.arena.z + 3.6 },
    { id: 'star-arena-2', islandId: 'arena', x: islandAnchors.arena.x - 4.6, z: islandAnchors.arena.z + 2.8 },
    { id: 'star-arena-3', islandId: 'arena', x: islandAnchors.arena.x - 2.0, z: islandAnchors.arena.z - 4.8 },
    { id: 'star-arena-4', islandId: 'arena', x: islandAnchors.arena.x + 3.8, z: islandAnchors.arena.z - 3.8 },
    // Cloud (4)
    { id: 'star-cloud-1', islandId: 'cloud', x: islandAnchors.cloud.x - 4.4, z: islandAnchors.cloud.z + 2.2, preferY: islandAnchors.cloud.y + 0.1 },
    { id: 'star-cloud-2', islandId: 'cloud', x: islandAnchors.cloud.x - 0.1, z: islandAnchors.cloud.z + 0.55, preferY: islandAnchors.cloud.y + 2.8 },
    { id: 'star-cloud-3', islandId: 'cloud', x: islandAnchors.cloud.x + 5.8, z: islandAnchors.cloud.z - 2.6, preferY: islandAnchors.cloud.y + 3.2 },
    { id: 'star-cloud-4', islandId: 'cloud', x: islandAnchors.cloud.x + 1.6, z: islandAnchors.cloud.z - 3.4, preferY: islandAnchors.cloud.y + 3.2 },
    // AI Frontier (4)
    { id: 'star-ai-1', islandId: 'ai-frontier', x: islandAnchors['ai-frontier'].x - 4.2, z: islandAnchors['ai-frontier'].z + 2.6 },
    { id: 'star-ai-2', islandId: 'ai-frontier', x: islandAnchors['ai-frontier'].x + 4.4, z: islandAnchors['ai-frontier'].z + 3.2 },
    { id: 'star-ai-3', islandId: 'ai-frontier', x: islandAnchors['ai-frontier'].x + 0.3, z: islandAnchors['ai-frontier'].z - 2.7, preferY: islandAnchors['ai-frontier'].y + 4.2 },
    { id: 'star-ai-4', islandId: 'ai-frontier', x: islandAnchors['ai-frontier'].x + 2.6, z: islandAnchors['ai-frontier'].z - 2.2, preferY: islandAnchors['ai-frontier'].y + 8.0 },
  ];

  const starlightMotes: StarlightMote[] = starMoteCoords.map((c) => {
    const resolved = resolveGroundHeight(c.islandId, c.x, c.z, c.preferY);
    const y = c.preferY !== undefined && c.preferY > resolved.groundY + 1.2
      ? c.preferY
      : resolved.groundY + 0.95;
    return {
      id: c.id,
      islandId: c.islandId,
      position: new THREE.Vector3(c.x, y, c.z),
      collected: false,
      respawnTimer: 0,
    };
  });

  const starMoteGeo = new THREE.OctahedronGeometry(0.24, 0);
  const starMoteMat = new THREE.MeshStandardMaterial({
    color: '#FFF8E7',
    emissive: '#FFE89E',
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.15,
  });
  const starMoteInstanced = new THREE.InstancedMesh(
    starMoteGeo,
    starMoteMat,
    starlightMotes.length,
  );
  starMoteInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const starHaloGeo = new THREE.TorusGeometry(0.36, 0.032, 6, 18);
  const starHaloMat = new THREE.MeshBasicMaterial({
    color: '#FFE89E',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starHaloInstanced = new THREE.InstancedMesh(
    starHaloGeo,
    starHaloMat,
    starlightMotes.length,
  );
  starHaloInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  worldRoot.add(starMoteInstanced, starHaloInstanced);
  const starDummy = new THREE.Object3D();

  const collectStarlightMote = (id: string) => {
    for (let i = 0; i < starlightMotes.length; i += 1) {
      if (starlightMotes[i].id === id && !starlightMotes[i].collected) {
        starlightMotes[i].collected = true;
        starlightMotes[i].respawnTimer = 45;
        break;
      }
    }
  };

  // ==================== 10. ISLAND METADATA & CAMERA OFFSETS ====================
  const islandGroups: Record<IslandId, IslandGroupEntry> = {
    foundation: {
      id: 'foundation',
      group: foundationGroup,
      hitMesh: foundationHit,
      anchor: islandAnchors.foundation.clone().add(new THREE.Vector3(0, 1.5, 0)),
      cameraOffset: new THREE.Vector3(-6, 13, 19),
      labelAnchor: islandAnchors.foundation.clone().add(new THREE.Vector3(0, 1.3, 7.2)),
    },
    arena: {
      id: 'arena',
      group: arenaGroup,
      hitMesh: arenaHit,
      anchor: islandAnchors.arena.clone().add(new THREE.Vector3(0, 1.8, 0)),
      cameraOffset: new THREE.Vector3(7, 13.5, 19),
      labelAnchor: islandAnchors.arena.clone().add(new THREE.Vector3(0, 5.2, 0)),
    },
    cloud: {
      id: 'cloud',
      group: cloudGroup,
      hitMesh: cloudHit,
      anchor: islandAnchors.cloud.clone().add(new THREE.Vector3(0.2, 1.2, 0)),
      cameraOffset: new THREE.Vector3(-5, 11.5, 18),
      labelAnchor: islandAnchors.cloud.clone().add(new THREE.Vector3(0.2, 5.8, 0)),
    },
    'ai-frontier': {
      id: 'ai-frontier',
      group: aiGroup,
      hitMesh: aiHit,
      anchor: islandAnchors['ai-frontier'].clone().add(new THREE.Vector3(0, 2.0, 0)),
      cameraOffset: new THREE.Vector3(6, 14, 19),
      labelAnchor: islandAnchors['ai-frontier'].clone().add(new THREE.Vector3(-1.5, 6.2, 1.5)),
    },
  };

  // ==================== 11. ANIMATION UPDATE & DISPOSE ====================
  const update = (
    elapsed: number,
    dt = 0.016,
    travelerState?: TravelerBirdGuideState,
  ) => {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    // Update GLSL shader uniforms (Sky Dome, Water, Light Pillars, Sunbeams, Light-Motes, Wind Grass)
    skyDomeMat.uniforms.uTime.value = elapsed;
    seaMat.uniforms.uTime.value = elapsed;
    motesMat.uniforms.uTime.value = elapsed;
    (windGrassMat.userData.uTime as { value: number }).value = elapsed;
    for (let i = 0; i < pillarMaterials.length; i += 1) {
      pillarMaterials[i].uniforms.uTime.value = elapsed;
    }
    for (let i = 0; i < sunbeamMaterials.length; i += 1) {
      sunbeamMaterials[i].uniforms.uTime.value = elapsed;
    }
    for (let i = 0; i < distantMonoliths.length; i += 1) {
      const m = distantMonoliths[i];
      m.mesh.position.y = m.baseY + Math.sin(elapsed * m.speed + m.phase) * 0.45;
    }

    // Attract 5-8 nearest birds to fly alongside SkyTraveler's cape wings when gliding
    const canGuideBirds = Boolean(travelerState && travelerState.active && travelerState.isGliding);
    if (travelerState && travelerState.active) {
      travelerFwd.set(Math.sin(travelerState.yaw), 0, Math.cos(travelerState.yaw));
      travelerRight.set(Math.cos(travelerState.yaw), 0, -Math.sin(travelerState.yaw));
    }

    if (canGuideBirds && travelerState) {
      let activeCompanions = 0;
      for (let i = 0; i < birdCount; i += 1) {
        if (birdOrbits[i].companionTimer > 0) {
          activeCompanions += 1;
        }
      }

      const needed = MAX_COMPANION_BIRDS - activeCompanions;
      if (needed > 0) {
        for (let k = 0; k < needed; k += 1) {
          bestCandidateIdx[k] = -1;
          bestCandidateDistSq[k] = BIRD_ATTRACT_RADIUS_SQ;
        }

        for (let i = 0; i < birdCount; i += 1) {
          const b = birdOrbits[i];
          if (!b.initialized || b.companionTimer > 0 || b.companionCooldown > 0) continue;
          const dx = b.currentPos.x - travelerState.position.x;
          const dy = b.currentPos.y - travelerState.position.y;
          const dz = b.currentPos.z - travelerState.position.z;
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq >= bestCandidateDistSq[needed - 1]) continue;

          let insertAt = needed - 1;
          while (insertAt > 0 && dSq < bestCandidateDistSq[insertAt - 1]) {
            bestCandidateDistSq[insertAt] = bestCandidateDistSq[insertAt - 1];
            bestCandidateIdx[insertAt] = bestCandidateIdx[insertAt - 1];
            insertAt -= 1;
          }
          bestCandidateDistSq[insertAt] = dSq;
          bestCandidateIdx[insertAt] = i;
        }

        for (let k = 0; k < needed; k += 1) {
          const idx = bestCandidateIdx[k];
          if (idx < 0) break;
          const b = birdOrbits[idx];
          const slotIndex = activeCompanions + k;
          b.companionTimer = 3.2 + (idx % 3) * 0.35;
          b.wingSide = slotIndex % 2 === 0 ? 1 : -1;
          b.wingSlot = Math.floor(slotIndex / 2);
        }
      }
    }

    // Update flocking luminous light-birds in rising helical orbits + wing-companion blend
    const posFollowAlpha = 1 - Math.exp(-7.2 * safeDt);
    for (let i = 0; i < birdCount; i += 1) {
      const b = birdOrbits[i];
      const baseCenter = birdFlockCenters[b.centerIdx];
      const summitCenter = birdFlockCenters[0];
      if (birdGraduationSwirl > 0.001) {
        birdCenterVec.lerpVectors(baseCenter, summitCenter, birdGraduationSwirl * 0.85);
      } else {
        birdCenterVec.copy(baseCenter);
      }
      const swirlSpeedMul = 1 + birdGraduationSwirl * 0.45;
      const theta = b.phase + elapsed * b.angularSpeed * swirlSpeedMul;
      const helixCycle = ((elapsed * (0.09 + birdGraduationSwirl * 0.08) + b.phase * 0.15) % 1 + 1) % 1;
      const r =
        (b.baseRadius * (1 - birdGraduationSwirl * 0.25) +
          Math.sin(elapsed * 0.6 + b.phase) * 0.85);
      const y =
        birdCenterVec.y +
        b.baseHeight +
        birdGraduationSwirl * 3.8 +
        helixCycle * (b.heightSpan + birdGraduationSwirl * 4.5) +
        Math.sin(elapsed * 1.4 + b.phase) * 0.45;

      birdOrbitPos.set(
        birdCenterVec.x + Math.cos(theta) * r,
        y,
        birdCenterVec.z + Math.sin(theta) * r,
      );

      // Look ahead along tangent direction
      const nextTheta = theta + (b.angularSpeed >= 0 ? 0.08 : -0.08);
      birdLookTarget.set(
        birdCenterVec.x + Math.cos(nextTheta) * r,
        y + 0.08 + birdGraduationSwirl * 0.22,
        birdCenterVec.z + Math.sin(nextTheta) * r,
      );

      if (b.companionCooldown > 0) {
        b.companionCooldown = Math.max(0, b.companionCooldown - safeDt);
      }
      if (b.companionTimer > 0) {
        b.companionTimer = Math.max(0, b.companionTimer - safeDt);
        if (b.companionTimer === 0) {
          b.companionCooldown = 3.0;
        }
        b.companionBlend = THREE.MathUtils.damp(b.companionBlend, 1, 3.8, safeDt);
      } else {
        b.companionBlend = THREE.MathUtils.damp(b.companionBlend, 0, 2.2, safeDt);
      }

      if (b.companionBlend > 0.01 && travelerState && travelerState.active) {
        const sideOffset = b.wingSide * (0.95 + b.wingSlot * 0.42);
        const backOffset = -(0.65 + b.wingSlot * 0.46);
        const bobY = 0.78 + Math.sin(elapsed * 3.4 + b.phase) * 0.16 + b.wingSlot * 0.1;

        birdWingTarget
          .copy(travelerState.position)
          .addScaledVector(travelerRight, sideOffset)
          .addScaledVector(travelerFwd, backOffset);
        birdWingTarget.y += bobY;

        birdPos.lerpVectors(birdOrbitPos, birdWingTarget, b.companionBlend);
        birdCompanionLook.copy(birdPos).addScaledVector(travelerFwd, 2.2);
        birdLookTarget.lerp(birdCompanionLook, b.companionBlend);
      } else {
        birdPos.copy(birdOrbitPos);
      }

      if (!b.initialized) {
        b.currentPos.copy(birdPos);
        b.initialized = true;
      } else {
        b.currentPos.lerp(birdPos, posFollowAlpha);
      }

      birdDummy.position.copy(b.currentPos);
      birdDummy.lookAt(birdLookTarget);
      const flap = 0.65 + Math.sin(elapsed * b.flapSpeed + b.phase) * 0.55;
      birdDummy.scale.set(b.scale, b.scale * flap, b.scale);
      birdDummy.updateMatrix();
      birdInstanced.setMatrixAt(i, birdDummy.matrix);
    }
    birdInstanced.instanceMatrix.needsUpdate = true;

    // Gentle wind sway on island trees
    for (let i = 0; i < swayingTrees.length; i += 1) {
      const t = swayingTrees[i];
      t.group.rotation.z = Math.sin(elapsed * t.speed + t.phase) * 0.032;
      t.group.rotation.x = Math.cos(elapsed * t.speed * 0.8 + t.phase) * 0.02;
    }

    // Cloud puffs bobbing
    cloudPuffs.forEach((p) => {
      p.mesh.position.y = p.baseY + Math.sin(elapsed * p.speed + p.phase) * 0.25;
    });

    // Drifting stylized cloud layer (InstancedMesh)
    for (let i = 0; i < driftingCloudPuffs.length; i += 1) {
      const c = driftingCloudPuffs[i];
      cloudDummy.position.set(
        c.baseX + Math.cos(elapsed * c.driftSpeed + c.phase) * c.driftRadius,
        c.baseY + Math.sin(elapsed * c.driftSpeed * 1.4 + c.phase) * c.bobAmp,
        c.baseZ + Math.sin(elapsed * c.driftSpeed * 0.8 + c.phase) * c.driftRadius,
      );
      cloudDummy.rotation.set(0, c.rotY + elapsed * 0.03, 0);
      cloudDummy.scale.set(c.scaleX, c.scaleY, c.scaleZ);
      cloudDummy.updateMatrix();
      driftingCloudInstanced.setMatrixAt(i, cloudDummy.matrix);
    }
    driftingCloudInstanced.instanceMatrix.needsUpdate = true;

    // Waterfall shimmer & mist
    waterfallMat.emissiveIntensity = 0.2 + Math.sin(elapsed * 3.5) * 0.08;
    mistParticles.forEach((m) => {
      const t = (elapsed * 0.9 + m.phase) % (Math.PI * 2);
      m.mesh.position.y = m.basePos.y + Math.abs(Math.sin(t)) * 0.85;
      m.mesh.scale.setScalar(0.8 + Math.sin(t) * 0.35);
    });

    // Data conduit pulses
    conduitPulses.forEach((p) => {
      const rawT = (((elapsed * 0.28 + p.offset) % 1) + 1) % 1;
      const t = THREE.MathUtils.clamp(Number.isFinite(rawT) ? rawT : 0, 0, 0.999);
      if (p.curve.points.length >= 2 && p.curve.getLength() > 0) {
        p.curve.getPointAt(t, p.mesh.position);
      }
    });

    // Update animated milestone structures
    structures.forEach((structure) => {
      structure.update?.(elapsed);
    });

    // Update teleport portal vortex shaders & floating keystones
    for (let i = 0; i < portalVortexMaterials.length; i += 1) {
      portalVortexMaterials[i].uniforms.uTime.value = elapsed;
    }
    for (let i = 0; i < portalKeystones.length; i += 1) {
      const k = portalKeystones[i];
      k.mesh.position.y = k.baseY + Math.sin(elapsed * 2.4 + k.phase) * 0.07;
      k.mesh.rotation.y = elapsed * 1.1 + k.phase;
    }

    // Animate updraft wind currents (spiral rotation + rising ring pulses)
    for (let i = 0; i < updraftVisuals.length; i += 1) {
      const uv = updraftVisuals[i];
      uv.spiralGroup.rotation.y = elapsed * 1.45 + uv.phase;
      for (let r = 0; r < uv.rings.length; r += 1) {
        const ring = uv.rings[r];
        const cycle = ((elapsed * 0.52 + ring.offset + uv.phase * 0.1) % 1 + 1) % 1;
        ring.mesh.position.y = 0.25 + cycle * (uv.height - 0.5);
        const s = 0.72 + Math.sin(cycle * Math.PI) * 0.58;
        ring.mesh.scale.setScalar(s);
        ring.mat.opacity = Math.sin(cycle * Math.PI) * 0.42;
      }
    }

    // Animate collectible starlight motes & auto-respawn timers (45s)
    for (let i = 0; i < starlightMotes.length; i += 1) {
      const mote = starlightMotes[i];
      if (mote.collected) {
        mote.respawnTimer -= safeDt;
        if (mote.respawnTimer <= 0) {
          mote.collected = false;
          mote.respawnTimer = 0;
        }
      }
      if (mote.collected) {
        starDummy.position.copy(mote.position);
        starDummy.rotation.set(0, 0, 0);
        starDummy.scale.setScalar(0.0001);
        starDummy.updateMatrix();
        starMoteInstanced.setMatrixAt(i, starDummy.matrix);
        starHaloInstanced.setMatrixAt(i, starDummy.matrix);
      } else {
        const bobY = mote.position.y + Math.sin(elapsed * 2.4 + i * 0.9) * 0.16;
        starDummy.position.set(mote.position.x, bobY, mote.position.z);
        starDummy.rotation.set(0.18, elapsed * 1.85 + i, 0);
        const pulse = 1 + Math.sin(elapsed * 3.2 + i * 1.3) * 0.1;
        starDummy.scale.setScalar(pulse);
        starDummy.updateMatrix();
        starMoteInstanced.setMatrixAt(i, starDummy.matrix);

        starDummy.rotation.set(Math.PI * 0.35, -elapsed * 1.25 + i, elapsed * 0.65);
        starDummy.scale.setScalar(1.0 + Math.sin(elapsed * 2.6 + i) * 0.12);
        starDummy.updateMatrix();
        starHaloInstanced.setMatrixAt(i, starDummy.matrix);
      }
    }
    starMoteInstanced.instanceMatrix.needsUpdate = true;
    starHaloInstanced.instanceMatrix.needsUpdate = true;

    // Bobbing "Bạn đang ở đây" beacon
    beaconGroup.position.y = currentBeaconPos.y + Math.sin(elapsed * 2.2) * 0.28;
    beaconDiamond.rotation.y = elapsed * 1.1;
    beaconRing.rotation.z = elapsed * 0.8;
  };

  const dispose = () => {
    textures.dispose();
    worldRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    scene.remove(worldRoot);
  };

  return {
    islandGroups,
    milestonePins,
    structures,
    steppingStones,
    teleportPortals,
    updrafts,
    starlightMotes,
    collectStarlightMote,
    currentBeaconPos,
    graduationAnchor,
    setBirdsGraduationSwirl,
    update,
    dispose,
  };
}
