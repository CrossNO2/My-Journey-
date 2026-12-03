import { useMemo, useState } from 'react';
import {
  computeWorldTravelerState,
  GRADUATION_MILESTONE_ID,
  WORLD_CLOUD_SUBREGION_LABELS,
  WORLD_GRADUATION_BEACON,
  WORLD_ISLANDS,
  WORLD_ROUTES,
  WORLD_VIEWBOX,
  segmentsToSvgPath,
} from '../data/worldGeometry';
import { VI } from '../i18n/vi';
import { useResolvedSkyPreset } from '../store/skyPresetStore';
import type { IslandId, Milestone } from '../types/journey';
import { DioramaTiltShiftFrame } from './DioramaTiltShiftFrame';
import {
  LivingMapBackdropAtmosphere,
  LivingMapDefs,
  LivingMapTintAndFireflies,
} from './map2d/LivingMapAtmosphere';
import {
  AiResearchTowerSvg,
  CloudObservatoryClusterSvg,
  CodingPavilionSvg,
  DevOpsRidgeSvg,
  GpuComputePadSvg,
  GraduationBeaconSvg,
  LeafyTreeSvg,
  PineTreeSvg,
  PrepCampSvg,
  PrimordialTreeSvg,
  PtitArchwaySvg,
  StoneArenaSvg,
  StudyCabinSvg,
  TimberBridgeSvg,
  UniversityLibrarySvg,
} from './IslandLandmarks';

interface WorldMapProps {
  milestones: Milestone[];
  onSelectIsland: (islandId: IslandId) => void;
  onSelectMilestone: (milestone: Milestone) => void;
}

function IslandProgressPill({
  x,
  y,
  width,
  label,
  completedCount,
  totalCount,
  percentage,
  isCurrent,
  isHovered,
}: {
  x: number;
  y: number;
  width: number;
  label: string;
  completedCount: number;
  totalCount: number;
  percentage: number;
  isCurrent: boolean;
  isHovered: boolean;
}) {
  const height = 38;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx="14"
        fill="#FFFFFF"
        fillOpacity="0.98"
        stroke={isHovered || isCurrent ? '#35584F' : '#8EB8A5'}
        strokeWidth={isHovered || isCurrent ? 1.9 : 1.35}
        filter="url(#worldShadowDesktop)"
      />
      <rect
        x={-width / 2 + 1.5}
        y={-height / 2 + 1.5}
        width={width - 3}
        height={height - 3}
        rx="12.5"
        fill="none"
        stroke="#EAF2E8"
        strokeWidth="0.9"
      />
      <text
        x="0"
        y="-3"
        textAnchor="middle"
        className="font-serif-journal"
        fontSize="12.5"
        fontWeight="700"
        fill="#1D302C"
      >
        {label}
      </text>
      <text
        x="0"
        y="12"
        textAnchor="middle"
        fontSize="10"
        fontWeight="600"
        fill={isCurrent ? '#35584F' : '#46615A'}
      >
        {`${completedCount}/${totalCount} · ${percentage}%`}
      </text>
    </g>
  );
}

