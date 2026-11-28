import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, PointerEvent } from 'react';

export interface DioramaTiltState {
  rotateX: number;
  rotateY: number;
  parallaxX: number;
  parallaxY: number;
  isTilting: boolean;
}

const MAX_TILT_DEG = 3.5;

const INITIAL_TILT: DioramaTiltState = {
  rotateX: 0,
  rotateY: 0,
  parallaxX: 0,
  parallaxY: 0,
  isTilting: false,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Provides gentle, pointer-driven 3D tabletop diorama tilt (±3.5deg) and
 * normalized parallax coordinates, respecting `prefers-reduced-motion`.
 */
export function useDioramaTilt() {
  const [tilt, setTilt] = useState<DioramaTiltState>(INITIAL_TILT);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => {
      setPrefersReducedMotion(mediaQuery.matches);
      if (mediaQuery.matches) {
        setTilt(INITIAL_TILT);
      }
    };
    updatePreference();
    mediaQuery.addEventListener('change', updatePreference);
    return () => mediaQuery.removeEventListener('change', updatePreference);
  }, []);

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (prefersReducedMotion || event.pointerType === 'touch') {
        return;
      }
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }

      const nx = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      const ny = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);

      setTilt({
        rotateX: clamp(-ny * MAX_TILT_DEG, -MAX_TILT_DEG, MAX_TILT_DEG),
        rotateY: clamp(nx * MAX_TILT_DEG, -MAX_TILT_DEG, MAX_TILT_DEG),
        parallaxX: nx,
        parallaxY: ny,
        isTilting: true,
      });
    },
    [prefersReducedMotion],
  );

  const handlePointerLeave = useCallback(() => {
    setTilt(INITIAL_TILT);
  }, []);

  const stageStyle: CSSProperties = prefersReducedMotion
    ? {}
    : {
        transform: `perspective(1200px) rotateX(${tilt.rotateX.toFixed(3)}deg) rotateY(${tilt.rotateY.toFixed(3)}deg)`,
        transition: tilt.isTilting
          ? 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)'
          : 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1)',
      };

  return {
    tilt,
    prefersReducedMotion,
    stageStyle,
    handlers: {
      onPointerMove: handlePointerMove,
      onPointerLeave: handlePointerLeave,
    },
  };
}
