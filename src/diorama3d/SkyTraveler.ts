import * as THREE from 'three';
import { applyFresnelRimLight, type RimLightUniforms } from './shaders';

export type TravelerAnimState = 'IDLE' | 'RUN' | 'JUMP' | 'GLIDE' | 'LAND';

const TRAIL_POINTS = 24;
const CAPE_WIDTH = 0.96;
const CAPE_HEIGHT = 1.12;
const CAPE_SEG_X = 12;
const CAPE_SEG_Y = 16;
const RIPPLE_POOL_SIZE = 10;
const DUST_POOL_SIZE = 16;
const CALL_SPHERE_DURATION = 1.1;
const CALL_SPHERE_MAX_RADIUS = 17.5;
const STAR_PULSE_DURATION = 0.55;
const LAND_SQUASH_DURATION = 0.12;

interface PooledRipple {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  active: boolean;
  age: number;
  duration: number;
  maxScale: number;
  baseOpacity: number;
}

interface PooledDustMote {
  mesh: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>;
  active: boolean;
  age: number;
  duration: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
}

/**
 * Low-poly Sky: Children of the Light inspired traveler rig with animated
 * vertex-wave cape, 1-5 glowing star pips, and a 24-point LightTrail ribbon.
 */
export class SkyTraveler {
  public readonly rootGroup = new THREE.Group();
  public readonly bodyPivot = new THREE.Group();
  public readonly headGroup = new THREE.Group();
  public readonly leftLegPivot = new THREE.Group();
  public readonly rightLegPivot = new THREE.Group();
  public readonly capePivot = new THREE.Group();
  public readonly capeMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  public readonly hitMesh: THREE.Mesh;

  private readonly scene: THREE.Scene;
  private readonly starPips: THREE.Mesh[] = [];
  private readonly capeBasePositions: Float32Array;
  private readonly trailGeo: THREE.BufferGeometry;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly trailMesh: THREE.Mesh;
  private readonly trailSpine: THREE.Vector3[] = [];
  private readonly trailPositions: Float32Array;

  // Preallocated Sky Call sphere & pooled ground/water ripples
  private readonly callSphereGeo: THREE.SphereGeometry;
  private readonly callSphereMat: THREE.MeshBasicMaterial;
  private readonly callSphereMesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private readonly ripplePool: PooledRipple[] = [];
  private rippleCursor = 0;
  private readonly dustPool: PooledDustMote[] = [];
  private dustCursor = 0;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  private state: TravelerAnimState = 'IDLE';
  private wingSpread = 0;
  private runCycle = 0;
  private landTimer = 0;
  private squashTimer = 0;
  private callTimer = 0;
  private starPulseTimer = 0;
  private trailInit = false;

