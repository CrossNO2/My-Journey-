import { useEffect, useRef } from 'react';
import type { Point2D } from '../../data/worldGeometry';
import { subscribeTravelerEvents, travelerLiveState } from '../../store/travelerBridge';
import type { IslandId } from '../../types/journey';

export interface TravelerAvatar2DProps {
  islandId: IslandId;
  targetPos: Point2D;
  isArena?: boolean;
  isMobile?: boolean;
}

export function TravelerAvatar2D({
  islandId,
  targetPos,
  isArena = false,
  isMobile = false,
}: TravelerAvatar2DProps) {
  const groupRef = useRef<SVGGElement | null>(null);
  const currentPosRef = useRef<Point2D>({ x: targetPos.x, y: targetPos.y });
  const targetPosRef = useRef<Point2D>({ x: targetPos.x, y: targetPos.y });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    targetPosRef.current = { x: targetPos.x, y: targetPos.y };
  }, [targetPos.x, targetPos.y]);

  useEffect(() => {
    let active = true;

    const tick = () => {
      if (!active) return;

      const cur = currentPosRef.current;
      const tgt = targetPosRef.current;
      const dx = tgt.x - cur.x;
      const dy = tgt.y - cur.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.35) {
        const ease = 0.14;
        cur.x += dx * ease;
        cur.y += dy * ease;
        travelerLiveState.isGliding = dist > 4;
      } else {
        cur.x = tgt.x;
        cur.y = tgt.y;
        travelerLiveState.isGliding = false;
      }

      if (groupRef.current) {
        const bob = Math.sin(performance.now() * 0.0034) * 1.4;
        const tilt = Math.max(-8, Math.min(8, dx * 0.12));
        const scale = isMobile ? 0.92 : 1.04;
        groupRef.current.setAttribute(
          'transform',
          `translate(${cur.x.toFixed(2)}, ${(cur.y + bob).toFixed(2)}) rotate(${tilt.toFixed(2)}) scale(${scale})`,
        );
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);

    const unsubscribe = subscribeTravelerEvents((event) => {
      if (event.type === 'position-sync-2d' && event.islandId === islandId) {
        // Keep live bridge state synchronized when discrete 2D position events fire
        travelerLiveState.u = event.u;
        travelerLiveState.v = event.v;
      }
    });

    return () => {
      active = false;
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      unsubscribe();
    };
  }, [islandId, isMobile]);

  const capeFill = isArena ? '#729F91' : '#426B62';
  const capeHighlight = isArena ? '#B8D4C3' : '#729F91';
  const hoodFill = '#F6FAF5';
  const glowColor = isArena ? '#E8B86D' : '#86B3A5';

  return (
    <g
      ref={groupRef}
      transform={`translate(${targetPos.x}, ${targetPos.y}) scale(${isMobile ? 0.92 : 1.04})`}
      pointerEvents="none"
      aria-label="Traveler Avatar"
    >
      {/* Ground contact shadow */}
      <ellipse cx="0" cy="12" rx="9" ry="3.4" fill="#233834" opacity="0.22" />

      {/* Soft cape aura */}
      <circle cx="0" cy="-2" r="14" fill={glowColor} opacity="0.18" />

      {/* Flowing cape */}
      <path
        d="M -7.5 8 C -9.5 1.5 -5.5 -6 0 -7 C 5.5 -6 9.5 1.5 7.5 8 Q 0 10.8 -7.5 8 Z"
        fill={capeFill}
        stroke="#233834"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d="M -4.2 6.8 C -5.2 1.8 -3 -3.2 0 -4.5 C 3 -3.2 5.2 1.8 4.2 6.8 Q 0 8.4 -4.2 6.8 Z"
        fill={capeHighlight}
        opacity="0.72"
      />

      {/* Hood & face */}
      <circle
        cx="0"
        cy="-7.5"
        r="5.2"
        fill={hoodFill}
        stroke="#426B62"
        strokeWidth="1.2"
      />
      <circle cx="0" cy="-7.2" r="2.6" fill="#233834" opacity="0.88" />
      <circle cx="-0.9" cy="-7.4" r="0.6" fill="#F6FAF5" />
      <circle cx="0.9" cy="-7.4" r="0.6" fill="#F6FAF5" />

      {/* Cape diamond clasp */}
      <path d="M 0 -2.2 L 2.2 0 L 0 2.2 L -2.2 0 Z" fill="#E8B86D" />
    </g>
  );
}
