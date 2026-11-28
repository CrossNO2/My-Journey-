import * as THREE from 'three';

export type TravelerAnimState = 'IDLE' | 'RUN' | 'JUMP' | 'GLIDE' | 'LAND';

const TRAIL_POINTS = 24;
const CAPE_WIDTH = 0.9;
const CAPE_HEIGHT = 1.05;
const CAPE_SEG_X = 6;
const CAPE_SEG_Y = 8;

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

  private readonly scene: THREE.Scene;
  private readonly starPips: THREE.Mesh[] = [];
  private readonly capeBasePositions: Float32Array;
  private readonly trailGeo: THREE.BufferGeometry;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly trailMesh: THREE.Mesh;
  private readonly trailSpine: THREE.Vector3[] = [];
  private readonly trailPositions: Float32Array;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  private state: TravelerAnimState = 'IDLE';
  private wingSpread = 0;
  private runCycle = 0;
  private landTimer = 0;
  private trailInit = false;

  // Reusable scratch vectors to avoid per-frame allocations
  private readonly tmpWorldCape = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpSide = new THREE.Vector3();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.rootGroup.name = 'SkyTravelerRoot';
    this.rootGroup.add(this.bodyPivot);

    // ---- Torso ----
    const tunicMat = new THREE.MeshStandardMaterial({
      color: '#241D30',
      roughness: 0.78,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#FFF8E7',
      emissive: '#FFE89E',
      emissiveIntensity: 0.14,
      roughness: 0.55,
      flatShading: true,
    });
    const torsoGeo = new THREE.CylinderGeometry(0.14, 0.23, 0.54, 8);
    const torsoMesh = new THREE.Mesh(torsoGeo, tunicMat);
    torsoMesh.position.y = 0.67;
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.bodyPivot.add(torsoMesh);

    const collarGeo = new THREE.CylinderGeometry(0.165, 0.19, 0.09, 8);
    const collarMesh = new THREE.Mesh(collarGeo, trimMat);
    collarMesh.position.y = 0.91;
    collarMesh.castShadow = true;
    this.bodyPivot.add(collarMesh);

    // ---- Legs ----
    const legGeo = new THREE.CylinderGeometry(0.052, 0.04, 0.42, 6);
    legGeo.translate(0, -0.21, 0);
    const legMat = new THREE.MeshStandardMaterial({
      color: '#1A1625',
      roughness: 0.85,
      flatShading: true,
    });

    this.leftLegPivot.position.set(-0.085, 0.42, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, legMat);
    leftLegMesh.castShadow = true;
    this.leftLegPivot.add(leftLegMesh);

    this.rightLegPivot.position.set(0.085, 0.42, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, legMat);
    rightLegMesh.castShadow = true;
    this.rightLegPivot.add(rightLegMesh);

    this.bodyPivot.add(this.leftLegPivot, this.rightLegPivot);

    // ---- Head, Mask, Eyes & Minimal Hair Hood ----
    this.headGroup.position.set(0, 1.12, 0);
    this.bodyPivot.add(this.headGroup);

    const headGeo = new THREE.SphereGeometry(0.21, 12, 10);
    const headMat = new THREE.MeshStandardMaterial({
      color: '#1e1b2e',
      roughness: 0.72,
      flatShading: true,
    });
    const headSphere = new THREE.Mesh(headGeo, headMat);
    headSphere.castShadow = true;
    this.headGroup.add(headSphere);

    // Cream Sky mask on the +Z face
    const maskGeo = new THREE.SphereGeometry(0.165, 10, 8, 0, Math.PI, 0, Math.PI);
    const maskMat = new THREE.MeshStandardMaterial({
      color: '#fff8e7',
      emissive: '#fff8e7',
      emissiveIntensity: 0.12,
      roughness: 0.5,
      flatShading: true,
    });
    const maskMesh = new THREE.Mesh(maskGeo, maskMat);
    maskMesh.rotation.y = -Math.PI / 2;
    maskMesh.scale.set(0.55, 0.96, 0.88);
    maskMesh.position.set(0, -0.01, 0.125);
    this.headGroup.add(maskMesh);

    // 2 glowing eyes
    const eyeGeo = new THREE.SphereGeometry(0.026, 8, 6);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#FFE89E' });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.052, 0.01, 0.212);
    leftEye.scale.set(1.15, 0.85, 0.55);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.052, 0.01, 0.212);
    rightEye.scale.set(1.15, 0.85, 0.55);
    this.headGroup.add(leftEye, rightEye);

    // Minimal hair hood draping over crown & back
    const hoodGeo = new THREE.SphereGeometry(
      0.228,
      10,
      8,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.58,
    );
    const hoodMat = new THREE.MeshStandardMaterial({
      color: '#342A45',
      roughness: 0.82,
      flatShading: true,
      side: THREE.DoubleSide,
    });
    const hairHood = new THREE.Mesh(hoodGeo, hoodMat);
    hairHood.rotation.x = -0.22;
    hairHood.position.set(0, 0.02, -0.015);
    hairHood.castShadow = true;
    this.headGroup.add(hairHood);

    // ---- Cape (PlaneGeometry 0.9 x 1.05, 6 x 8) ----
    const capeGeo = new THREE.PlaneGeometry(CAPE_WIDTH, CAPE_HEIGHT, CAPE_SEG_X, CAPE_SEG_Y);
    // Shift so y = 0 is at the shoulder attachment and hem hangs down to -CAPE_HEIGHT
    capeGeo.translate(0, -CAPE_HEIGHT * 0.5, 0);
    const posAttr = capeGeo.attributes.position as THREE.BufferAttribute;
    this.capeBasePositions = new Float32Array(posAttr.array as Float32Array);

    const capeMat = new THREE.MeshStandardMaterial({
      color: '#D97B5C',
      emissive: '#8A3E2E',
      emissiveIntensity: 0.2,
      roughness: 0.72,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    this.capeMesh = new THREE.Mesh(capeGeo, capeMat);
    this.capeMesh.castShadow = true;
    this.capePivot.position.set(0, 0.9, -0.14);
    this.capePivot.add(this.capeMesh);
    this.bodyPivot.add(this.capePivot);

    // ---- 1-5 Cape Star Pips ----
    const pipGeo = new THREE.OctahedronGeometry(0.036, 0);
    const pipMat = new THREE.MeshBasicMaterial({ color: '#FFF4C8' });
    for (let i = 0; i < 5; i += 1) {
      const pip = new THREE.Mesh(pipGeo, pipMat);
      pip.scale.set(0.85, 1.25, 0.45);
      pip.position.set(0, -0.16 - i * 0.13, -0.045);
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

    this.disposables.push(
      torsoGeo,
      tunicMat,
      collarGeo,
      trimMat,
      legGeo,
      legMat,
      headGeo,
      headMat,
      maskGeo,
      maskMat,
      eyeGeo,
      eyeMat,
      hoodGeo,
      hoodMat,
      capeGeo,
      capeMat,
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
    }
    this.state = nextState;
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

    const activeState: TravelerAnimState =
      this.landTimer > 0 && this.state === 'IDLE' ? 'LAND' : this.state;

    // Wing spread 0 -> 1 when gliding
    const targetWingSpread = isGliding || activeState === 'GLIDE' ? 1 : 0;
    this.wingSpread = THREE.MathUtils.damp(this.wingSpread, targetWingSpread, 7.5, dt);

    // Body pose targets
    let targetBodyY = 0;
    let targetBodyPitch = 0;
    let targetScaleY = 1;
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
      targetScaleY = 1.06;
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
      targetScaleY = 0.9;
      targetCapePitch = 0.28;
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
    this.bodyPivot.scale.y = THREE.MathUtils.damp(this.bodyPivot.scale.y, targetScaleY, 14, dt);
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
    for (const item of this.disposables) {
      item.dispose();
    }
    this.disposables.length = 0;
  }
}