  // Reusable scratch vectors to avoid per-frame allocations
  private readonly tmpWorldCape = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, rimUniforms?: RimLightUniforms) {
    this.scene = scene;
    this.rootGroup.name = 'SkyTravelerRoot';
    this.rootGroup.add(this.bodyPivot);

    // ---- Draped Poncho / Tunic (smooth LatheGeometry) ----
    const tunicMat = new THREE.MeshStandardMaterial({
      color: '#241D30',
      roughness: 0.72,
      flatShading: false,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#FFF8E7',
      emissive: '#FFE89E',
      emissiveIntensity: 0.16,
      roughness: 0.48,
      flatShading: false,
    });
    const ponchoPoints = [
      new THREE.Vector2(0.0, 0.42),
      new THREE.Vector2(0.255, 0.42),
      new THREE.Vector2(0.235, 0.56),
      new THREE.Vector2(0.195, 0.74),
      new THREE.Vector2(0.165, 0.88),
      new THREE.Vector2(0.145, 0.94),
      new THREE.Vector2(0.0, 0.94),
    ];
    const torsoGeo = new THREE.LatheGeometry(ponchoPoints, 20);
    const torsoMesh = new THREE.Mesh(torsoGeo, tunicMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.bodyPivot.add(torsoMesh);

    // Poncho golden hem ring
    const ponchoHemGeo = new THREE.TorusGeometry(0.252, 0.02, 10, 24);
    ponchoHemGeo.rotateX(Math.PI / 2);
    const ponchoHemMesh = new THREE.Mesh(ponchoHemGeo, trimMat);
    ponchoHemMesh.position.y = 0.425;
    ponchoHemMesh.castShadow = true;
    this.bodyPivot.add(ponchoHemMesh);

    // Warm cream-gold neck scarf (TorusGeometry + trailing scarf tail)
    const collarGeo = new THREE.TorusGeometry(0.168, 0.048, 12, 24);
    collarGeo.rotateX(Math.PI / 2);
    const collarMesh = new THREE.Mesh(collarGeo, trimMat);
    collarMesh.position.y = 0.93;
    collarMesh.scale.set(1.04, 1.0, 1.12);
    collarMesh.castShadow = true;
    this.bodyPivot.add(collarMesh);

    const scarfTailGeo = new THREE.ConeGeometry(0.065, 0.24, 12);
    const scarfTailMesh = new THREE.Mesh(scarfTailGeo, trimMat);
    scarfTailMesh.position.set(0.08, 0.83, -0.14);
    scarfTailMesh.rotation.set(0.32, 0.15, -0.2);
    scarfTailMesh.castShadow = true;
    this.bodyPivot.add(scarfTailMesh);

    // ---- Tapered Legs & Boots ----
    const legGeo = new THREE.CylinderGeometry(0.056, 0.038, 0.34, 12);
    legGeo.translate(0, -0.17, 0);
    const bootGeo = new THREE.CapsuleGeometry(0.045, 0.06, 6, 12);
    bootGeo.rotateX(Math.PI / 2);
    bootGeo.translate(0, -0.37, 0.025);

    const legMat = new THREE.MeshStandardMaterial({
      color: '#1A1625',
      roughness: 0.78,
      flatShading: false,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: '#2D243C',
      roughness: 0.65,
      flatShading: false,
    });

    this.leftLegPivot.position.set(-0.09, 0.42, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, legMat);
    leftLegMesh.castShadow = true;
    const leftBootMesh = new THREE.Mesh(bootGeo, bootMat);
    leftBootMesh.castShadow = true;
    this.leftLegPivot.add(leftLegMesh, leftBootMesh);

    this.rightLegPivot.position.set(0.09, 0.42, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, legMat);
    rightLegMesh.castShadow = true;
    const rightBootMesh = new THREE.Mesh(bootGeo, bootMat);
    rightBootMesh.castShadow = true;
    this.rightLegPivot.add(rightLegMesh, rightBootMesh);

    this.bodyPivot.add(this.leftLegPivot, this.rightLegPivot);

    // ---- Head, Mask, Eyes & Sculpted Hair Hood (Smooth Proportions) ----
    this.headGroup.position.set(0, 1.18, 0);
    this.bodyPivot.add(this.headGroup);

    const headGeo = new THREE.SphereGeometry(0.27, 24, 18);
    const headMat = new THREE.MeshStandardMaterial({
      color: '#1e1b2e',
      roughness: 0.68,
      flatShading: false,
    });
    const headSphere = new THREE.Mesh(headGeo, headMat);
    headSphere.castShadow = true;
    this.headGroup.add(headSphere);

    // Cream Sky mask on the +Z face
    const maskGeo = new THREE.SphereGeometry(0.21, 18, 14, 0, Math.PI, 0, Math.PI);
    const maskMat = new THREE.MeshStandardMaterial({
      color: '#fff8e7',
      emissive: '#fff8e7',
      emissiveIntensity: 0.14,
      roughness: 0.45,
      flatShading: false,
    });
    const maskMesh = new THREE.Mesh(maskGeo, maskMat);
    maskMesh.rotation.y = -Math.PI / 2;
    maskMesh.scale.set(0.56, 0.96, 0.88);
    maskMesh.position.set(0, -0.012, 0.16);
    this.headGroup.add(maskMesh);

    // 2 expressive glowing eyes
    const eyeGeo = new THREE.SphereGeometry(0.032, 12, 10);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#FFE89E' });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.068, 0.012, 0.268);
    leftEye.scale.set(1.2, 0.88, 0.55);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.068, 0.012, 0.268);
    rightEye.scale.set(1.2, 0.88, 0.55);
    this.headGroup.add(leftEye, rightEye);

    // Sculpted rounded hood & hair tufts draping over crown & sides
    const hoodGeo = new THREE.SphereGeometry(
      0.29,
      20,
      14,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.6,
    );
    const hoodMat = new THREE.MeshStandardMaterial({
      color: '#342A45',
      roughness: 0.76,
      flatShading: false,
      side: THREE.DoubleSide,
    });
    const hairHood = new THREE.Mesh(hoodGeo, hoodMat);
    hairHood.rotation.x = -0.22;
    hairHood.position.set(0, 0.022, -0.018);
    hairHood.castShadow = true;
    this.headGroup.add(hairHood);

    const tuftGeo = new THREE.SphereGeometry(0.115, 14, 10);
    const leftTuft = new THREE.Mesh(tuftGeo, hoodMat);
    leftTuft.position.set(-0.21, -0.04, 0.02);
    leftTuft.scale.set(0.85, 1.3, 0.95);
    leftTuft.castShadow = true;
    const rightTuft = new THREE.Mesh(tuftGeo, hoodMat);
    rightTuft.position.set(0.21, -0.04, 0.02);
    rightTuft.scale.set(0.85, 1.3, 0.95);
    rightTuft.castShadow = true;
    const backTuft = new THREE.Mesh(tuftGeo, hoodMat);
    backTuft.position.set(0, -0.06, -0.22);
    backTuft.scale.set(1.35, 1.25, 0.85);
    backTuft.castShadow = true;
    this.headGroup.add(leftTuft, rightTuft, backTuft);

    // ---- Cape (Smooth PlaneGeometry 0.96 x 1.12, 12 x 16) ----
    const capeGeo = new THREE.PlaneGeometry(CAPE_WIDTH, CAPE_HEIGHT, CAPE_SEG_X, CAPE_SEG_Y);
    // Shift so y = 0 is at the shoulder attachment and hem hangs down to -CAPE_HEIGHT
    capeGeo.translate(0, -CAPE_HEIGHT * 0.5, 0);
    const posAttr = capeGeo.attributes.position as THREE.BufferAttribute;
    this.capeBasePositions = new Float32Array(posAttr.array as Float32Array);

    // Golden hem trim & warm terracotta gradient via vertex colors
    const vertCount = posAttr.count;
    const capeColors = new Float32Array(vertCount * 3);
    const baseCapeColor = new THREE.Color('#D97B5C');
    const hemGoldColor = new THREE.Color('#FFE89E');
    const tmpColor = new THREE.Color();
    for (let i = 0; i < vertCount; i += 1) {
      const py = posAttr.getY(i);
      const vNorm = Math.min(1, Math.abs(py) / CAPE_HEIGHT);
      const hemBlend = vNorm > 0.86 ? (vNorm - 0.86) / 0.14 : 0;
      tmpColor.copy(baseCapeColor).lerp(hemGoldColor, hemBlend * 0.88);
      capeColors[i * 3] = tmpColor.r;
      capeColors[i * 3 + 1] = tmpColor.g;
      capeColors[i * 3 + 2] = tmpColor.b;
    }
    capeGeo.setAttribute('color', new THREE.BufferAttribute(capeColors, 3));

    const capeMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      emissive: '#8A3E2E',
      emissiveIntensity: 0.2,
      roughness: 0.66,
      side: THREE.DoubleSide,
      flatShading: false,
    });
    if (rimUniforms) {
      applyFresnelRimLight(capeMat, rimUniforms, 0.58);
    }
    this.capeMesh = new THREE.Mesh(capeGeo, capeMat);
    this.capeMesh.castShadow = true;
    this.capePivot.position.set(0, 0.92, -0.15);
    this.capePivot.add(this.capeMesh);
    this.bodyPivot.add(this.capePivot);

    // Golden star emblem at upper cape back
    const emblemGeo = new THREE.OctahedronGeometry(0.068, 0);
    const emblemMat = new THREE.MeshBasicMaterial({ color: '#FFE89E' });
    const emblemMesh = new THREE.Mesh(emblemGeo, emblemMat);
    emblemMesh.scale.set(1.0, 1.0, 0.35);
    emblemMesh.position.set(0, -0.22, -0.032);
    this.capePivot.add(emblemMesh);

    // ---- 1-5 Cape Star Pips ----
    const pipGeo = new THREE.OctahedronGeometry(0.036, 0);
    const pipMat = new THREE.MeshBasicMaterial({ color: '#FFF4C8' });
    for (let i = 0; i < 5; i += 1) {
      const pip = new THREE.Mesh(pipGeo, pipMat);
      pip.scale.set(0.85, 1.25, 0.45);
      pip.position.set(0, -0.34 - i * 0.13, -0.045);
      pip.visible = i === 0;
      this.capePivot.add(pip);
      this.starPips.push(pip);
    }

    // ---- 24-Point LightTrail Ribbon Buffer ----
    this.trailPositions = new Float32Array(TRAIL_POINTS * 2 * 3);
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.trailPositions, 3),
    );
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_POINTS - 1; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.trailGeo.setIndex(indices);

    this.trailMat = new THREE.MeshBasicMaterial({
      color: '#FFE89E',
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.trailMesh = new THREE.Mesh(this.trailGeo, this.trailMat);
    this.trailMesh.frustumCulled = false;

    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      this.trailSpine.push(new THREE.Vector3());
    }

    this.scene.add(this.rootGroup);
    this.scene.add(this.trailMesh);

    // ---- Invisible Tap Hit Sphere for 3D Call Trigger ----
    const hitGeo = new THREE.SphereGeometry(0.68, 10, 8);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.hitMesh = new THREE.Mesh(hitGeo, hitMat);
    this.hitMesh.position.set(0, 0.72, 0);
    this.hitMesh.userData = { isTraveler: true };
    this.bodyPivot.add(this.hitMesh);

    // ---- Preallocated Sky Call Expanding Sphere ----
    this.callSphereGeo = new THREE.SphereGeometry(1, 20, 14);
    this.callSphereMat = new THREE.MeshBasicMaterial({
      color: '#FFE89E',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.callSphereMesh = new THREE.Mesh(this.callSphereGeo, this.callSphereMat);
    this.callSphereMesh.visible = false;
    this.scene.add(this.callSphereMesh);

    // ---- Preallocated Ripple Ring Pool (10 meshes, zero RAF allocations) ----
    const rippleGeo = new THREE.RingGeometry(0.16, 0.24, 24);
    rippleGeo.rotateX(-Math.PI / 2);
    this.disposables.push(rippleGeo);

    for (let i = 0; i < RIPPLE_POOL_SIZE; i += 1) {
      const rippleMat = new THREE.MeshBasicMaterial({
        color: '#AEE8F5',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
      rippleMesh.visible = false;
      this.scene.add(rippleMesh);
      this.disposables.push(rippleMat);
      this.ripplePool.push({
        mesh: rippleMesh,
        active: false,
        age: 0,
        duration: 0.6,
        maxScale: 2.0,
        baseOpacity: 0.45,
      });
    }

    // ---- Preallocated Light-Dust Mote Pool (16 meshes, zero RAF allocations) ----
    const dustGeo = new THREE.OctahedronGeometry(0.055, 0);
    this.disposables.push(dustGeo);

    for (let i = 0; i < DUST_POOL_SIZE; i += 1) {
      const dustMat = new THREE.MeshBasicMaterial({
        color: '#FFE89E',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const dustMesh = new THREE.Mesh(dustGeo, dustMat);
      dustMesh.visible = false;
      this.scene.add(dustMesh);
      this.disposables.push(dustMat);
      this.dustPool.push({
        mesh: dustMesh,
        active: false,
        age: 0,
        duration: 0.55,
        vx: 0,
        vy: 0.6,
        vz: 0,
        startScale: 1,
      });
    }

    this.disposables.push(
      hitGeo,
      hitMat,
      this.callSphereGeo,
      this.callSphereMat,
      torsoGeo,
      ponchoHemGeo,
      tunicMat,
      collarGeo,
      scarfTailGeo,
      trimMat,
      legGeo,
      bootGeo,
      legMat,
      bootMat,
      headGeo,
      headMat,
      maskGeo,
      maskMat,
      eyeGeo,
      eyeMat,
      hoodGeo,
      tuftGeo,
      hoodMat,
      capeGeo,
      capeMat,
      emblemGeo,
      emblemMat,
      pipGeo,
      pipMat,
      this.trailGeo,
      this.trailMat,
    );
  }

  public setTransform(x: number, y: number, z: number, yaw: number): void {
    this.rootGroup.position.set(x, y, z);
    this.rootGroup.rotation.y = yaw;
  }

  public setState(nextState: TravelerAnimState): void {
    if (nextState === 'LAND' && this.state !== 'LAND') {
      this.landTimer = 0.22;
      this.squashTimer = LAND_SQUASH_DURATION;
    }
    this.state = nextState;
  }

  public triggerLanding(groundY: number, isWater: boolean): void {
    this.squashTimer = LAND_SQUASH_DURATION;
    this.landTimer = 0.22;
    const px = this.rootGroup.position.x;
    const pz = this.rootGroup.position.z;
    this.emitRipple(px, groundY, pz, isWater, 1.15);

    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + 0.35;
      this.emitDustMote(
        px + Math.cos(angle) * 0.14,
        groundY,
        pz + Math.sin(angle) * 0.14,
        Math.cos(angle) * 0.85,
        0.75 + (i % 2) * 0.25,
        Math.sin(angle) * 0.85,
        isWater,
        1.05,
      );
    }
  }

  public triggerJumpDust(groundY: number, isWater: boolean): void {
    const px = this.rootGroup.position.x;
    const pz = this.rootGroup.position.z;
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2 + this.rootGroup.rotation.y;
      this.emitDustMote(
        px + Math.cos(angle) * 0.12,
        groundY,
        pz + Math.sin(angle) * 0.12,
        Math.cos(angle) * 0.55,
        0.95 + i * 0.15,
        Math.sin(angle) * 0.55,
        isWater,
        0.95,
      );
    }
  }

  public emitDustMote(
    x: number,
    y: number,
    z: number,
    vx = 0,
    vy = 0.65,
    vz = 0,
    isWater = false,
    scale = 1.0,
  ): void {
    let slot: PooledDustMote | null = null;
    for (let i = 0; i < this.dustPool.length; i += 1) {
      if (!this.dustPool[i].active) {
        slot = this.dustPool[i];
        break;
      }
    }
    if (!slot) {
      slot = this.dustPool[this.dustCursor % this.dustPool.length];
      this.dustCursor += 1;
    }

    slot.active = true;
    slot.age = 0;
    slot.duration = isWater ? 0.52 : 0.6;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.startScale = scale;

    slot.mesh.position.set(x, y + 0.05, z);
    slot.mesh.scale.setScalar(scale);
    slot.mesh.material.color.set(isWater ? '#E0F6FF' : '#FFE89E');
    slot.mesh.material.opacity = 0.82;
    slot.mesh.visible = true;
  }

  public triggerCall(): void {
    this.callTimer = CALL_SPHERE_DURATION;
    this.starPulseTimer = STAR_PULSE_DURATION;
    this.callSphereMesh.position.set(
      this.rootGroup.position.x,
      this.rootGroup.position.y + 0.78,
      this.rootGroup.position.z,
    );
    this.callSphereMesh.scale.setScalar(0.35);
    this.callSphereMat.opacity = 0.42;
    this.callSphereMesh.visible = true;
  }

  public emitRipple(
    x: number,
    y: number,
    z: number,
    isWater: boolean,
    strength = 1.0,
  ): void {
    let slot: PooledRipple | null = null;
    for (let i = 0; i < this.ripplePool.length; i += 1) {
      if (!this.ripplePool[i].active) {
        slot = this.ripplePool[i];
        break;
      }
    }
    if (!slot) {
      slot = this.ripplePool[this.rippleCursor % this.ripplePool.length];
      this.rippleCursor += 1;
    }

    slot.active = true;
    slot.age = 0;
    slot.duration = isWater ? 0.85 : 0.46;
    slot.maxScale = (isWater ? 2.8 : 2.0) * strength;
    slot.baseOpacity = isWater ? 0.56 : 0.42;

    slot.mesh.position.set(x, y + 0.03, z);
    slot.mesh.scale.setScalar(0.45);
    slot.mesh.material.color.set(isWater ? '#AEE8F5' : '#FFF4C8');
    slot.mesh.material.opacity = slot.baseOpacity;
    slot.mesh.visible = true;
  }

  public setCapeStarCount(count: number): void {
    const clamped = Math.max(1, Math.min(5, Math.round(count)));
    for (let i = 0; i < this.starPips.length; i += 1) {
      this.starPips[i].visible = i < clamped;
    }
  }

  public update(
    delta: number,
    elapsed: number,
    horizontalSpeed: number,
    isGliding: boolean,
  ): void {
    const dt = Math.min(delta, 0.05);

    if (this.landTimer > 0) {
      this.landTimer = Math.max(0, this.landTimer - dt);
    }
    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt);
    }
    if (this.callTimer > 0) {
      this.callTimer = Math.max(0, this.callTimer - dt);
      const progress = 1 - this.callTimer / CALL_SPHERE_DURATION;
      const radius = 0.35 + (1 - Math.pow(1 - progress, 2.2)) * CALL_SPHERE_MAX_RADIUS;
      this.callSphereMesh.scale.setScalar(radius);
      this.callSphereMat.opacity = Math.sin(progress * Math.PI) * 0.38;
      if (this.callTimer <= 0) {
        this.callSphereMesh.visible = false;
        this.callSphereMat.opacity = 0;
      }
    }
    if (this.starPulseTimer > 0) {
      this.starPulseTimer = Math.max(0, this.starPulseTimer - dt);
      const pulse = Math.sin((this.starPulseTimer / STAR_PULSE_DURATION) * Math.PI);
      const mult = 1 + pulse * 0.78;
      for (let i = 0; i < this.starPips.length; i += 1) {
        this.starPips[i].scale.set(0.85 * mult, 1.25 * mult, 0.45 * mult);
      }
    } else {
      for (let i = 0; i < this.starPips.length; i += 1) {
        this.starPips[i].scale.set(0.85, 1.25, 0.45);
      }
    }

    for (let i = 0; i < this.ripplePool.length; i += 1) {
      const r = this.ripplePool[i];
      if (!r.active) continue;
      r.age += dt;
      const p = r.age / r.duration;
      if (p >= 1) {
        r.active = false;
        r.mesh.visible = false;
        r.mesh.material.opacity = 0;
      } else {
        const s = 0.45 + (1 - Math.pow(1 - p, 2)) * r.maxScale;
        r.mesh.scale.setScalar(s);
        r.mesh.material.opacity = r.baseOpacity * (1 - p);
      }
    }

    for (let i = 0; i < this.dustPool.length; i += 1) {
      const d = this.dustPool[i];
      if (!d.active) continue;
      d.age += dt;
      const p = d.age / d.duration;
      if (p >= 1) {
        d.active = false;
        d.mesh.visible = false;
        d.mesh.material.opacity = 0;
      } else {
        const damp = Math.exp(-3.2 * dt);
        d.vx *= damp;
        d.vz *= damp;
        d.vy = Math.max(0.18, d.vy - 0.55 * dt);
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.y += 2.4 * dt;
        d.mesh.scale.setScalar(d.startScale * (1 - 0.55 * p));
        d.mesh.material.opacity = 0.82 * (1 - p) * (1 - p);
      }
    }

    const activeState: TravelerAnimState =
      this.landTimer > 0 && this.state === 'IDLE' ? 'LAND' : this.state;

    // Wing spread 0 -> 1 when gliding
    const targetWingSpread = isGliding || activeState === 'GLIDE' ? 1 : 0;
    this.wingSpread = THREE.MathUtils.damp(this.wingSpread, targetWingSpread, 7.5, dt);

    // Body pose targets
    let targetBodyY = 0;
    let targetBodyPitch = 0;
    let targetScaleY = 1;
    let targetScaleXZ = 1;
    let targetCapePitch = 0.16;
    let leftLegRot = 0;
    let rightLegRot = 0;

    if (activeState === 'IDLE') {
      targetBodyY = Math.sin(elapsed * 2.2) * 0.025;
      targetCapePitch = 0.14 + Math.sin(elapsed * 1.8) * 0.04;
    } else if (activeState === 'RUN') {
      this.runCycle += dt * Math.max(7.5, horizontalSpeed * 2.1);
      targetBodyY = Math.abs(Math.sin(this.runCycle)) * 0.065;
      targetBodyPitch = THREE.MathUtils.clamp(horizontalSpeed * 0.035, 0.08, 0.24);
      targetCapePitch = 0.35 + Math.min(0.45, horizontalSpeed * 0.06);
      const stride = Math.sin(this.runCycle) * 0.68;
      leftLegRot = stride;
      rightLegRot = -stride;
    } else if (activeState === 'JUMP') {
      targetBodyPitch = -0.08;
      targetScaleY = 1.08;
      targetScaleXZ = 0.95;
      targetCapePitch = 0.45;
      leftLegRot = 0.28;
      rightLegRot = -0.22;
    } else if (activeState === 'GLIDE') {
      targetBodyY = Math.sin(elapsed * 3.1) * 0.04;
      targetBodyPitch = 0.42;
      targetCapePitch = 0.95;
      leftLegRot = -0.35;
      rightLegRot = -0.28;
    } else if (activeState === 'LAND') {
      targetBodyY = -0.06;
      targetScaleY = 0.86;
      targetScaleXZ = 1.1;
      targetCapePitch = 0.28;
    }

    // ~0.12s landing squash & stretch overrides scale smoothly even when running
    if (this.squashTimer > 0) {
      const t = 1 - this.squashTimer / LAND_SQUASH_DURATION;
      const squashAmt = Math.sin(t * Math.PI);
      targetScaleY = 1 - squashAmt * 0.22;
      targetScaleXZ = 1 + squashAmt * 0.15;
    }

    this.bodyPivot.position.y = THREE.MathUtils.damp(
      this.bodyPivot.position.y,
      targetBodyY,
      12,
      dt,
    );
    this.bodyPivot.rotation.x = THREE.MathUtils.damp(
      this.bodyPivot.rotation.x,
      targetBodyPitch,
      10,
      dt,
    );
    this.bodyPivot.scale.y = THREE.MathUtils.damp(this.bodyPivot.scale.y, targetScaleY, 22, dt);
    const nextScaleXZ = THREE.MathUtils.damp(this.bodyPivot.scale.x, targetScaleXZ, 22, dt);
    this.bodyPivot.scale.x = nextScaleXZ;
    this.bodyPivot.scale.z = nextScaleXZ;
    this.capePivot.rotation.x = THREE.MathUtils.damp(
      this.capePivot.rotation.x,
      targetCapePitch,
      9,
      dt,
    );

    this.leftLegPivot.rotation.x = THREE.MathUtils.damp(
      this.leftLegPivot.rotation.x,
      leftLegRot,
      14,
      dt,
    );
    this.rightLegPivot.rotation.x = THREE.MathUtils.damp(
      this.rightLegPivot.rotation.x,
      rightLegRot,
      14,
      dt,
    );

    this.updateCapeGeometry(elapsed, horizontalSpeed, isGliding);
    this.updateLightTrail(horizontalSpeed, isGliding);
  }

  private updateCapeGeometry(
    elapsed: number,
    horizontalSpeed: number,
    isGliding: boolean,
  ): void {
    const posAttr = this.capeMesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const waveFreq = isGliding ? 5.2 : 2.6 + Math.min(4.0, horizontalSpeed * 0.65);
    const waveAmp = isGliding ? 0.11 : 0.03 + Math.min(0.08, horizontalSpeed * 0.015);

    for (let i = 0; i < arr.length; i += 3) {
      const bx = this.capeBasePositions[i];
      const by = this.capeBasePositions[i + 1];
      const bz = this.capeBasePositions[i + 2];

      // 0 at shoulder, 1 at bottom hem
      const vNorm = Math.min(1, Math.abs(by) / CAPE_HEIGHT);
      const uNorm = bx / (CAPE_WIDTH * 0.5); // -1 .. +1

      // Wing spread widens hem and lifts outer edges into a Sky glider silhouette
      const spreadScale = 1 + this.wingSpread * 0.9 * vNorm;
      const wingLiftY = this.wingSpread * 0.24 * Math.abs(uNorm) * vNorm;

      const wave =
        Math.sin(elapsed * waveFreq - vNorm * 3.4 + uNorm * 1.4) *
        waveAmp *
        vNorm *
        (0.5 + 0.5 * vNorm);

      arr[i] = bx * spreadScale;
      arr[i + 1] = by + wingLiftY;
      arr[i + 2] = bz + wave - this.wingSpread * 0.12 * vNorm;
    }

    posAttr.needsUpdate = true;
    this.capeMesh.geometry.computeVertexNormals();
  }

  private updateLightTrail(horizontalSpeed: number, isGliding: boolean): void {
    this.capePivot.getWorldPosition(this.tmpWorldCape);
    this.tmpWorldCape.y -= 0.12;

    if (!this.trailInit) {
      for (let i = 0; i < TRAIL_POINTS; i += 1) {
        this.trailSpine[i].copy(this.tmpWorldCape);
      }
      this.trailInit = true;
    } else {
      for (let i = TRAIL_POINTS - 1; i > 0; i -= 1) {
        this.trailSpine[i].lerp(this.trailSpine[i - 1], 0.62);
      }
      this.trailSpine[0].copy(this.tmpWorldCape);
    }

    const activeTrail = isGliding || horizontalSpeed > 1.0;
    const baseHalfWidth = isGliding ? 0.19 : activeTrail ? 0.1 : 0.015;
    this.trailMat.opacity = isGliding ? 0.58 : activeTrail ? 0.34 : 0.08;

    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const p = this.trailSpine[i];
      const next = i < TRAIL_POINTS - 1 ? this.trailSpine[i + 1] : p;
      const prev = i > 0 ? this.trailSpine[i - 1] : p;
      this.tmpDir.subVectors(prev, next);
      if (this.tmpDir.lengthSq() < 1e-6) {
        this.tmpDir.set(0, 0, 1);
      } else {
        this.tmpDir.normalize();
      }
      this.tmpSide.crossVectors(this.tmpDir, this.upAxis).normalize();

      const taper = 1 - i / (TRAIL_POINTS - 1);
      const hw = baseHalfWidth * taper;

      const idx = i * 6;
      this.trailPositions[idx] = p.x - this.tmpSide.x * hw;
      this.trailPositions[idx + 1] = p.y - this.tmpSide.y * hw;
      this.trailPositions[idx + 2] = p.z - this.tmpSide.z * hw;

      this.trailPositions[idx + 3] = p.x + this.tmpSide.x * hw;
      this.trailPositions[idx + 4] = p.y + this.tmpSide.y * hw;
      this.trailPositions[idx + 5] = p.z + this.tmpSide.z * hw;
    }

    const attr = this.trailGeo.attributes.position as THREE.BufferAttribute;
    attr.needsUpdate = true;
  }

  public dispose(): void {
    this.scene.remove(this.rootGroup);
    this.scene.remove(this.trailMesh);
    this.scene.remove(this.callSphereMesh);
    for (let i = 0; i < this.ripplePool.length; i += 1) {
      this.scene.remove(this.ripplePool[i].mesh);
    }
    this.ripplePool.length = 0;
    for (let i = 0; i < this.dustPool.length; i += 1) {
      this.scene.remove(this.dustPool[i].mesh);
    }
    this.dustPool.length = 0;
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
