import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export type CameraMode =
  | 'OVERVIEW'
  | 'FLY_TO_ISLAND'
  | 'THIRD_PERSON_FOLLOW'
  | 'TIME_LAPSE';

export interface TimeLapseStop {
  id: string;
  targetPos: THREE.Vector3;
  facingYaw: number;
  distance?: number;
}

export const WORLD_OVERVIEW_POS_DESKTOP = new THREE.Vector3(0, 30, 50);
export const WORLD_OVERVIEW_TARGET = new THREE.Vector3(0, 0.4, -2.5);

export interface OverviewCameraSpec {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  distance: number;
}

export function computeOverviewCamera(
  aspect: number,
  worldWidth = 42,
  worldDepth = 34,
): OverviewCameraSpec {
  const safeAspect = Math.max(aspect, 0.25);
  const isPortrait = safeAspect < 0.85;
  const target = WORLD_OVERVIEW_TARGET.clone();

  if (!isPortrait) {
    return {
      pos: WORLD_OVERVIEW_POS_DESKTOP.clone(),
      target,
      fov: 42,
      distance: WORLD_OVERVIEW_POS_DESKTOP.distanceTo(target),
    };
  }

  const vFov = 52;
  const vFovRad = THREE.MathUtils.degToRad(vFov);
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * safeAspect);
  const distForWidth = (worldWidth * 0.575) / Math.tan(hFovRad / 2);
  const distForDepth = (worldDepth * 0.6) / Math.tan(vFovRad / 2);
  const distance = Math.max(distForWidth, distForDepth);

  const elevationAngle = THREE.MathUtils.degToRad(46);
  const azimuthAngle = THREE.MathUtils.degToRad(26);
  const horizDist = distance * Math.cos(elevationAngle);

  const pos = new THREE.Vector3(
    target.x + horizDist * Math.sin(azimuthAngle),
    target.y + distance * Math.sin(elevationAngle),
    target.z + horizDist * Math.cos(azimuthAngle),
  );

  return { pos, target, fov: vFov, distance };
}

const MIN_PITCH = THREE.MathUtils.degToRad(8);
const MAX_PITCH = THREE.MathUtils.degToRad(58);
const MIN_DIST = 6.5;
const MAX_DIST = 14.0;

export interface CameraUpdateContext {
  travelerPos: THREE.Vector3;
  travelerVel: THREE.Vector3;
  travelerYaw?: number;
  isGliding: boolean;
  detailOpen: boolean;
  isMobile: boolean;
  viewportWidth: number;
  viewportHeight: number;
  baseFov: number;
}

export class CameraDirector {
  public mode: CameraMode = 'OVERVIEW';

  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly domElement: HTMLElement;

  private orbitYaw = 0;
  private orbitPitch = THREE.MathUtils.degToRad(19);
  private orbitDistance = 8.6;
  private glideDistOffset = 0;
  private flyElapsed = 0;

  private readonly lookTarget = new THREE.Vector3();
  private readonly desiredLookTarget = new THREE.Vector3();
  private readonly desiredCamPos = new THREE.Vector3();

  private overviewFly: { active: boolean; pos: THREE.Vector3; target: THREE.Vector3 } = {
    active: false,
    pos: WORLD_OVERVIEW_POS_DESKTOP.clone(),
    target: WORLD_OVERVIEW_TARGET.clone(),
  };

  // Hybrid drag / touch-swipe state for THIRD_PERSON_FOLLOW
  private activeOrbitPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private viewOffsetApplied = false;

