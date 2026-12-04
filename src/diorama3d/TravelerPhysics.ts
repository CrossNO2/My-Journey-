import * as THREE from 'three';
import { ISLAND_TOPOLOGY, resolveGroundHeight } from '../data/worldTopology';
import { emitNearbyMilestone, travelerLiveState } from '../store/travelerBridge';
import type { IslandId } from '../types/journey';
import { proceduralSfx } from '../utils/proceduralSfx';
import type { StarlightMote, TeleportPortal, UpdraftCurrent } from './sceneBuilder';
import type { SkyTraveler, TravelerAnimState, TravelerEmote } from './SkyTraveler';
import type { BuiltStructure } from './StructureFactory';

const TRAVELER_RADIUS = 0.34;
const RUN_SPEED = 5.6;
const GLIDE_SPEED = 7.4;
const WATER_SKIM_SPEED = 4.5;
const GRAVITY = -18.5;
const JUMP_IMPULSE = 7.2;
const GLIDE_UPDRAFT_MAX_VY = 1.85;
const GLIDE_SINK_MIN_VY = -1.35;
const MAX_GLIDE_UPDRAFT_FUEL = 2.4;

function isTypingInForm(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

export interface TravelerPhysicsOptions {
  onInteract: (milestoneId: string) => void;
  onTeleport?: (toIsland: IslandId) => void;
  onNearbyPortalChange?: (portal: TeleportPortal | null) => void;
  onCall?: () => void;
  onEmote?: (emote: TravelerEmote) => void;
  onEmoteCancel?: () => void;
  onStarCountChange?: (collected: number, total: number) => void;
}

export class TravelerPhysics {
  public readonly position = new THREE.Vector3();
  public readonly velocity = new THREE.Vector3();
  public yaw = 0;
  public isGliding = false;
  public onGround = true;
  public currentIslandId: IslandId = 'foundation';
  public currentTier = 0;

  private readonly keysDown = new Set<string>();
  private readonly onInteract: (milestoneId: string) => void;
  private readonly onTeleport?: (toIsland: IslandId) => void;
  private readonly onNearbyPortalChange?: (portal: TeleportPortal | null) => void;
  private readonly onCall?: () => void;
  private readonly onEmote?: (emote: TravelerEmote) => void;
  private readonly onEmoteCancel?: () => void;
  private readonly onStarCountChange?: (collected: number, total: number) => void;

  private prevJumpHeld = false;
  private glideFuel = MAX_GLIDE_UPDRAFT_FUEL;
  private wasOnGround = true;
  private wasGliding = false;
  private waterRippleCooldown = 0;
  private footstepDustCooldown = 0;
  private footstepSide = 1;
  private updraftSfxCooldown = 0;
  private starComboCount = 0;
  private starComboTimer = 0;
  private lastStarCollected = -1;
  private lastStarTotal = -1;
  private lastStarIsland: IslandId | null = null;
  private autoNavTarget: THREE.Vector3 | null = null;
  private lastNearestId: string | null = null;
  private lastNearbyPortal: TeleportPortal | null = null;
  private inputPaused = false;

  // Scratch vectors
  private readonly camForward = new THREE.Vector3();
  private readonly camRight = new THREE.Vector3();
  private readonly moveDir = new THREE.Vector3();
  private readonly upAxis = new THREE.Vector3(0, 1, 0);

  constructor(options: TravelerPhysicsOptions) {
    this.onInteract = options.onInteract;
    this.onTeleport = options.onTeleport;
    this.onNearbyPortalChange = options.onNearbyPortalChange;
    this.onCall = options.onCall;
    this.onEmote = options.onEmote;
    this.onEmoteCancel = options.onEmoteCancel;
    this.onStarCountChange = options.onStarCountChange;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.inputPaused || isTypingInForm(e.target)) return;
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    this.keysDown.add(code);

    if (code === 'KeyE' && !e.repeat) {
      if (this.lastNearbyPortal !== null) {
        this.onTeleport?.(this.lastNearbyPortal.toIsland);
      } else if (this.lastNearestId !== null) {
        this.onInteract(this.lastNearestId);
      }
    } else if (code === 'KeyC' && !e.repeat) {
      this.onCall?.();
    } else if (code === 'Digit1' && !e.repeat) {
      this.onEmote?.('wave');
    } else if (code === 'Digit2' && !e.repeat) {
      this.onEmote?.('sit');
    } else if (code === 'Digit3' && !e.repeat) {
      this.onEmote?.('spin');
    } else if (code === 'Digit4' && !e.repeat) {
      this.onEmote?.('bow');
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keysDown.clear();
  };

  public setInputPaused(paused: boolean): void {
    this.inputPaused = paused;
    if (paused) {
      this.keysDown.clear();
      this.autoNavTarget = null;
      this.prevJumpHeld = false;
      travelerLiveState.activeInput.moveX = 0;
      travelerLiveState.activeInput.moveZ = 0;
      travelerLiveState.activeInput.jumpHeld = false;
    }
  }

  public isInputPaused(): boolean {
    return this.inputPaused;
  }

  public setAutoNavTarget(frontPos: THREE.Vector3): void {
    if (this.inputPaused) return;
    this.autoNavTarget = frontPos.clone();
  }

  public clearAutoNavTarget(): void {
    this.autoNavTarget = null;
  }

  public spawnAtWorld(
    islandId: IslandId,
    x: number,
    y: number,
    z: number,
    yaw: number,
  ): void {
    this.currentIslandId = islandId;
    const resolved = resolveGroundHeight(islandId, x, z, y + 0.35);
    this.currentTier = resolved.tier >= 0 ? resolved.tier : 0;
    this.velocity.set(0, 0, 0);
    this.autoNavTarget = null;
    this.position.set(x, resolved.groundY, z);
    this.onGround = true;
    this.wasOnGround = true;
    this.isGliding = false;
    this.glideFuel = MAX_GLIDE_UPDRAFT_FUEL;
    this.yaw = yaw;
    this.writeLiveState();
  }

  public spawnAtUV(
    islandId: IslandId,
    u: number,
    v: number,
    tier?: number,
    dropFromSky = false,
  ): void {
    this.currentIslandId = islandId;
    const topo = ISLAND_TOPOLOGY[islandId];
    const x = topo.center3D.x + u * topo.radius3D;
    const z = topo.center3D.z + v * topo.radius3D;

    const targetTier = tier ?? topo.spawnUV.tier;
    const platform = topo.platforms.find((p) => p.tier === targetTier);
    const preferredY = platform
      ? topo.center3D.y + platform.centerOffset.y + 0.25
      : undefined;

    const resolved = resolveGroundHeight(islandId, x, z, preferredY);
    this.currentTier = resolved.tier >= 0 ? resolved.tier : targetTier;
    this.velocity.set(0, 0, 0);
    this.autoNavTarget = null;

    if (dropFromSky) {
      this.position.set(x, resolved.groundY + 4.5, z);
      this.velocity.y = -1.2;
      this.onGround = false;
      this.wasOnGround = false;
      this.isGliding = true;
      this.glideFuel = 0;
    } else {
      this.position.set(x, resolved.groundY, z);
      this.onGround = true;
      this.wasOnGround = true;
      this.isGliding = false;
      this.glideFuel = MAX_GLIDE_UPDRAFT_FUEL;
    }

    this.yaw = travelerLiveState.yaw;
    this.writeLiveState();
  }

  public update(
    delta: number,
    elapsed: number,
    camera: THREE.Camera,
    traveler: SkyTraveler,
    structures: Map<string, BuiltStructure>,
    activeIslandId: IslandId | null,
    portals: TeleportPortal[] = [],
    updrafts: UpdraftCurrent[] = [],
    starlightMotes: StarlightMote[] = [],
    onCollectStar?: (id: string) => void,
  ): void {
    if (activeIslandId === null) {
      if (this.lastNearestId !== null) {
        this.lastNearestId = null;
        emitNearbyMilestone(null);
      }
      if (this.lastNearbyPortal !== null) {
        this.lastNearbyPortal.setGlow(0);
        this.lastNearbyPortal = null;
        this.onNearbyPortalChange?.(null);
      }
      if (this.lastStarIsland !== null) {
        this.lastStarIsland = null;
        this.lastStarCollected = -1;
        this.lastStarTotal = -1;
      }
      proceduralSfx.updateFlightWind(false, 0, 0);
      return;
    }

    if (this.currentIslandId !== activeIslandId) {
      this.currentIslandId = activeIslandId;
    }

    const dt = Math.min(delta, 0.05);
    if (this.updraftSfxCooldown > 0) {
      this.updraftSfxCooldown = Math.max(0, this.updraftSfxCooldown - dt);
    }
    if (this.starComboTimer > 0) {
      this.starComboTimer = Math.max(0, this.starComboTimer - dt);
      if (this.starComboTimer === 0) {
        this.starComboCount = 0;
      }
    }
    const topo = ISLAND_TOPOLOGY[this.currentIslandId];

    // 1. Gather manual input (Keyboard + Virtual Joystick)
    let inputX = this.inputPaused ? 0 : travelerLiveState.activeInput.moveX;
    let inputZ = this.inputPaused ? 0 : travelerLiveState.activeInput.moveZ;

    if (!this.inputPaused) {
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) inputX -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) inputX += 1;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) inputZ -= 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) inputZ += 1;
    }

    const inputLen = Math.hypot(inputX, inputZ);
    if (inputLen > 1) {
      inputX /= inputLen;
      inputZ /= inputLen;
    }

    const jumpHeld = this.inputPaused
      ? false
      : this.keysDown.has('Space') || travelerLiveState.activeInput.jumpHeld;
    const jumpJustPressed = jumpHeld && !this.prevJumpHeld;
    this.prevJumpHeld = jumpHeld;

    const hasManualInput = inputLen > 0.08 || jumpJustPressed;
    if (hasManualInput && this.autoNavTarget) {
      this.autoNavTarget = null;
    }
    if (hasManualInput || this.autoNavTarget !== null) {
      if (traveler.cancelEmote()) {
        this.onEmoteCancel?.();
      }
    }

    // 2. Compute horizontal desired movement relative to camera XZ
    this.moveDir.set(0, 0, 0);

    if (inputLen > 0.08) {
      camera.getWorldDirection(this.camForward);
      this.camForward.y = 0;
      if (this.camForward.lengthSq() < 1e-6) {
        this.camForward.set(0, 0, -1);
      } else {
        this.camForward.normalize();
      }
      this.camRight.crossVectors(this.camForward, this.upAxis).normalize();

      // inputZ < 0 means forward (W / ArrowUp / joystick up)
      this.moveDir
        .addScaledVector(this.camRight, inputX)
        .addScaledVector(this.camForward, -inputZ);
    } else if (this.autoNavTarget) {
      const dx = this.autoNavTarget.x - this.position.x;
      const dz = this.autoNavTarget.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.45) {
        this.autoNavTarget = null;
      } else {
        this.moveDir.set(dx / dist, 0, dz / dist);
      }
    }

    const moveMag = Math.min(1, this.moveDir.length());
    if (moveMag > 1e-4) {
      this.moveDir.normalize();
    }

    // 3. Updraft Wind Currents + Jump & Glide vertical physics
    let inUpdraft = false;
    for (let i = 0; i < updrafts.length; i += 1) {
      const u = updrafts[i];
      if (u.islandId !== this.currentIslandId) continue;
      if (this.position.y < u.position.y - 0.6 || this.position.y > u.topY) continue;
      const distSq =
        (this.position.x - u.position.x) * (this.position.x - u.position.x) +
        (this.position.z - u.position.z) * (this.position.z - u.position.z);
      if (distSq <= u.radius * u.radius) {
        inUpdraft = true;
        break;
      }
    }

    let jumpedThisFrame = false;
    if (inUpdraft) {
      this.onGround = false;
      this.isGliding = true;
      this.glideFuel = MAX_GLIDE_UPDRAFT_FUEL;
      this.velocity.y = Math.min(
        7.2,
        THREE.MathUtils.damp(Math.max(this.velocity.y, 2.6), 7.2, 6.2, dt),
      );
      if (this.updraftSfxCooldown <= 0) {
        proceduralSfx.unlock();
        proceduralSfx.playUpdraftBoost();
        this.updraftSfxCooldown = 1.4;
      }
    } else if (this.onGround) {
      this.glideFuel = MAX_GLIDE_UPDRAFT_FUEL;
      this.isGliding = false;
      if (jumpJustPressed) {
        this.velocity.y = JUMP_IMPULSE;
        this.onGround = false;
        jumpedThisFrame = true;
      }
    } else {
      if (jumpHeld) {
        this.isGliding = true;
        if (this.glideFuel > 0) {
          this.glideFuel = Math.max(0, this.glideFuel - dt);
          this.velocity.y = Math.min(
            this.velocity.y + 16.0 * dt,
            GLIDE_UPDRAFT_MAX_VY,
          );
        } else {
          this.velocity.y = Math.max(
            this.velocity.y + GRAVITY * 0.25 * dt,
            GLIDE_SINK_MIN_VY,
          );
        }
      } else {
        this.isGliding = false;
        this.velocity.y += GRAVITY * dt;
      }
    }

    // 4. Horizontal velocity & soft wind boundary outside islandBoundaryRadius
    const groundProbe = resolveGroundHeight(
      this.currentIslandId,
      this.position.x,
      this.position.z,
      this.position.y,
    );
    const maxSpeed = this.isGliding
      ? GLIDE_SPEED
      : groundProbe.isWater
        ? WATER_SKIM_SPEED
        : RUN_SPEED;

    const targetVx = this.moveDir.x * maxSpeed * moveMag;
    const targetVz = this.moveDir.z * maxSpeed * moveMag;
    const accelLambda = this.onGround ? 14 : 7.5;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, accelLambda, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, accelLambda, dt);

    // Soft wind pushback beyond islandBoundaryRadius
    const relX = this.position.x - topo.center3D.x;
    const relZ = this.position.z - topo.center3D.z;
    const radialDist = Math.hypot(relX, relZ);
    const softEdge = topo.islandBoundaryRadius;
    if (radialDist > softEdge && radialDist > 1e-4) {
      const excess = radialDist - softEdge;
      const nx = relX / radialDist;
      const nz = relZ / radialDist;
      const windForce = Math.min(18, excess * 9.5);
      this.velocity.x -= nx * windForce * dt;
      this.velocity.z -= nz * windForce * dt;
      if (radialDist > softEdge + 2.2) {
        this.position.x = topo.center3D.x + nx * (softEdge + 2.2);
        this.position.z = topo.center3D.z + nz * (softEdge + 2.2);
      }
    }

    // Integrate position
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.velocity.y * dt;

    // 5. Structure collision pushout
    structures.forEach((struct) => {
      if (Math.abs(this.position.y - struct.worldPos.y) > 2.2) return;
      const dx = this.position.x - struct.worldPos.x;
      const dz = this.position.z - struct.worldPos.z;
      const dist = Math.hypot(dx, dz);
      const minDist = struct.collisionRadius + TRAVELER_RADIUS;
      if (dist < minDist) {
        if (dist > 1e-4) {
          const push = minDist - dist;
          this.position.x += (dx / dist) * push;
          this.position.z += (dz / dist) * push;
        } else {
          this.position.z += minDist;
        }
      }
    });

    // 6. Ground & multi-tier platform resolution (water skimming allowed)
    const ground = resolveGroundHeight(
      this.currentIslandId,
      this.position.x,
      this.position.z,
      this.position.y,
    );
    if (this.position.y <= ground.groundY) {
      this.position.y = ground.groundY;
      this.velocity.y = 0;
      this.onGround = true;
      this.isGliding = false;
      this.currentTier = ground.tier >= 0 ? ground.tier : 0;
    } else if (this.onGround && this.position.y - ground.groundY <= 0.35) {
      // Smoothly step down gentle slopes / shoreline
      this.position.y = ground.groundY;
      this.velocity.y = 0;
      this.currentTier = ground.tier >= 0 ? ground.tier : 0;
    } else {
      this.onGround = false;
    }

    // 7. Facing yaw
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > 0.25) {
      const targetYaw = Math.atan2(this.velocity.x, this.velocity.z);
      this.yaw = dampAngle(this.yaw, targetYaw, 12, dt);
    }

    // 8. Animation state, landing squash/ripples, light-dust footsteps, flight wind SFX & SkyTraveler update
    if (jumpedThisFrame) {
      traveler.triggerJumpDust(groundProbe.groundY, groundProbe.isWater);
      this.footstepDustCooldown = 0.16;
    }

    const landedThisFrame = this.onGround && !this.wasOnGround;
    if (landedThisFrame) {
      traveler.triggerLanding(ground.groundY, ground.isWater);
      this.waterRippleCooldown = 0.18;
      this.footstepDustCooldown = 0.14;
    }

    if (this.onGround && horizSpeed > 0.85) {
      this.footstepDustCooldown -= dt;
      if (this.footstepDustCooldown <= 0) {
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        this.footstepSide = -this.footstepSide;
        const backX = this.position.x - sinY * 0.18 + cosY * 0.08 * this.footstepSide;
        const backZ = this.position.z - cosY * 0.18 - sinY * 0.08 * this.footstepSide;
        traveler.emitDustMote(
          backX,
          ground.groundY,
          backZ,
          -sinY * 0.45 + cosY * 0.18 * this.footstepSide,
          0.55 + Math.min(0.35, horizSpeed * 0.05),
          -cosY * 0.45 - sinY * 0.18 * this.footstepSide,
          ground.isWater,
          ground.isWater ? 0.88 : 0.82,
        );
        this.footstepDustCooldown = ground.isWater ? 0.14 : 0.17;
      }
    } else {
      this.footstepDustCooldown = 0;
    }

    if (this.onGround && ground.isWater && horizSpeed > 0.6) {
      this.waterRippleCooldown -= dt;
      if (this.waterRippleCooldown <= 0) {
        const backX = this.position.x - Math.sin(this.yaw) * 0.22;
        const backZ = this.position.z - Math.cos(this.yaw) * 0.22;
        traveler.emitRipple(backX, ground.groundY, backZ, true, 0.72);
        this.waterRippleCooldown = 0.26;
      }
    } else if (!this.onGround || !ground.isWater) {
      this.waterRippleCooldown = 0;
    }

    if (this.isGliding && !this.wasGliding) {
      proceduralSfx.unlock();
      proceduralSfx.playWingSpread();
    }
    this.wasGliding = this.isGliding;

    const altitudeAboveGround = Math.max(0, this.position.y - ground.groundY);
    const totalSpeed = Math.hypot(horizSpeed, this.velocity.y);
    proceduralSfx.updateFlightWind(this.isGliding, totalSpeed, altitudeAboveGround);

    let animState: TravelerAnimState = 'IDLE';
    if (!this.onGround) {
      animState = this.isGliding ? 'GLIDE' : 'JUMP';
    } else if (!this.wasOnGround) {
      animState = 'LAND';
    } else if (horizSpeed > 0.35) {
      animState = 'RUN';
    }
    this.wasOnGround = this.onGround;

    traveler.setTransform(this.position.x, this.position.y, this.position.z, this.yaw);
    traveler.setState(animState);
    traveler.update(dt, elapsed, horizSpeed, this.isGliding);

    // 9. Proximity detection & structure glow
    let nearestId: string | null = null;
    let nearestDist = Infinity;

    structures.forEach((struct, milestoneId) => {
      if (Math.abs(this.position.y - struct.worldPos.y) > 2.6) {
        struct.setProximityGlow(0);
        return;
      }
      const dist = Math.hypot(
        this.position.x - struct.worldPos.x,
        this.position.z - struct.worldPos.z,
      );
      if (dist <= struct.interactRadius && dist < nearestDist) {
        nearestDist = dist;
        nearestId = milestoneId;
      }
    });

    structures.forEach((struct, milestoneId) => {
      struct.setProximityGlow(milestoneId === nearestId ? 1 : 0);
    });

    if (nearestId !== this.lastNearestId) {
      this.lastNearestId = nearestId;
      emitNearbyMilestone(nearestId);
      if (nearestId !== null) {
        proceduralSfx.unlock();
        proceduralSfx.playProximityChime();
      }
    }

    // 9b. Teleport portal proximity detection & glow
    let nearestPortal: TeleportPortal | null = null;
    let nearestPortalDist = Infinity;
    for (let i = 0; i < portals.length; i += 1) {
      const portal = portals[i];
      if (portal.fromIsland !== this.currentIslandId) {
        portal.setGlow(0);
        continue;
      }
      if (Math.abs(this.position.y - portal.worldPos.y) > 2.6) {
        portal.setGlow(0);
        continue;
      }
      const dist = Math.hypot(
        this.position.x - portal.worldPos.x,
        this.position.z - portal.worldPos.z,
      );
      if (dist <= portal.interactRadius && dist < nearestPortalDist) {
        nearestPortalDist = dist;
        nearestPortal = portal;
      }
    }
    for (let i = 0; i < portals.length; i += 1) {
      const portal = portals[i];
      if (portal.fromIsland === this.currentIslandId) {
        portal.setGlow(portal === nearestPortal ? 1 : 0);
      }
    }
    if (nearestPortal !== this.lastNearbyPortal) {
      this.lastNearbyPortal = nearestPortal;
      this.onNearbyPortalChange?.(nearestPortal);
      if (nearestPortal !== null) {
        proceduralSfx.unlock();
        proceduralSfx.playProximityChime();
      }
    }

    // 9c. Collectible Starlight Motes detection (discrete React notification only on count change)
    let islandTotalStars = 0;
    let islandCollectedStars = 0;
    for (let i = 0; i < starlightMotes.length; i += 1) {
      const mote = starlightMotes[i];
      if (mote.islandId !== this.currentIslandId) continue;
      islandTotalStars += 1;
      if (mote.collected) {
        islandCollectedStars += 1;
        continue;
      }
      const dx = this.position.x - mote.position.x;
      const dy = this.position.y + 0.65 - mote.position.y;
      const dz = this.position.z - mote.position.z;
      if (dx * dx + dy * dy + dz * dz <= 1.35 * 1.35) {
        onCollectStar?.(mote.id);
        islandCollectedStars += 1;
        this.starComboCount += 1;
        this.starComboTimer = 6.0;
        proceduralSfx.unlock();
        proceduralSfx.playStarCollect(this.starComboCount);
        traveler.emitPortalRing(mote.position.x, mote.position.y - 0.45, mote.position.z);
        traveler.triggerStarBoost();
      }
    }
    if (
      islandCollectedStars !== this.lastStarCollected ||
      islandTotalStars !== this.lastStarTotal ||
      this.currentIslandId !== this.lastStarIsland
    ) {
      this.lastStarCollected = islandCollectedStars;
      this.lastStarTotal = islandTotalStars;
      this.lastStarIsland = this.currentIslandId;
      this.onStarCountChange?.(islandCollectedStars, islandTotalStars);
    }

    // 10. Write UV + tier + yaw + isGliding back to travelerLiveState (0 React re-renders)
    this.writeLiveState();
  }

  private writeLiveState(): void {
    const topo = ISLAND_TOPOLOGY[this.currentIslandId];
    travelerLiveState.islandId = this.currentIslandId;
    travelerLiveState.u = (this.position.x - topo.center3D.x) / topo.radius3D;
    travelerLiveState.v = (this.position.z - topo.center3D.z) / topo.radius3D;
    travelerLiveState.tier = this.currentTier;
    travelerLiveState.yaw = this.yaw;
    travelerLiveState.isGliding = this.isGliding;
  }

  public dispose(): void {
    proceduralSfx.updateFlightWind(false, 0, 0);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.keysDown.clear();
  }
}