export function WorldMap({ milestones, onSelectIsland, onSelectMilestone }: WorldMapProps) {
  const [hoveredIsland, setHoveredIsland] = useState<IslandId | null>(null);
  const [graduationHovered, setGraduationHovered] = useState(false);
  const resolvedPreset = useResolvedSkyPreset();
  const isNight = resolvedPreset === 'twilight-night';

  const travelerState = useMemo(
    () => computeWorldTravelerState(milestones),
    [milestones],
  );

  const graduationMilestone = useMemo(
    () => milestones.find((m) => m.id === GRADUATION_MILESTONE_ID) ?? null,
    [milestones],
  );

  const handleIslandKeyDown = (
    event: React.KeyboardEvent<SVGGElement>,
    islandId: IslandId,
  ) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectIsland(islandId);
    }
  };

  const handleGraduationKeyDown = (event: React.KeyboardEvent<SVGGElement>) => {
    if (graduationMilestone && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onSelectMilestone(graduationMilestone);
    }
  };

  const fndSummary = travelerState.islandSummaries.foundation;
  const arenaSummary = travelerState.islandSummaries.arena;
  const cloudSummary = travelerState.islandSummaries.cloud;
  const aiSummary = travelerState.islandSummaries['ai-frontier'];

  const gradTrailD = segmentsToSvgPath(WORLD_GRADUATION_BEACON.trailSegments);

  return (
    <section
      aria-label={VI.worldMap.sectionAria}
      className="mx-auto mt-3 hidden max-w-7xl px-4 sm:px-6 md:block lg:px-8"
      data-current-island={travelerState.currentIslandId}
    >
      {/* Subtle Journal Tagline */}
      <div className="mb-2 flex items-center justify-between px-1">
        <p className="font-serif-journal text-[14px] italic text-[#516B64]">
          {VI.worldMap.tagline}
        </p>
        <p className="text-xs font-medium text-[#516B64]">
          {VI.worldMap.hint}
        </p>
      </div>

      {/* Full-Viewport Illustrated World SVG */}
      <div
        className="relative overflow-hidden rounded-3xl border border-[#A8C9B7] bg-[#E5F0EC] shadow-sm"
      >
        <svg
          viewBox={`0 0 ${WORLD_VIEWBOX.width} ${WORLD_VIEWBOX.height}`}
          role="img"
          aria-label={VI.worldMap.svgAria}
          className="h-auto w-full select-none"
        >
          <defs>
            <linearGradient id="worldSkySeaDesktop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E4F0EE" />
              <stop offset="52%" stopColor="#EAF2E8" />
              <stop offset="100%" stopColor="#DFECE6" />
            </linearGradient>
            <radialGradient id="horizonSunGlow" cx="92%" cy="14%" r="28%">
              <stop offset="0%" stopColor="#FFFBF0" stopOpacity="0.92" />
              <stop offset="55%" stopColor="#FAF6E8" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#EAF2E8" stopOpacity="0" />
            </radialGradient>
            {/* Soft ambient occlusion contact shadow */}
            <radialGradient id="aoIslandShadowDesktop" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#233834" stopOpacity="0.34" />
              <stop offset="65%" stopColor="#233834" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#233834" stopOpacity="0" />
            </radialGradient>
            {/* Top-left sunlit terrain gradients */}
            <linearGradient id="foundationTopSun" x1="15%" y1="10%" x2="88%" y2="90%">
              <stop offset="0%" stopColor="#E1F0DD" />
              <stop offset="55%" stopColor="#CFE4D1" />
              <stop offset="100%" stopColor="#B8D4BE" />
            </linearGradient>
            <linearGradient id="arenaTopSun" x1="15%" y1="10%" x2="88%" y2="90%">
              <stop offset="0%" stopColor="#3B6558" />
              <stop offset="55%" stopColor="#2E5247" />
              <stop offset="100%" stopColor="#213D35" />
            </linearGradient>
            <linearGradient id="cloudTopSun" x1="15%" y1="10%" x2="88%" y2="90%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="60%" stopColor="#EAF4F2" />
              <stop offset="100%" stopColor="#D6E9E6" />
            </linearGradient>
            <linearGradient id="aiTopSun" x1="15%" y1="10%" x2="88%" y2="90%">
              <stop offset="0%" stopColor="#D7EAE0" />
              <stop offset="60%" stopColor="#BDD6C8" />
              <stop offset="100%" stopColor="#9ABAA9" />
            </linearGradient>
            <linearGradient id="cliffStrataDesktop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8B7B6B" />
              <stop offset="52%" stopColor="#6F6256" />
              <stop offset="100%" stopColor="#4E5A54" />
            </linearGradient>
            <filter id="aoBlurDesktop" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="5.5" />
            </filter>
            <filter id="worldShadowDesktop" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow
                dx="0"
                dy="2.5"
                stdDeviation="2.8"
                floodColor="#233834"
                floodOpacity="0.16"
              />
            </filter>
            <LivingMapDefs prefix="world-desktop" />
          </defs>

          {/* Sky & Mist Sea Atmosphere */}
          <rect width={WORLD_VIEWBOX.width} height={WORLD_VIEWBOX.height} fill="url(#worldSkySeaDesktop)" />

          {/* Living 2D Sky: Clouds, Water Shimmer & Twilight Stars */}
          <LivingMapBackdropAtmosphere
            prefix="world-desktop"
            width={WORLD_VIEWBOX.width}
            height={WORLD_VIEWBOX.height}
            resolvedPreset={resolvedPreset}
            mode="world"
          />

          {/* Distant Horizon & Cloud Layer */}
          <g>
            <rect width={WORLD_VIEWBOX.width} height={WORLD_VIEWBOX.height} fill="url(#horizonSunGlow)" />

            {/* Crisp Mist Sea Ripples & Horizon Contours */}
            <g fill="none" stroke="#B7D4C7" strokeWidth="1.35" strokeLinecap="round" opacity="0.82">
              <path d="M 410 405 Q 495 395 580 405" />
              <path d="M 610 442 Q 690 434 770 442" />
              <path d="M 470 592 Q 565 582 660 592" />
              <path d="M 730 356 Q 800 348 865 356" />
              <path d="M 290 365 Q 355 358 420 365" opacity="0.65" />
            </g>

            {/* Drifting Atmospheric Clouds */}
            <g fill="#F6FAF5" opacity="0.78">
              <g className="diorama-cloud-drift">
                <ellipse cx="145" cy="96" rx="64" ry="15" />
                <ellipse cx="188" cy="90" rx="34" ry="11" />
                <ellipse cx="836" cy="64" rx="52" ry="12" />
              </g>
              <g
                className="diorama-cloud-drift"
                style={{ ['--drift-duration' as string]: '25s', ['--drift-delay' as string]: '-8s' }}
              >
                <ellipse cx="362" cy="72" rx="48" ry="12" />
                <ellipse cx="1040" cy="54" rx="42" ry="10" />
              </g>
            </g>
          </g>

          {/* Foreground Diorama Islands & Routes Layer */}
          <g>
          {/* ==================== 4 WORLD ROUTES / BRIDGES ==================== */}
          {WORLD_ROUTES.map((route) => {
            const state = travelerState.routes[route.id];
            const routeColor = state.completed
              ? '#426B62'
              : state.brightened
                ? '#729F91'
                : '#B8D4C3';
            const routeStatus = state.completed
              ? 'completed'
              : state.brightened
                ? 'brightened'
                : 'upcoming';

            if (route.kind === 'sea-route') {
              return (
                <g key={route.id} data-route-id={route.id} data-route-state={routeStatus}>
                  <path
                    d={route.pathD}
                    fill="none"
                    stroke="#DCEAE3"
                    strokeWidth="9"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                  <path
                    d={route.pathD}
                    fill="none"
                    stroke={routeColor}
                    strokeWidth={state.completed ? 3.2 : 2.2}
                    strokeDasharray="6 7"
                    strokeLinecap="round"
                    opacity={state.completed ? 0.9 : state.brightened ? 0.72 : 0.48}
                  />
                  {/* Miniature stone trail waymarkers along the expedition route */}
                  <g transform={`translate(${route.midpoint.x}, ${route.midpoint.y})`}>
                    <ellipse cx="1" cy="5" rx="8" ry="3.2" fill="#233834" opacity="0.18" />
                    <polygon points="-5,4 -3,-4 3,-4 5,4" fill="#8B7B6B" stroke="#4E5A54" strokeWidth="0.9" />
                    <circle cx="0" cy="-5" r="2.2" fill={state.completed ? '#426B62' : '#9DC2B5'} />
                  </g>
                </g>
              );
            }

            if (route.kind === 'woodland-bridge') {
              return (
                <g key={route.id} data-route-id={route.id} data-route-state={routeStatus}>
                  {/* Bridge cast shadow on mist sea */}
                  <path
                    d={route.pathD}
                    transform="translate(0, 7)"
                    fill="none"
                    stroke="#233834"
                    strokeWidth="12"
                    strokeLinecap="round"
                    opacity="0.12"
                  />
                  {/* Stone/timber embankment */}
                  <path
                    d={route.pathD}
                    fill="none"
                    stroke="#8B7B6B"
                    strokeWidth="11"
                    strokeLinecap="round"
                    opacity="0.78"
                  />
                  <path
                    d={route.pathD}
                    fill="none"
                    stroke="#EAE0CC"
                    strokeWidth="7.5"
                    strokeLinecap="round"
                    opacity="0.92"
                  />
                  <path
                    d={route.pathD}
                    fill="none"
                    stroke={routeColor}
                    strokeWidth={state.completed ? 4.2 : 3.2}
                    strokeLinecap="round"
                    strokeDasharray={state.completed ? undefined : '7 6'}
                  />
                  {/* Physical 3D Timber & Stone Footbridge deck */}
                  <g transform={`translate(${route.midpoint.x}, ${route.midpoint.y}) rotate(${route.angleDeg})`}>
                    <rect x="-25" y="-5" width="50" height="16" rx="3" fill="#6F6256" opacity="0.85" />
                    <rect x="-25" y="-8" width="50" height="16" rx="3" fill="#EFE4CE" stroke={routeColor} strokeWidth="1.4" />
                    {[-15, -5, 5, 15].map((px) => (
                      <line key={px} x1={px} y1="-6" x2={px} y2="6" stroke="#8C7456" strokeWidth="1.2" />
                    ))}
                    <line x1="-25" y1="-7" x2="25" y2="-7" stroke={routeColor} strokeWidth="1.6" />
                    <line x1="-25" y1="7" x2="25" y2="7" stroke={routeColor} strokeWidth="1.6" />
                    <circle cx="-23" cy="-7" r="2.2" fill="#8B7B6B" stroke="#426B62" strokeWidth="0.8" />
                    <circle cx="23" cy="-7" r="2.2" fill="#8B7B6B" stroke="#426B62" strokeWidth="0.8" />
                    <circle cx="-23" cy="7" r="2.2" fill="#8B7B6B" stroke="#426B62" strokeWidth="0.8" />
                    <circle cx="23" cy="7" r="2.2" fill="#8B7B6B" stroke="#426B62" strokeWidth="0.8" />
                  </g>
                </g>
              );
            }

            if (route.kind === 'sky-bridge') {
              return (
                <g key={route.id} data-route-id={route.id} data-route-state={routeStatus}>
                  <path
                    d={route.pathD}
                    fill="none"
                    stroke="#F6FAF5"
                    strokeWidth="13"
                    strokeLinecap="round"
                    opacity="0.72"
                  />
                  <path
                    d={route.pathD}
                    fill="none"
                    stroke={routeColor}
                    strokeWidth={state.completed ? 4.8 : 3.6}
                    strokeLinecap="round"
                    strokeDasharray={state.completed ? undefined : '6 6'}
                  />
                  {/* Floating cloud stepping platforms */}
                  {[
                    { dx: -26, dy: 24, rx: 14, ry: 6 },
                    { dx: 0, dy: 0, rx: 16, ry: 7 },
                    { dx: 26, dy: -22, rx: 14, ry: 6 },
                  ].map((plat, idx) => (
                    <g key={idx} transform={`translate(${route.midpoint.x + plat.dx}, ${route.midpoint.y + plat.dy})`}>
                      <ellipse cx="0" cy="8" rx={plat.rx * 0.9} ry={plat.ry * 0.6} fill="#233834" opacity="0.14" />
                      <path
                        d={`M ${-plat.rx} 0 L ${-plat.rx * 0.6} ${plat.ry + 4} L ${plat.rx * 0.6} ${plat.ry + 4} L ${plat.rx} 0 Z`}
                        fill="#6F6256"
                        opacity="0.85"
                      />
                      <ellipse cx="0" cy="0" rx={plat.rx} ry={plat.ry} fill="#FFFFFF" stroke="#8EB8A8" strokeWidth="1" />
                    </g>
                  ))}
                </g>
              );
            }

            // high-altitude-bridge (cloud -> ai-frontier)
            return (
              <g key={route.id} data-route-id={route.id} data-route-state={routeStatus}>
                <path
                  d={route.pathD}
                  transform="translate(0, 6)"
                  fill="none"
                  stroke="#233834"
                  strokeWidth="10"
                  strokeLinecap="round"
                  opacity="0.12"
                />
                <path
                  d={route.pathD}
                  fill="none"
                  stroke="#DCE9DD"
                  strokeWidth="11"
                  strokeLinecap="round"
                  opacity="0.7"
                />
                <path
                  d={route.pathD}
                  fill="none"
                  stroke={routeColor}
                  strokeWidth={state.completed ? 5.2 : 4}
                  strokeLinecap="round"
                  strokeDasharray={state.completed ? undefined : '6 6'}
                />
                <TimberBridgeSvg
                  x={route.midpoint.x}
                  y={route.midpoint.y}
                  angleDeg={route.angleDeg}
                  scale={0.96}
                />
              </g>
            );
          })}

          {/* ==================== ISLAND 1: FOUNDATION ISLAND ==================== */}
          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.islandAria(WORLD_ISLANDS.foundation.label, fndSummary.completedCount, fndSummary.totalCount, fndSummary.percentage)}
            onClick={() => onSelectIsland('foundation')}
            onKeyDown={(e) => handleIslandKeyDown(e, 'foundation')}
            onMouseEnter={() => setHoveredIsland('foundation')}
            onMouseLeave={() => setHoveredIsland(null)}
            className="world-island-diorama cursor-pointer focus:outline-none"
          >
            {/* Soft Ambient Occlusion contact shadow */}
            <ellipse
              cx="250"
              cy="558"
              rx="182"
              ry="68"
              fill="url(#aoIslandShadowDesktop)"
              filter="url(#aoBlurDesktop)"
            />

            {/* Extruded 3D beveled soil & stone cliff underside (#8B7B6B / #6F6256 / #4E5A54) */}
            <path
              d="M 78 504 C 78 558, 148 594, 245 596 C 342 598, 414 565, 414 504 L 410 532 C 400 590, 332 622, 245 620 C 154 618, 86 584, 78 528 Z"
              fill="#4E5A54"
            />
            <path
              d="M 78 502 C 82 554, 150 586, 245 588 C 340 590, 410 558, 414 502 L 412 520 C 402 574, 334 606, 245 604 C 152 602, 84 568, 78 518 Z"
              fill="#6F6256"
            />
            <path
              d="M 78 498 C 82 544, 150 574, 245 576 C 340 578, 410 548, 414 498 L 413 508 C 406 556, 336 588, 245 586 C 150 584, 82 554, 78 508 Z"
              fill="#8B7B6B"
            />
            {/* Cliff facet shading */}
            <g stroke="#3E4A44" strokeWidth="0.9" opacity="0.4">
              <line x1="126" y1="564" x2="128" y2="588" />
              <line x1="184" y1="582" x2="185" y2="612" />
              <line x1="252" y1="586" x2="252" y2="618" />
              <line x1="322" y1="576" x2="320" y2="606" />
              <line x1="376" y1="548" x2="373" y2="574" />
            </g>

            {/* Sunlit upper terrain surface */}
            <path
              d="M 78 498 C 82 428, 165 385, 255 392 C 345 398, 412 442, 414 504 C 416 565, 342 598, 245 596 C 145 594, 74 558, 78 498 Z"
              fill="url(#foundationTopSun)"
              stroke={hoveredIsland === 'foundation' ? '#35584F' : '#6A9B83'}
              strokeWidth={hoveredIsland === 'foundation' ? 2.5 : 1.75}
              filter="url(#worldShadowDesktop)"
            />
            {/* Top-left rim highlight */}
            <path
              d="M 86 492 C 92 432, 170 392, 255 398 C 322 403, 376 430, 398 468"
              fill="none"
              stroke="#F6FAF5"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.6"
            />
            {/* Rolling elevated grassy PTIT campus tiers */}
            <ellipse cx="264" cy="450" rx="92" ry="38" fill="#B9DBBE" opacity="0.72" />
            <path
              d="M 96 516 Q 185 452 285 486 Q 355 508 398 518 C 382 562, 318 584, 245 582 C 165 580, 110 554, 96 516 Z"
              fill="#C3E2C8"
              opacity="0.88"
            />
            {/* Wooden/stone campus paths */}
            <path
              d="M 152 496 Q 210 472 262 458 M 262 458 Q 302 486 336 512 M 152 496 Q 238 524 336 512"
              fill="none"
              stroke="#E6DEC8"
              strokeWidth="4.5"
              strokeLinecap="round"
              opacity="0.88"
            />
            {/* Meadow creek */}
            <path
              d="M 218 424 C 236 456, 236 502, 206 544 C 190 566, 184 578, 186 588"
              fill="none"
              stroke="#86B3A5"
              strokeWidth="7.5"
              strokeLinecap="round"
            />
            {/* Gentle sea/water reflection ripples around Đảo Nền Tảng */}
            <g fill="none" strokeLinecap="round" pointerEvents="none">
              <path
                d="M 88 574 Q 146 618 242 626"
                stroke="#729F91"
                strokeWidth="1.6"
                className="diorama-water-ripple"
              />
              <path
                d="M 272 626 Q 354 616 404 568"
                stroke="#EAF2E8"
                strokeWidth="1.8"
                className="diorama-water-ripple"
                style={{ ['--ripple-delay' as string]: '-1.6s' }}
              />
              <path
                d="M 118 594 Q 186 632 288 634"
                stroke="#729F91"
                strokeWidth="1.2"
                className="diorama-water-ripple"
                style={{ ['--ripple-delay' as string]: '-2.8s' }}
              />
            </g>
            {/* Campus archway, library, coding pavilion, study labs & trees */}
            <PtitArchwaySvg x={148} y={488} scale={0.94} isNight={isNight} />
            <UniversityLibrarySvg x={265} y={444} scale={0.86} isNight={isNight} />
            <CodingPavilionSvg x={198} y={518} scale={0.68} isNight={isNight} />
            <StudyCabinSvg x={338} y={510} scale={0.84} isNight={isNight} />
            <LeafyTreeSvg x={106} y={528} scale={0.78} />
            <PineTreeSvg x={198} y={425} scale={0.74} />
            <PineTreeSvg x={365} y={466} scale={0.78} />
            <LeafyTreeSvg x={286} y={544} scale={0.72} />

            <IslandProgressPill
              x={WORLD_ISLANDS.foundation.pillPos.x}
              y={WORLD_ISLANDS.foundation.pillPos.y}
              width={WORLD_ISLANDS.foundation.pillWidth}
              label={WORLD_ISLANDS.foundation.label}
              completedCount={fndSummary.completedCount}
              totalCount={fndSummary.totalCount}
              percentage={fndSummary.percentage}
              isCurrent={travelerState.currentIslandId === 'foundation'}
              isHovered={hoveredIsland === 'foundation'}
            />
          </g>

          {/* ==================== ISLAND 2: THE GRAND ARENA ==================== */}
          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.islandAria(WORLD_ISLANDS.arena.label, arenaSummary.completedCount, arenaSummary.totalCount, arenaSummary.percentage)}
            onClick={() => onSelectIsland('arena')}
            onKeyDown={(e) => handleIslandKeyDown(e, 'arena')}
            onMouseEnter={() => setHoveredIsland('arena')}
            onMouseLeave={() => setHoveredIsland(null)}
            className="world-island-diorama cursor-pointer focus:outline-none"
          >
            {/* Soft AO contact shadow */}
            <ellipse
              cx="968"
              cy="568"
              rx="178"
              ry="70"
              fill="url(#aoIslandShadowDesktop)"
              filter="url(#aoBlurDesktop)"
            />

            {/* Extruded 3D earth & slate cliff skirt */}
            <path
              d="M 806 516 C 808 574, 870 610, 962 612 C 1056 614, 1130 584, 1132 520 L 1128 548 C 1118 606, 1046 636, 962 634 C 874 632, 812 598, 806 544 Z"
              fill="#4E5A54"
            />
            <path
              d="M 806 514 C 810 568, 872 602, 962 604 C 1054 606, 1128 576, 1132 518 L 1130 534 C 1120 590, 1048 620, 962 618 C 872 616, 810 582, 806 530 Z"
              fill="#6F6256"
            />
            <path
              d="M 806 510 C 810 558, 872 590, 962 592 C 1054 594, 1128 566, 1132 512 L 1131 522 C 1122 572, 1050 602, 962 600 C 872 598, 810 568, 806 520 Z"
              fill="#8B7B6B"
            />

            {/* Ancient primordial forest plateau */}
            <path
              d="M 806 516 C 804 452, 876 410, 968 412 C 1060 414, 1134 456, 1132 520 C 1130 584, 1056 614, 962 612 C 870 610, 808 574, 806 516 Z"
              fill="url(#arenaTopSun)"
              stroke={hoveredIsland === 'arena' ? '#A4D4C3' : '#5E9181'}
              strokeWidth={hoveredIsland === 'arena' ? 2.6 : 1.75}
              filter="url(#worldShadowDesktop)"
            />
            <ellipse cx="968" cy="512" rx="138" ry="74" fill="#3B6558" opacity="0.92" />

            {/* Subtle 3 forest trails inside the glade */}
            <g fill="none" stroke="#8EC0AE" strokeWidth="2.4" strokeLinecap="round" opacity="0.72">
              <path d="M 852 512 Q 915 470 985 506" />
              <path d="M 852 512 Q 918 514 985 512" />
              <path d="M 852 512 Q 918 558 985 518" />
            </g>

            {/* Giant layered trees, ruins, camp & sunken ancient stone sanctuary */}
            <PrimordialTreeSvg x={872} y={452} scale={0.72} />
            <PrimordialTreeSvg x={958} y={432} scale={0.78} flip />
            <PrimordialTreeSvg x={1055} y={456} scale={0.74} />
            <PrimordialTreeSvg x={868} y={556} scale={0.68} flip />
            <PrimordialTreeSvg x={1062} y={562} scale={0.72} />
            <PrepCampSvg x={844} y={512} scale={0.74} isNight={isNight} />
            <StoneArenaSvg x={1012} y={512} scale={1.12} />

            {/* Mossy 3D stone ruins */}
            <g opacity="0.9">
              <rect x="920" y="558" width="4.5" height="12" rx="0.8" fill="#A1B9AE" stroke="#213D35" strokeWidth="0.8" />
              <polygon points="924.5,558 927,556.5 927,568.5 924.5,570" fill="#6F867B" />
              <rect x="932" y="562" width="4.5" height="8" rx="0.8" fill="#89A499" stroke="#213D35" strokeWidth="0.8" />
            </g>

            <IslandProgressPill
              x={WORLD_ISLANDS.arena.pillPos.x}
              y={WORLD_ISLANDS.arena.pillPos.y}
              width={WORLD_ISLANDS.arena.pillWidth}
              label={WORLD_ISLANDS.arena.label}
              completedCount={arenaSummary.completedCount}
              totalCount={arenaSummary.totalCount}
              percentage={arenaSummary.percentage}
              isCurrent={travelerState.currentIslandId === 'arena'}
              isHovered={hoveredIsland === 'arena'}
            />
          </g>

          {/* ==================== ISLAND 3: CLOUD KINGDOM ==================== */}
          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.islandAria(WORLD_ISLANDS.cloud.label, cloudSummary.completedCount, cloudSummary.totalCount, cloudSummary.percentage)}
            onClick={() => onSelectIsland('cloud')}
            onKeyDown={(e) => handleIslandKeyDown(e, 'cloud')}
            onMouseEnter={() => setHoveredIsland('cloud')}
            onMouseLeave={() => setHoveredIsland(null)}
            className="world-island-diorama cursor-pointer focus:outline-none"
          >
            {/* Soft AO contact shadow */}
            <ellipse
              cx="568"
              cy="296"
              rx="172"
              ry="48"
              fill="url(#aoIslandShadowDesktop)"
              filter="url(#aoBlurDesktop)"
            />

            {/* Volumetric cloud mist halo */}
            <ellipse
              cx="568"
              cy="220"
              rx="178"
              ry="104"
              fill={hoveredIsland === 'cloud' ? '#D6EAE7' : '#DFEEEF'}
              stroke={hoveredIsland === 'cloud' ? '#426B62' : 'none'}
              strokeWidth={hoveredIsland === 'cloud' ? 1.8 : 0}
              opacity="0.72"
            />
            <ellipse
              cx="482"
              cy="264"
              rx="58"
              ry="18"
              fill="#F6FAF5"
              opacity="0.85"
              className="diorama-cloud-drift"
              style={{ ['--drift-duration' as string]: '18s' }}
            />
            <ellipse
              cx="648"
              cy="210"
              rx="54"
              ry="16"
              fill="#FFFFFF"
              opacity="0.82"
              className="diorama-cloud-drift"
              style={{ ['--drift-duration' as string]: '22s', ['--drift-delay' as string]: '-5s' }}
            />

            {/* Internal physical sky bridge connecting Cloud Eng (lower) -> DevOps (upper) */}
            <path
              d="M 526 244 Q 576 204 614 190"
              fill="none"
              stroke="#6F6256"
              strokeWidth="6"
              strokeLinecap="round"
              opacity="0.28"
            />
            <path
              d="M 526 238 Q 576 198 614 184"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="10"
              strokeLinecap="round"
              opacity="0.92"
            />
            <path
              d="M 526 238 Q 576 198 614 184"
              fill="none"
              stroke="#729F91"
              strokeWidth="2.8"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />

            {/* Lower Cloud Engineering floating isometric tier */}
            <CloudObservatoryClusterSvg x={496} y={232} scale={1.06} />

            {/* Upper DevOps Engineering floating isometric tier */}
            <DevOpsRidgeSvg x={644} y={176} scale={1.08} />

            {/* Clear sub-region labels */}
            {(['cloud-eng', 'devops'] as const).map((sr) => {
              const info = WORLD_CLOUD_SUBREGION_LABELS[sr];
              return (
                <g key={sr} transform={`translate(${info.pos.x}, ${info.pos.y})`} pointerEvents="none">
                  <rect
                    x="-62"
                    y="-9.5"
                    width="124"
                    height="19"
                    rx="9.5"
                    fill="#F6FAF5"
                    fillOpacity="0.94"
                    stroke="#9CC4BC"
                    strokeWidth="0.95"
                  />
                  <text x="0" y="3.2" textAnchor="middle" fontSize="9.2" fontWeight="700" fill="#2E5854">
                    {info.label}
                  </text>
                </g>
              );
            })}

            <IslandProgressPill
              x={WORLD_ISLANDS.cloud.pillPos.x}
              y={WORLD_ISLANDS.cloud.pillPos.y}
              width={WORLD_ISLANDS.cloud.pillWidth}
              label={WORLD_ISLANDS.cloud.label}
              completedCount={cloudSummary.completedCount}
              totalCount={cloudSummary.totalCount}
              percentage={cloudSummary.percentage}
              isCurrent={travelerState.currentIslandId === 'cloud'}
              isHovered={hoveredIsland === 'cloud'}
            />
          </g>

          {/* ==================== ISLAND 4: AI FRONTIER ==================== */}
          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.islandAria(WORLD_ISLANDS['ai-frontier'].label, aiSummary.completedCount, aiSummary.totalCount, aiSummary.percentage)}
            onClick={() => onSelectIsland('ai-frontier')}
            onKeyDown={(e) => handleIslandKeyDown(e, 'ai-frontier')}
            onMouseEnter={() => setHoveredIsland('ai-frontier')}
            onMouseLeave={() => setHoveredIsland(null)}
            className="world-island-diorama cursor-pointer focus:outline-none"
          >
            {/* Soft AO contact shadow */}
            <ellipse
              cx="995"
              cy="278"
              rx="142"
              ry="50"
              fill="url(#aoIslandShadowDesktop)"
              filter="url(#aoBlurDesktop)"
            />

            {/* Extruded 3D mountain rock base (#8B7B6B / #6F6256 / #4E5A54) */}
            <path
              d="M 876 244 C 882 266, 925 280, 988 282 C 1042 284, 1098 268, 1112 224 L 1106 250 C 1092 292, 1038 306, 988 304 C 928 302, 886 286, 876 266 Z"
              fill="#4E5A54"
            />
            <path
              d="M 876 244 C 884 264, 926 276, 988 278 C 1042 280, 1096 264, 1112 224 L 1109 238 C 1094 278, 1040 292, 988 290 C 926 288, 884 274, 876 256 Z"
              fill="#6F6256"
            />

            {/* Mountain summit island landmass with sunlit left vs shaded right rock facets */}
            <path
              d="M 876 244 L 928 164 L 968 184 L 1012 104 L 1068 176 L 1112 224 C 1098 268, 1042 284, 988 282 C 925 280, 882 266, 876 244 Z"
              fill="url(#aiTopSun)"
              stroke={hoveredIsland === 'ai-frontier' ? '#426B62' : '#7CA695'}
              strokeWidth={hoveredIsland === 'ai-frontier' ? 2.4 : 1.4}
              filter="url(#worldShadowDesktop)"
            />
            {/* Shaded right rock facets */}
            <polygon points="1012,104 1068,176 1112,224 1040,248 1012,180" fill="#8EAE9E" opacity="0.52" />
            <polygon points="928,164 968,184 956,232 928,220" fill="#9BBAA9" opacity="0.45" />
            {/* Snow crowns */}
            <polygon points="984,148 1012,104 1040,148 1024,138 1012,152 998,138" fill="#F6FAF5" opacity="0.94" />
            <polygon points="906,192 928,164 950,192 936,184 928,194 918,184" fill="#F6FAF5" opacity="0.86" />

            {/* Cloud-kissed ridge */}
            <ellipse cx="930" cy="228" rx="34" ry="8.5" fill="#F6FAF5" opacity="0.72" />
            <ellipse cx="1062" cy="212" rx="30" ry="8" fill="#F6FAF5" opacity="0.68" />

            {/* Subtle luminous sage/teal data-pipeline conduit */}
            <path
              d="M 946 242 Q 968 228 990 214"
              fill="none"
              stroke="#729F91"
              strokeWidth="2"
              strokeDasharray="3 3"
              opacity="0.8"
              className="diorama-conduit-pulse"
            />

            <GpuComputePadSvg x={944} y={244} scale={0.72} />
            <AiResearchTowerSvg x={998} y={210} scale={1.06} isNight={isNight} />

            <IslandProgressPill
              x={WORLD_ISLANDS['ai-frontier'].pillPos.x}
              y={WORLD_ISLANDS['ai-frontier'].pillPos.y}
              width={WORLD_ISLANDS['ai-frontier'].pillWidth}
              label={WORLD_ISLANDS['ai-frontier'].label}
              completedCount={aiSummary.completedCount}
              totalCount={aiSummary.totalCount}
              percentage={aiSummary.percentage}
              isCurrent={travelerState.currentIslandId === 'ai-frontier'}
              isHovered={hoveredIsland === 'ai-frontier'}
            />
          </g>

          {/* ==================== PTIT GRADUATION BEACON (Sep 15, 2029) ==================== */}
          <path
            d={gradTrailD}
            fill="none"
            stroke={travelerState.graduationCompleted ? '#C2A353' : '#9CC4B5'}
            strokeWidth="3.6"
            strokeDasharray={travelerState.graduationCompleted ? undefined : '5 5'}
            strokeLinecap="round"
          />

          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.graduationAria}
            onClick={() => graduationMilestone && onSelectMilestone(graduationMilestone)}
            onKeyDown={handleGraduationKeyDown}
            onMouseEnter={() => setGraduationHovered(true)}
            onMouseLeave={() => setGraduationHovered(false)}
            className="cursor-pointer focus:outline-none"
          >
            <ellipse cx={WORLD_GRADUATION_BEACON.pos.x} cy={WORLD_GRADUATION_BEACON.pos.y + 22} rx="46" ry="16" fill="#D5E7D9" stroke={graduationHovered ? '#426B62' : '#9DC0AE'} strokeWidth="1.3" />
            <GraduationBeaconSvg
              x={WORLD_GRADUATION_BEACON.pos.x}
              y={WORLD_GRADUATION_BEACON.pos.y}
              scale={1.05}
              completed={travelerState.graduationCompleted}
            />
            <g transform={`translate(${WORLD_GRADUATION_BEACON.pillPos.x}, ${WORLD_GRADUATION_BEACON.pillPos.y})`}>
              <rect
                x="-98"
                y="-14"
                width="196"
                height="28"
                rx="14"
                fill={travelerState.graduationCompleted ? '#FCF9EE' : '#F6FAF5'}
                stroke={
                  travelerState.graduationCompleted
                    ? '#C2A353'
                    : graduationHovered
                      ? '#426B62'
                      : '#B8D4C3'
                }
                strokeWidth={graduationHovered || travelerState.graduationCompleted ? 1.6 : 1.2}
                filter="url(#worldShadowDesktop)"
              />
              <text
                x="0"
                y="3.5"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={travelerState.graduationCompleted ? '#35534A' : '#233834'}
              >
                {VI.worldMap.graduationPill}
              </text>
            </g>
          </g>

          {/* ==================== "YOU ARE HERE" TRAVELER BEACON ==================== */}
          <g
            transform={`translate(${travelerState.desktopBeaconPoint.x}, ${travelerState.desktopBeaconPoint.y})`}
            pointerEvents="none"
            data-testid="you-are-here-beacon"
          >
            <circle cx="0" cy="0" r="15" fill="#426B62" className="marker-halo-pulse" />
            <circle cx="0" cy="0" r="8.5" fill="#FFFFFF" stroke="#426B62" strokeWidth="2.4" filter="url(#worldShadowDesktop)" />
            <circle cx="0" cy="0" r="3.6" fill="#426B62" />
            <g transform="translate(0, -24)">
              <rect x="-48" y="-10" width="96" height="20" rx="10" fill="#426B62" filter="url(#worldShadowDesktop)" />
              <text x="0" y="3.5" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="#FFFFFF">
                {VI.worldMap.youAreHere}
              </text>
            </g>
          </g>
          </g>

          {/* Subtle Preset Tint Overlay & Night Fireflies */}
          <LivingMapTintAndFireflies
            prefix="world-desktop"
            width={WORLD_VIEWBOX.width}
            height={WORLD_VIEWBOX.height}
            resolvedPreset={resolvedPreset}
          />
        </svg>
        <DioramaTiltShiftFrame />
      </div>
    </section>
  );
}
