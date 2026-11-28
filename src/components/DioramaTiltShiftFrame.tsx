interface DioramaTiltShiftFrameProps {
  variant?: 'sage' | 'arena';
}

/**
 * Ultra-subtle top/bottom atmospheric mist and macro tilt-shift depth vignette.
 * Keeps center islands and Vietnamese milestone labels 100% razor-sharp while
 * softly receding the outer frame edges like a photographed miniature diorama.
 */
export function DioramaTiltShiftFrame({ variant = 'sage' }: DioramaTiltShiftFrameProps) {
  const isArena = variant === 'arena';
  const mistGradient = isArena
    ? 'linear-gradient(to bottom, rgba(33, 61, 53, 0.34) 0%, rgba(33, 61, 53, 0) 11%, rgba(33, 61, 53, 0) 89%, rgba(25, 48, 42, 0.38) 100%)'
    : 'linear-gradient(to bottom, rgba(234, 242, 232, 0.42) 0%, rgba(234, 242, 232, 0) 11%, rgba(234, 242, 232, 0) 89%, rgba(223, 236, 230, 0.44) 100%)';

  const edgeVignette = isArena
    ? 'radial-gradient(ellipse 88% 82% at 50% 50%, transparent 68%, rgba(16, 33, 28, 0.24) 100%)'
    : 'radial-gradient(ellipse 88% 82% at 50% 50%, transparent 68%, rgba(35, 56, 52, 0.08) 100%)';

  const edgeBlurMask =
    'linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0) 8%, rgba(0, 0, 0, 0) 92%, rgba(0, 0, 0, 1) 100%)';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 rounded-3xl"
    >
      <div
        className="absolute inset-0 rounded-3xl"
        style={{ background: mistGradient }}
      />
      <div
        className="absolute inset-0 rounded-3xl"
        style={{ background: edgeVignette }}
      />
      <div
        className="absolute inset-0 rounded-3xl backdrop-blur-[1px]"
        style={{
          maskImage: edgeBlurMask,
          WebkitMaskImage: edgeBlurMask,
        }}
      />
    </div>
  );
}
