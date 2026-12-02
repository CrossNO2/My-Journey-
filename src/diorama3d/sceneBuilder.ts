import * as THREE from 'three';
import {
  anchorTo3D,
  resolveMilestoneAnchor,
  type MilestoneSpatialAnchor,
} from '../data/structureRegistry';
import { computeWorldTravelerState } from '../data/worldGeometry';
import { resolveGroundHeight } from '../data/worldTopology';
import type { IslandId, Milestone } from '../types/journey';
import { DIORAMA_PALETTE } from './palette';
import {
  applyFresnelRimLight,
  createLightMotesMaterial,
  createLightPillarMaterial,
  createSkyDomeMaterial,
  createSunbeamMaterial,
  createWaterMaterial,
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

export interface DioramaWorldHandle {
  islandGroups: Record<IslandId, IslandGroupEntry>;
  milestonePins: MilestonePinEntry[];
  structures: Map<string, BuiltStructure>;
  steppingStones: SteppingStoneGroup[];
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
    bevelSegments: 2,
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
    flatShading: !pbrTextures,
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

  const trunkGeo = new THREE.CylinderGeometry(0.11 * scale, 0.16 * scale, 0.75 * scale, 7);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: barkTextures ? '#ffffff' : DIORAMA_PALETTE.barkShadow,
    map: barkTextures?.map ?? null,
    bumpMap: barkTextures?.bumpMap ?? null,
    bumpScale: barkTextures ? 0.14 : 0,
    roughness: 0.92,
    flatShading: !barkTextures,
  });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.375 * scale;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({
    color: foliageColor,
    roughness: 0.84,
    flatShading: true,
  });

  for (let i = 0; i < layers; i += 1) {
    const radius = (0.72 - i * 0.16) * scale;
    const height = (0.95 - i * 0.12) * scale;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7), leafMat);
    cone.position.y = (0.85 + i * 0.48) * scale;
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);
  }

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

  // Distant Silhouetted Mountain & Cloud Vistas around outer sea horizon (r ~ 78..95)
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

    if (i % 2 === 0) {
      const cloudBank = new THREE.Group();
      cloudBank.position.set(
        Math.cos(angle + 0.14) * (dist - 3),
        5.5 + (i % 3) * 2.5,
        Math.sin(angle + 0.14) * (dist - 3),
      );
      const puffA = new THREE.Mesh(new THREE.IcosahedronGeometry(3.4, 1), distantCloudMat);
      const puffB = new THREE.Mesh(new THREE.IcosahedronGeometry(2.5, 1), distantCloudMat);
      puffB.position.set(2.8, -0.4, 0.5);
      const puffC = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 1), distantCloudMat);
      puffC.position.set(-2.5, -0.5, -0.4);
      cloudBank.add(puffA, puffB, puffC);
      distantVistaGroup.add(cloudBank);
    }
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
    const step = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.1, 6), stoneMat);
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

  const ring1 = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.35, 16), arenaDarkStoneMat);
  ring1.position.set(0, arenaTopY + 0.17, 0);
  ring1.receiveShadow = true;
  ring1.castShadow = true;
  const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.85, 0.32, 16), arenaRingMat);
  ring2.position.set(0, arenaTopY + 0.45, 0);
  ring2.receiveShadow = true;
  ring2.castShadow = true;
  const dais = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.55, 0.25, 12),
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

  const lowerRockGeo = new THREE.ConeGeometry(4.6, 3.2, 7);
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
    new THREE.CylinderGeometry(4.7, 4.4, 0.45, 9),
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

  const upperRockGeo = new THREE.ConeGeometry(4.2, 3.4, 7);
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
    new THREE.CylinderGeometry(4.3, 4.0, 0.45, 9),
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
    flatShading: true,
  });
  const glowTealMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.aiConduitGlow,
    emissive: DIORAMA_PALETTE.birdTrail,
    emissiveIntensity: 0.42,
    roughness: 0.38,
    flatShading: true,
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
    roughness: 0.92,
    flatShading: true,
  });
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
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), puffMat);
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
    flatShading: true,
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
    const peak = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 6), rockSlopeMat);
    peak.position.set(px, aiTopY + h * 0.5 - 0.1, pz);
    peak.castShadow = true;
    peak.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.46, h * 0.42, 6), snowCapMat);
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
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.72, 0.38, 7), stoneMat);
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
    const islet = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.45, 7), stoneMat);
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
  const steppingStoneGeo = new THREE.CylinderGeometry(0.26, 0.32, 0.09, 7);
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

  const driftingCloudGeo = new THREE.IcosahedronGeometry(1.0, 1);
  const driftingCloudMat = new THREE.MeshStandardMaterial({
    color: DIORAMA_PALETTE.cloudLit,
    roughness: 0.94,
    metalness: 0.0,
    transparent: true,
    opacity: 0.76,
    flatShading: true,
  });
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
    // Update GLSL shader uniforms (Sky Dome, Water, Light Pillars, Sunbeams, Light-Motes)
    skyDomeMat.uniforms.uTime.value = elapsed;
    seaMat.uniforms.uTime.value = elapsed;
    motesMat.uniforms.uTime.value = elapsed;
    for (let i = 0; i < pillarMaterials.length; i += 1) {
      pillarMaterials[i].uniforms.uTime.value = elapsed;
    }
    for (let i = 0; i < sunbeamMaterials.length; i += 1) {
      sunbeamMaterials[i].uniforms.uTime.value = elapsed;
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
    currentBeaconPos,
    graduationAnchor,
    setBirdsGraduationSwirl,
    update,
    dispose,
  };
}
