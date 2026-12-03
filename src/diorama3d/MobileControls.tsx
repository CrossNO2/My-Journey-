import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { CircleDot, Compass, Sparkles, Wind } from 'lucide-react';
import { WORLD_ISLANDS } from '../data/worldGeometry';
import { VI } from '../i18n/vi';
import { travelerLiveState } from '../store/travelerBridge';
import type { IslandId, Milestone } from '../types/journey';
import type { TeleportPortal } from './sceneBuilder';

export interface MobileControlsProps {
  nearbyMilestone: Milestone | null;
  nearbyPortal?: TeleportPortal | null;
  onInteract: (milestone: Milestone) => void;
  onTeleport?: (toIsland: IslandId) => void;
  onCall: () => void;
}

const JOYSTICK_MAX_RADIUS = 34;

export function MobileControls({
  nearbyMilestone,
  nearbyPortal = null,
  onInteract,
  onTeleport,
  onCall,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const [jumpActive, setJumpActive] = useState(false);
  const [callActive, setCallActive] = useState(false);

  // Ensure activeInput is cleanly zeroed when unmounting (e.g. exiting Island Mode)
  useEffect(() => {
    return () => {
      travelerLiveState.activeInput.moveX = 0;
      travelerLiveState.activeInput.moveZ = 0;
      travelerLiveState.activeInput.jumpHeld = false;
    };
  }, []);

  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_MAX_RADIUS && dist > 0) {
      const scale = JOYSTICK_MAX_RADIUS / dist;
      dx *= scale;
      dy *= scale;
    }

    travelerLiveState.activeInput.moveX = dx / JOYSTICK_MAX_RADIUS;
    travelerLiveState.activeInput.moveZ = dy / JOYSTICK_MAX_RADIUS;

    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    travelerLiveState.activeInput.moveX = 0;
    travelerLiveState.activeInput.moveZ = 0;
    if (thumbRef.current) {
      thumbRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  const handleJoystickDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== null) return;
    joyPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleJoystickMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleJoystickUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    resetJoystick();
  };

  const handleJumpDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (jumpPointerIdRef.current !== null) return;
    jumpPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    travelerLiveState.activeInput.jumpHeld = true;
    setJumpActive(true);
  };

  const handleJumpUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerId !== jumpPointerIdRef.current) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    jumpPointerIdRef.current = null;
    travelerLiveState.activeInput.jumpHeld = false;
    setJumpActive(false);
  };

  const nearbyTitle = nearbyMilestone
    ? nearbyMilestone.shortLabel ?? nearbyMilestone.title
    : '';
  const nearbyPortalLabel = nearbyPortal
    ? WORLD_ISLANDS[nearbyPortal.toIsland].label
    : '';

  return (
    <>
      {/* Mobile (<640px): Virtual Joystick (bottom-left) + Jump/Glide & Interact (bottom-right) */}
      <div className="pointer-events-none absolute inset-x-3 bottom-16 z-20 flex items-end justify-between sm:hidden">
        {/* Virtual Joystick */}
        <div
          ref={padRef}
          role="application"
          aria-label={VI.dioramaControls.joystickAria}
          onPointerDown={handleJoystickDown}
          onPointerMove={handleJoystickMove}
          onPointerUp={handleJoystickUp}
          onPointerCancel={handleJoystickUp}
          style={{ touchAction: 'none' }}
          className="pointer-events-auto relative flex h-24 w-24 select-none items-center justify-center rounded-full border border-[#F6DDD0]/40 bg-[#221B2C]/55 shadow-lg backdrop-blur-md"
        >
          <div className="pointer-events-none h-14 w-14 rounded-full border border-dashed border-[#FFE89E]/30" />
          <div
            ref={thumbRef}
            className="pointer-events-none absolute h-10 w-10 rounded-full border border-[#FFE89E]/80 bg-[#FFF8E7]/85 shadow-md"
            style={{ willChange: 'transform' }}
          />
        </div>

        {/* Right Action Stack: Contextual Teleport / Interact + Jump/Glide */}
        <div className="pointer-events-none flex flex-col items-end gap-2">
          {nearbyPortal && onTeleport ? (
            <button
              type="button"
              onClick={() => onTeleport(nearbyPortal.toIsland)}
              className="pointer-events-auto inline-flex max-w-[220px] cursor-pointer items-center gap-1.5 rounded-full border border-[#6EE7B7]/85 bg-[#1D322E]/92 px-3 py-1.5 text-xs font-bold text-[#6EE7B7] shadow-lg backdrop-blur-md active:scale-95"
            >
              <Compass className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {VI.dioramaControls.teleportPrompt}: {nearbyPortalLabel}
              </span>
            </button>
          ) : nearbyMilestone ? (
            <button
              type="button"
              onClick={() => onInteract(nearbyMilestone)}
              className="pointer-events-auto inline-flex max-w-[200px] cursor-pointer items-center gap-1.5 rounded-full border border-[#FFE89E]/85 bg-[#2B2238]/92 px-3 py-1.5 text-xs font-bold text-[#FFE89E] shadow-lg backdrop-blur-md active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {VI.dioramaControls.interactPrompt}: {nearbyTitle}
              </span>
            </button>
          ) : null}

          <div className="pointer-events-none flex items-end gap-2.5">
            <button
              type="button"
              aria-label={VI.dioramaControls.callLightAria}
              onPointerDown={(e) => {
                e.stopPropagation();
                setCallActive(true);
                onCall();
                window.setTimeout(() => setCallActive(false), 240);
              }}
              style={{ touchAction: 'none' }}
              className={`pointer-events-auto flex h-12 w-12 select-none flex-col items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition-transform ${
                callActive
                  ? 'scale-90 border-[#FFE89E] bg-[#FFE89E]/25 text-[#FFE89E]'
                  : 'border-[#FFE89E]/55 bg-[#221B2C]/65 text-[#FFF8F0]'
              }`}
            >
              <CircleDot className="h-4 w-4 text-[#FFE89E]" />
              <span className="mt-0.5 text-[9px] font-bold leading-none">
                {VI.dioramaControls.callLight}
              </span>
            </button>

            <button
              type="button"
              onPointerDown={handleJumpDown}
              onPointerUp={handleJumpUp}
              onPointerCancel={handleJumpUp}
              style={{ touchAction: 'none' }}
              className={`pointer-events-auto flex h-16 w-16 select-none flex-col items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition-transform ${
                jumpActive
                  ? 'scale-95 border-[#FFE89E] bg-[#426B62]/90 text-[#FFF8E7]'
                  : 'border-[#F6DDD0]/45 bg-[#221B2C]/65 text-[#FFF8F0]'
              }`}
            >
              <Wind className="h-5 w-5 text-[#FFE89E]" />
              <span className="mt-0.5 text-[10px] font-bold leading-tight">
                {VI.dioramaControls.jumpGlide}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Desktop (>=640px): Compact Bottom-Left Keyboard Hint + Contextual [E] Prompt */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-20 hidden items-center gap-2.5 sm:flex">
        <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-[#F6DDD0]/35 bg-[#221B2C]/80 px-3.5 py-1.5 text-xs font-medium text-[#FFF8F0] shadow-md backdrop-blur-md">
          <Wind className="h-3.5 w-3.5 shrink-0 text-[#FFE89E]" />
          <span>{VI.dioramaControls.keyboardHint}</span>
        </div>

        {nearbyPortal && onTeleport ? (
          <button
            type="button"
            onClick={() => onTeleport(nearbyPortal.toIsland)}
            className="pointer-events-auto inline-flex max-w-[280px] cursor-pointer items-center gap-1.5 rounded-full border border-[#6EE7B7]/80 bg-[#1D322E]/92 px-3.5 py-1.5 text-xs font-bold text-[#6EE7B7] shadow-lg backdrop-blur-md transition-colors hover:bg-[#27443F]"
          >
            <span className="rounded bg-[#6EE7B7]/20 px-1.5 py-0.5 text-[10px] font-extrabold text-[#6EE7B7]">
              E
            </span>
            <span className="truncate">
              {VI.dioramaControls.teleportPrompt}: {nearbyPortalLabel}
            </span>
          </button>
        ) : nearbyMilestone ? (
          <button
            type="button"
            onClick={() => onInteract(nearbyMilestone)}
            className="pointer-events-auto inline-flex max-w-[260px] cursor-pointer items-center gap-1.5 rounded-full border border-[#FFE89E]/80 bg-[#2B2238]/92 px-3.5 py-1.5 text-xs font-bold text-[#FFE89E] shadow-lg backdrop-blur-md transition-colors hover:bg-[#3A2E4D]"
          >
            <span className="rounded bg-[#FFE89E]/20 px-1.5 py-0.5 text-[10px] font-extrabold text-[#FFE89E]">
              E
            </span>
            <span className="truncate">
              {VI.dioramaControls.interactPrompt}: {nearbyTitle}
            </span>
          </button>
        ) : null}
      </div>
    </>
  );
}
