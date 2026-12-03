import type { ResolvedSkyPreset } from '../../store/skyPresetStore';
import type { IslandId } from '../../types/journey';

export interface LivingMapDefsProps {
  prefix: string;
}

export function LivingMapDefs({ prefix }: LivingMapDefsProps) {
  return (
    <>
      {/* Subtle peach sunset tint */}
      <linearGradient id={`${prefix}-tint-sunset`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F5B89E" stopOpacity="0.9" />
        <stop offset="52%" stopColor="#FDE0C8" stopOpacity="0.78" />
        <stop offset="100%" stopColor="#E6AE9F" stopOpacity="0.88" />
      </linearGradient>

      {/* Subtle cream-teal dawn tint */}
      <linearGradient id={`${prefix}-tint-dawn`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#B8E3D9" stopOpacity="0.88" />
        <stop offset="52%" stopColor="#FCF4DA" stopOpacity="0.82" />
        <stop offset="100%" stopColor="#D3ECE2" stopOpacity="0.85" />
      </linearGradient>

      {/* Subtle indigo night tint */}
      <linearGradient id={`${prefix}-tint-night`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1A2048" stopOpacity="0.95" />
        <stop offset="55%" stopColor="#2B3063" stopOpacity="0.88" />
        <stop offset="100%" stopColor="#3F3B6E" stopOpacity="0.92" />
      </linearGradient>

      {/* Warm golden glow for fireflies & night lanterns */}
      <radialGradient id={`${prefix}-lantern-glow`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFF5C4" stopOpacity="0.92" />
        <stop offset="45%" stopColor="#FFD87D" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#FFD87D" stopOpacity="0" />
      </radialGradient>

      {/* Gentle water shimmer gradient */}
      <linearGradient id={`${prefix}-water-shimmer-grad`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
        <stop offset="50%" stopColor="#FFFDF5" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
    </>
  );
}

interface CloudShapeSpec {
  cx: number;
  cy: number;
  scale: number;
  fromX: number;
  toX: number;
  durationSec: number;
  delaySec: number;
}

const WORLD_CLOUDS_DESKTOP: CloudShapeSpec[] = [
  { cx: 180, cy: 78, scale: 1.05, fromX: -36, toX: 48, durationSec: 72, delaySec: -10 },
  { cx: 615, cy: 52, scale: 0.92, fromX: -42, toX: 40, durationSec: 94, delaySec: -34 },
  { cx: 1020, cy: 84, scale: 1.0, fromX: -30, toX: 44, durationSec: 114, delaySec: -62 },
];

const WORLD_CLOUDS_MOBILE: CloudShapeSpec[] = [
  { cx: 88, cy: 48, scale: 0.72, fromX: -22, toX: 28, durationSec: 68, delaySec: -14 },
  { cx: 292, cy: 235, scale: 0.68, fromX: -26, toX: 24, durationSec: 96, delaySec: -40 },
  { cx: 115, cy: 640, scale: 0.7, fromX: -20, toX: 26, durationSec: 112, delaySec: -75 },
];

const ISLAND_CLOUDS_DESKTOP: CloudShapeSpec[] = [
  { cx: 210, cy: 68, scale: 0.95, fromX: -34, toX: 44, durationSec: 76, delaySec: -18 },
  { cx: 650, cy: 52, scale: 0.85, fromX: -40, toX: 38, durationSec: 102, delaySec: -48 },
  { cx: 990, cy: 76, scale: 0.9, fromX: -28, toX: 40, durationSec: 118, delaySec: -80 },
];

const ISLAND_CLOUDS_MOBILE: CloudShapeSpec[] = [
  { cx: 95, cy: 42, scale: 0.65, fromX: -18, toX: 24, durationSec: 70, delaySec: -12 },
  { cx: 275, cy: 76, scale: 0.6, fromX: -20, toX: 22, durationSec: 98, delaySec: -50 },
];

// 28 deterministic stars across normalized [0..1, 0..0.55] sky bands
const STAR_COORDS: ReadonlyArray<[number, number, number, number]> = [
  [0.06, 0.08, 1.4, 0],
  [0.11, 0.16, 1.1, 0.9],
  [0.17, 0.06, 1.7, 1.6],
  [0.23, 0.19, 1.2, 2.3],
  [0.29, 0.09, 1.5, 0.5],
  [0.35, 0.14, 1.1, 3.1],
  [0.41, 0.05, 1.8, 1.2],
  [0.47, 0.17, 1.2, 2.7],
  [0.53, 0.08, 1.4, 0.3],
  [0.59, 0.21, 1.3, 1.9],
  [0.64, 0.07, 1.7, 2.8],
  [0.7, 0.15, 1.1, 0.8],
  [0.76, 0.06, 1.5, 3.5],
  [0.82, 0.18, 1.3, 1.4],
  [0.88, 0.09, 1.6, 2.1],
  [0.94, 0.14, 1.2, 0.6],
  [0.08, 0.34, 1.2, 2.4],
  [0.15, 0.44, 1.0, 1.1],
  [0.33, 0.31, 1.1, 2.9],
  [0.44, 0.37, 1.3, 0.4],
  [0.56, 0.34, 1.1, 1.8],
  [0.68, 0.41, 1.2, 3.2],
  [0.79, 0.35, 1.4, 0.7],
  [0.91, 0.39, 1.2, 2.2],
  [0.21, 0.52, 1.1, 1.5],
  [0.49, 0.58, 1.2, 2.6],
  [0.73, 0.54, 1.1, 0.2],
  [0.86, 0.57, 1.3, 3.0],
];

// 12 firefly anchor coordinates (normalized [0..1, 0..1])
const FIREFLY_COORDS: ReadonlyArray<[number, number, boolean, number, number]> = [
  [0.14, 0.72, true, 7.2, -0.8],
  [0.24, 0.64, false, 8.4, -2.1],
  [0.31, 0.79, true, 6.8, -3.5],
  [0.45, 0.34, false, 9.1, -1.4],
  [0.54, 0.28, true, 7.8, -4.2],
  [0.62, 0.41, false, 8.2, -2.7],
  [0.74, 0.68, true, 7.1, -0.4],
  [0.81, 0.75, false, 8.9, -3.1],
  [0.88, 0.62, true, 7.6, -5.0],
  [0.77, 0.31, false, 8.5, -1.9],
  [0.85, 0.24, true, 7.4, -4.6],
  [0.38, 0.52, false, 9.3, -2.3],
];

export interface LivingMapBackdropProps {
  prefix: string;
  width: number;
  height: number;
  resolvedPreset: ResolvedSkyPreset;
  mode: 'world' | 'island';
  islandId?: IslandId;
  isMobile?: boolean;
}

/**
 * Renders slow-drifting 2D SVG cloud silhouettes, water shimmer streaks,
 * and twilight stars inside an SVG map without any CSS 3D transforms.
 */
export function LivingMapBackdropAtmosphere({
  prefix,
  width,
  height,
  resolvedPreset,
  mode,
  islandId,
  isMobile = false,
}: LivingMapBackdropProps) {
  const isNight = resolvedPreset === 'twilight-night';
  const isSunset = resolvedPreset === 'sunset';
  const clouds =
    mode === 'world'
      ? isMobile
        ? WORLD_CLOUDS_MOBILE
        : WORLD_CLOUDS_DESKTOP
      : isMobile
        ? ISLAND_CLOUDS_MOBILE
        : ISLAND_CLOUDS_DESKTOP;

  const cloudFill = isNight ? '#8D96C9' : isSunset ? '#FFF3E8' : '#F6FAF5';
  const cloudOpacity = isNight ? 0.28 : 0.68;

  const showWaterShimmer =
    mode === 'world' || islandId === 'foundation' || islandId === 'cloud';

  return (
    <g pointerEvents="none">
      {/* Twilight-Night Stars */}
      <g
        className="living-map-tint"
        style={{ opacity: isNight ? 1 : 0 }}
        aria-hidden="true"
      >
        {STAR_COORDS.map(([nx, ny, r, delay], idx) => (
          <circle
            key={idx}
            cx={(nx * width).toFixed(1)}
            cy={(ny * height).toFixed(1)}
            r={isMobile ? r * 0.85 : r}
            fill={idx % 3 === 0 ? '#FFF6D4' : '#DCE7FF'}
            className="living-star-twinkle"
            style={{
              ['--star-duration' as string]: `${(3.6 + (idx % 4) * 0.85).toFixed(1)}s`,
              ['--star-delay' as string]: `-${delay.toFixed(1)}s`,
            }}
          />
        ))}
      </g>

      {/* Gentle Water Shimmer */}
      {showWaterShimmer && (
        <g
          fill="none"
          strokeLinecap="round"
          opacity={isNight ? 0.35 : 0.65}
          aria-hidden="true"
        >
          {mode === 'world' && !isMobile ? (
            <>
              <path
                d="M 380 390 Q 470 380 560 390"
                stroke={`url(#${prefix}-water-shimmer-grad)`}
                strokeWidth="2.4"
                strokeDasharray="16 12"
                className="living-water-shimmer"
                style={{ ['--shimmer-duration' as string]: '6.2s' }}
              />
              <path
                d="M 590 456 Q 685 446 780 456"
                stroke={`url(#${prefix}-water-shimmer-grad)`}
                strokeWidth="2.2"
                strokeDasharray="14 14"
                className="living-water-shimmer"
                style={{
                  ['--shimmer-duration' as string]: '7.4s',
                  ['--shimmer-delay' as string]: '-2.2s',
                }}
              />
              <path
                d="M 465 566 Q 565 556 665 566"
                stroke={`url(#${prefix}-water-shimmer-grad)`}
                strokeWidth="2.0"
                strokeDasharray="12 16"
                className="living-water-shimmer"
                style={{
                  ['--shimmer-duration' as string]: '8.1s',
                  ['--shimmer-delay' as string]: '-4.1s',
                }}
              />
            </>
          ) : mode === 'world' && isMobile ? (
            <>
              <path
                d="M 52 246 Q 112 238 172 246"
                stroke={`url(#${prefix}-water-shimmer-grad)`}
                strokeWidth="2"
                strokeDasharray="12 10"
                className="living-water-shimmer"
              />
              <path
                d="M 218 452 Q 282 444 344 452"
                stroke={`url(#${prefix}-water-shimmer-grad)`}
                strokeWidth="2"
                strokeDasharray="10 12"
                className="living-water-shimmer"
                style={{ ['--shimmer-delay' as string]: '-2.5s' }}
              />
            </>
          ) : (
            <path
              d={`M ${(width * 0.14).toFixed(0)} ${(height * 0.88).toFixed(0)} Q ${(width * 0.34).toFixed(0)} ${(height * 0.86).toFixed(0)} ${(width * 0.54).toFixed(0)} ${(height * 0.88).toFixed(0)}`}
              stroke={`url(#${prefix}-water-shimmer-grad)`}
              strokeWidth="2"
              strokeDasharray="12 14"
              className="living-water-shimmer"
            />
          )}
        </g>
      )}

      {/* 2-3 Slow-Drifting SVG Cloud Shapes (pure translateX 60-120s loops) */}
      <g
        fill={cloudFill}
        opacity={cloudOpacity}
        className="living-map-tint"
        aria-hidden="true"
      >
        {clouds.map((c, idx) => (
          <g
            key={idx}
            className="living-cloud-slow"
            style={{
              ['--cloud-from' as string]: `${c.fromX}px`,
              ['--cloud-to' as string]: `${c.toX}px`,
              ['--cloud-duration' as string]: `${c.durationSec}s`,
              ['--cloud-delay' as string]: `${c.delaySec}s`,
            }}
          >
            <g transform={`translate(${c.cx}, ${c.cy}) scale(${c.scale})`}>
              <ellipse cx="0" cy="0" rx="46" ry="12" />
              <ellipse cx="-24" cy="3" rx="26" ry="9" />
              <ellipse cx="26" cy="2" rx="28" ry="9.5" />
            </g>
          </g>
        ))}
      </g>
    </g>
  );
}

export interface LivingMapTintAndFirefliesProps {
  prefix: string;
  width: number;
  height: number;
  resolvedPreset: ResolvedSkyPreset;
  isArena?: boolean;
  isMobile?: boolean;
}

/**
 * Renders the 1s-transitioning atmospheric preset tint overlay (peach sunset /
 * cream-teal dawn / indigo night) and the ~12 drifting twilight firefly dots.
 */
export function LivingMapTintAndFireflies({
  prefix,
  width,
  height,
  resolvedPreset,
  isArena = false,
  isMobile = false,
}: LivingMapTintAndFirefliesProps) {
  const isNight = resolvedPreset === 'twilight-night';

  return (
    <g pointerEvents="none" aria-hidden="true">
      {/* Subtle Preset Tint Overlays (~1s opacity transition) */}
      <rect
        width={width}
        height={height}
        fill={`url(#${prefix}-tint-sunset)`}
        className="living-map-tint"
        style={{
          opacity: resolvedPreset === 'sunset' ? (isArena ? 0.14 : 0.22) : 0,
        }}
      />
      <rect
        width={width}
        height={height}
        fill={`url(#${prefix}-tint-dawn)`}
        className="living-map-tint"
        style={{
          opacity: resolvedPreset === 'dawn' ? (isArena ? 0.14 : 0.22) : 0,
        }}
      />
      <rect
        width={width}
        height={height}
        fill={`url(#${prefix}-tint-night)`}
        className="living-map-tint"
        style={{
          opacity: isNight ? (isArena ? 0.3 : 0.35) : 0,
        }}
      />

      {/* ~12 Twinkling & Drifting Firefly Dots (twilight-night) */}
      <g
        className="living-map-tint"
        style={{ opacity: isNight ? 1 : 0 }}
      >
        {FIREFLY_COORDS.map(([nx, ny, useVariantA, durationSec, delaySec], idx) => (
          <g
            key={idx}
            transform={`translate(${(nx * width).toFixed(1)}, ${(ny * height).toFixed(1)})`}
          >
            <g
              className={useVariantA ? 'living-firefly-a' : 'living-firefly-b'}
              style={{
                ['--ff-duration' as string]: `${durationSec}s`,
                ['--ff-delay' as string]: `${delaySec}s`,
              }}
            >
              <circle
                cx="0"
                cy="0"
                r={isMobile ? 5.5 : 7.5}
                fill={`url(#${prefix}-lantern-glow)`}
              />
              <circle
                cx="0"
                cy="0"
                r={isMobile ? 1.8 : 2.3}
                fill="#FFF6CC"
              />
            </g>
          </g>
        ))}
      </g>
    </g>
  );
}