  // TIME_LAPSE tour state
  private timeLapseStops: TimeLapseStop[] = [];
  private timeLapseIndex = 0;
  private timeLapsePhase: 'FLY' | 'HOLD' = 'FLY';
  private timeLapseElapsed = 0;
  private timeLapsePrevMode: CameraMode = 'OVERVIEW';
  private timeLapseSavedOrbitYaw = 0;
  private timeLapseSavedOrbitPitch = THREE.MathUtils.degToRad(24);
  private timeLapseSavedOrbitDist = 9.5;
  private timeLapseOnStopChange?: (index: number) => void;
  private timeLapseOnComplete?: () => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    controls: OrbitControls,
    domElement: HTMLElement,
  ) {
    this.camera = camera;
    this.controls = controls;
    this.domElement = domElement;

    this.controls.addEventListener('start', this.handleControlsStart);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.domElement.addEventListener('pointerup', this.handlePointerEnd);
    this.domElement.addEventListener('pointercancel', this.handlePointerEnd);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  private handleControlsStart = (): void => {
    this.overviewFly.active = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.mode === 'OVERVIEW' || this.mode === 'TIME_LAPSE') return;
    if (this.activeOrbitPointerId !== null) return;

    // On touch devices, reserve left half for virtual joystick; orbit with right-half swipe
    if (e.pointerType === 'touch') {
      const rect = this.domElement.getBoundingClientRect();
      if (e.clientX < rect.left + rect.width * 0.42) {
        return;
      }
    }

    this.activeOrbitPointerId = e.pointerId;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.mode === 'OVERVIEW' || this.mode === 'TIME_LAPSE') return;
    if (e.pointerId !== this.activeOrbitPointerId) return;

    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    const sensitivity = e.pointerType === 'touch' ? 0.0075 : 0.0055;
    this.orbitYaw -= dx * sensitivity;
    this.orbitPitch = THREE.MathUtils.clamp(
      this.orbitPitch + dy * sensitivity,
      MIN_PITCH,
      MAX_PITCH,
    );
  };

  private handlePointerEnd = (e: PointerEvent): void => {
    if (e.pointerId === this.activeOrbitPointerId) {
      this.activeOrbitPointerId = null;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.mode === 'OVERVIEW' || this.mode === 'TIME_LAPSE') return;
    e.preventDefault();
    this.orbitDistance = THREE.MathUtils.clamp(
      this.orbitDistance + e.deltaY * 0.006,
      MIN_DIST,
      MAX_DIST,
    );
  };

  public enterOverview(aspect: number, instant = false): void {
    this.mode = 'OVERVIEW';
    this.activeOrbitPointerId = null;
    this.controls.enabled = true;
    this.clearViewOffsetIfNeeded();

    const spec = computeOverviewCamera(aspect);
    if (instant) {
      this.overviewFly.active = false;
      this.camera.position.copy(spec.pos);
      this.controls.target.copy(spec.target);
      this.controls.update();
    } else {
      this.overviewFly = {
        active: true,
        pos: spec.pos,
        target: spec.target,
      };
    }
  }

  public triggerOverviewResizeFly(aspect: number): void {
    if (this.mode !== 'OVERVIEW') return;
    const spec = computeOverviewCamera(aspect);
    this.overviewFly = {
      active: true,
      pos: spec.pos,
      target: spec.target,
    };
  }

  public enterIsland(
    travelerPos: THREE.Vector3,
    travelerYaw: number,
    instant = false,
  ): void {
    this.overviewFly.active = false;
    this.controls.enabled = false;
    this.activeOrbitPointerId = null;
    this.flyElapsed = 0;

    // Position camera behind the traveler's facing direction
    this.orbitYaw = travelerYaw + Math.PI;
    this.orbitPitch = THREE.MathUtils.degToRad(19);
    this.orbitDistance = 8.6;

    this.lookTarget.set(travelerPos.x, travelerPos.y + 1.35, travelerPos.z);

    if (instant) {
      this.mode = 'THIRD_PERSON_FOLLOW';
      this.computeDesiredFollowPos(this.lookTarget, this.orbitDistance, this.desiredCamPos);
      this.camera.position.copy(this.desiredCamPos);
      this.camera.lookAt(this.lookTarget);
    } else {
      this.mode = 'FLY_TO_ISLAND';
    }
  }

  public startTimeLapse(
    stops: TimeLapseStop[],
    onStopChange: (index: number) => void,
    onComplete: () => void,
  ): boolean {
    if (stops.length === 0) return false;

    if (this.mode !== 'TIME_LAPSE') {
      this.timeLapsePrevMode =
        this.mode === 'FLY_TO_ISLAND' ? 'THIRD_PERSON_FOLLOW' : this.mode;
      this.timeLapseSavedOrbitYaw = this.orbitYaw;
      this.timeLapseSavedOrbitPitch = this.orbitPitch;
      this.timeLapseSavedOrbitDist = this.orbitDistance;
    }

    if (this.timeLapsePrevMode === 'OVERVIEW') {
      this.lookTarget.copy(this.controls.target);
    }

    this.mode = 'TIME_LAPSE';
    this.overviewFly.active = false;
    this.controls.enabled = false;
    this.activeOrbitPointerId = null;
    this.clearViewOffsetIfNeeded();

    this.timeLapseStops = stops;
    this.timeLapseIndex = 0;
    this.timeLapsePhase = 'FLY';
    this.timeLapseElapsed = 0;
    this.timeLapseOnStopChange = onStopChange;
    this.timeLapseOnComplete = onComplete;

    this.orbitYaw = stops[0].facingYaw + 0.32;
    this.orbitPitch = THREE.MathUtils.degToRad(22);
    this.orbitDistance = stops[0].distance ?? 6.8;

    onStopChange(0);
    return true;
  }

  public exitTimeLapse(restore?: {
    travelerPos?: THREE.Vector3;
    travelerYaw?: number;
    aspect?: number;
  }): void {
    if (this.mode !== 'TIME_LAPSE') return;

    const prevMode = this.timeLapsePrevMode;
    this.orbitYaw = this.timeLapseSavedOrbitYaw;
    this.orbitPitch = this.timeLapseSavedOrbitPitch;
    this.orbitDistance = this.timeLapseSavedOrbitDist;

    this.timeLapseStops = [];
    this.timeLapseOnStopChange = undefined;
    this.timeLapseOnComplete = undefined;

    if (prevMode === 'THIRD_PERSON_FOLLOW' && restore?.travelerPos) {
      this.enterIsland(restore.travelerPos, restore.travelerYaw ?? 0, false);
    } else {
      this.enterOverview(restore?.aspect ?? this.camera.aspect, false);
    }
  }

  private computeDesiredFollowPos(
    target: THREE.Vector3,
    dist: number,
    out: THREE.Vector3,
  ): void {
    const horiz = dist * Math.cos(this.orbitPitch);
    const vert = dist * Math.sin(this.orbitPitch);
    out.set(
      target.x + horiz * Math.sin(this.orbitYaw),
      target.y + vert,
      target.z + horiz * Math.cos(this.orbitYaw),
    );
  }

  private clearViewOffsetIfNeeded(): void {
    if (this.viewOffsetApplied) {
      this.camera.clearViewOffset();
      this.camera.updateProjectionMatrix();
      this.viewOffsetApplied = false;
    }
  }

  public update(delta: number, ctx: CameraUpdateContext): void {
    const dt = Math.min(delta, 0.05);

    // 1. Dynamic FOV (boost +4 deg while gliding in Island Mode)
    const targetFov =
      this.mode !== 'OVERVIEW' && this.mode !== 'TIME_LAPSE' && ctx.isGliding
        ? ctx.baseFov + 4
        : ctx.baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
      this.camera.updateProjectionMatrix();
    }

    // 2. Mobile bottom-sheet view offset so traveler remains visible above sheet
    if (
      this.mode !== 'OVERVIEW' &&
      this.mode !== 'TIME_LAPSE' &&
      ctx.detailOpen &&
      ctx.isMobile
    ) {
      const w = Math.max(1, Math.round(ctx.viewportWidth));
      const h = Math.max(1, Math.round(ctx.viewportHeight));
      const yOffset = Math.round(h * 0.16);
      this.camera.setViewOffset(w, h, 0, yOffset, w, h);
      this.viewOffsetApplied = true;
    } else {
      this.clearViewOffsetIfNeeded();
    }

    // 3. Mode-specific camera update
    if (this.mode === 'OVERVIEW') {
      if (this.overviewFly.active) {
        const alpha = 1 - Math.exp(-5.5 * dt);
        this.camera.position.lerp(this.overviewFly.pos, alpha);
        this.controls.target.lerp(this.overviewFly.target, alpha);
        if (
          this.camera.position.distanceTo(this.overviewFly.pos) < 0.08 &&
          this.controls.target.distanceTo(this.overviewFly.target) < 0.08
        ) {
          this.overviewFly.active = false;
        }
      }
      this.controls.update();
      return;
    }

    if (this.mode === 'TIME_LAPSE') {
      const stop = this.timeLapseStops[this.timeLapseIndex];
      if (!stop) {
        const done = this.timeLapseOnComplete;
        this.exitTimeLapse({
          travelerPos: ctx.travelerPos,
          travelerYaw: ctx.travelerYaw,
          aspect: ctx.viewportWidth / Math.max(1, ctx.viewportHeight),
        });
        done?.();
        return;
      }

      this.timeLapseElapsed += dt;
      // Gentle slow orbit drift around structure
      this.orbitYaw += dt * 0.24;

      this.desiredLookTarget.set(
        stop.targetPos.x,
        stop.targetPos.y + 1.15,
        stop.targetPos.z,
      );
      this.lookTarget.x = THREE.MathUtils.damp(
        this.lookTarget.x,
        this.desiredLookTarget.x,
        4.2,
        dt,
      );
      this.lookTarget.y = THREE.MathUtils.damp(
        this.lookTarget.y,
        this.desiredLookTarget.y,
        4.2,
        dt,
      );
      this.lookTarget.z = THREE.MathUtils.damp(
        this.lookTarget.z,
        this.desiredLookTarget.z,
        4.2,
        dt,
      );

      const stopDist = (stop.distance ?? 6.8) + (ctx.isMobile ? 1.4 : 0);
      this.orbitDistance = THREE.MathUtils.damp(this.orbitDistance, stopDist, 4.5, dt);
      this.computeDesiredFollowPos(this.lookTarget, this.orbitDistance, this.desiredCamPos);

      const flyAlpha = 1 - Math.exp(-(this.timeLapsePhase === 'FLY' ? 4.0 : 5.5) * dt);
      this.camera.position.lerp(this.desiredCamPos, flyAlpha);
      this.camera.lookAt(this.lookTarget);

      if (this.timeLapsePhase === 'FLY') {
        if (
          (this.camera.position.distanceTo(this.desiredCamPos) < 0.85 &&
            this.timeLapseElapsed >= 0.7) ||
          this.timeLapseElapsed >= 1.25
        ) {
          this.timeLapsePhase = 'HOLD';
          this.timeLapseElapsed = 0;
        }
      } else if (this.timeLapseElapsed >= 2.5) {
        const nextIdx = this.timeLapseIndex + 1;
        if (nextIdx >= this.timeLapseStops.length) {
          const done = this.timeLapseOnComplete;
          this.exitTimeLapse({
            travelerPos: ctx.travelerPos,
            aspect: ctx.viewportWidth / Math.max(1, ctx.viewportHeight),
          });
          done?.();
          return;
        }
        this.timeLapseIndex = nextIdx;
        this.timeLapsePhase = 'FLY';
        this.timeLapseElapsed = 0;
        this.orbitYaw = this.timeLapseStops[nextIdx].facingYaw + 0.32;
        this.timeLapseOnStopChange?.(nextIdx);
      }
      return;
    }

    // Island Modes: FLY_TO_ISLAND & THIRD_PERSON_FOLLOW
    const targetGlideOffset = ctx.isGliding ? 3.2 : 0;
    this.glideDistOffset = THREE.MathUtils.damp(
      this.glideDistOffset,
      targetGlideOffset,
      4.5,
      dt,
    );
    const effectiveDist = this.orbitDistance + this.glideDistOffset;

    this.desiredLookTarget.set(
      ctx.travelerPos.x + ctx.travelerVel.x * 0.18,
      ctx.travelerPos.y + 1.35,
      ctx.travelerPos.z + ctx.travelerVel.z * 0.18,
    );

    const targetLambda = this.mode === 'FLY_TO_ISLAND' ? 6.5 : 11;
    this.lookTarget.x = THREE.MathUtils.damp(
      this.lookTarget.x,
      this.desiredLookTarget.x,
      targetLambda,
      dt,
    );
    this.lookTarget.y = THREE.MathUtils.damp(
      this.lookTarget.y,
      this.desiredLookTarget.y,
      targetLambda,
      dt,
    );
    this.lookTarget.z = THREE.MathUtils.damp(
      this.lookTarget.z,
      this.desiredLookTarget.z,
      targetLambda,
      dt,
    );

    this.computeDesiredFollowPos(this.lookTarget, effectiveDist, this.desiredCamPos);

    if (this.mode === 'FLY_TO_ISLAND') {
      this.flyElapsed += dt;
      const flyAlpha = 1 - Math.exp(-5.8 * dt);
      this.camera.position.lerp(this.desiredCamPos, flyAlpha);
      this.camera.lookAt(this.lookTarget);

      if (
        this.camera.position.distanceTo(this.desiredCamPos) < 0.45 ||
        this.flyElapsed > 1.15
      ) {
        this.mode = 'THIRD_PERSON_FOLLOW';
      }
    } else {
      const followAlpha = 1 - Math.exp(-10 * dt);
      this.camera.position.lerp(this.desiredCamPos, followAlpha);
      this.camera.lookAt(this.lookTarget);
    }
  }

  public dispose(): void {
    this.clearViewOffsetIfNeeded();
    this.controls.removeEventListener('start', this.handleControlsStart);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.domElement.removeEventListener('pointerup', this.handlePointerEnd);
    this.domElement.removeEventListener('pointercancel', this.handlePointerEnd);
    this.domElement.removeEventListener('wheel', this.handleWheel);
  }
}
