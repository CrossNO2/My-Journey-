import { useMemo } from 'react';
import {
  computeWorldTravelerState,
  GRADUATION_MILESTONE_ID,
  MOBILE_CLOUD_SUBREGION_LABELS,
  MOBILE_GRADUATION_BEACON,
  MOBILE_WORLD_ISLANDS,
  MOBILE_WORLD_ROUTES,
  MOBILE_WORLD_VIEWBOX,
  segmentsToSvgPath,
} from '../data/worldGeometry';
import { VI } from '../i18n/vi';
import { useResolvedSkyPreset } from '../store/skyPresetStore';
import type { IslandId, Milestone } from '../types/journey';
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

interface MobileWorldMapProps {
  milestones: Milestone[];
  onSelectIsland: (islandId: IslandId) => void;
  onSelectMilestone: (milestone: Milestone) => void;
}

function MobileIslandPill({
  x,
  y,
  width,
  label,
  completedCount,
  totalCount,
  percentage,
  isCurrent,
}: {
  x: number;
  y: number;
  width: number;
  label: string;
  completedCount: number;
  totalCount: number;
  percentage: number;
  isCurrent: boolean;
}) {
  const height = 36;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx="13"
        fill="#FFFFFF"
        fillOpacity="0.97"
        stroke={isCurrent ? '#426B62' : '#B8D4C3'}
        strokeWidth={isCurrent ? 1.8 : 1.2}
        filter="url(#worldShadowMobile)"
      />
      <text
        x="0"
        y="-2.5"
        textAnchor="middle"
        className="font-serif-journal"
        fontSize="12"
        fontWeight="700"
        fill="#233834"
      >
        {label}
      </text>
      <text
        x="0"
        y="11.5"
        textAnchor="middle"
        fontSize="9.8"
        fontWeight="600"
        fill={isCurrent ? '#426B62' : '#516B64'}
      >
        {`${completedCount}/${totalCount} · ${percentage}%`}
      </text>
    </g>
  );
}

export function MobileWorldMap({
  milestones,
  onSelectIsland,
  onSelectMilestone,
}: MobileWorldMapProps) {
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

  const gradTrailD = segmentsToSvgPath(MOBILE_GRADUATION_BEACON.trailSegments);

  return (
    <section
      aria-label={VI.worldMap.mobileSectionAria}
      className="mx-auto mt-2.5 w-full max-w-full overflow-x-hidden px-3 md:hidden"
      data-current-island={travelerState.currentIslandId}
    >
      <div className="mb-2 px-1 text-center">
        <p className="font-serif-journal text-[13px] italic text-[#516B64]">
          {VI.worldMap.tagline}
        </p>
      </div>

      <div className="relative overflow-hidden rounded-3xl border border-[#B8D4C3] bg-[#E5F0EC] shadow-sm">
        <svg
          viewBox={`0 0 ${MOBILE_WORLD_VIEWBOX.width} ${MOBILE_WORLD_VIEWBOX.height}`}
          role="img"
          aria-label={VI.worldMap.mobileSvgAria}
          className="block h-auto w-full select-none"
        >
          <defs>
            <linearGradient id="worldSkySeaMobile" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#E4F0EE" />
              <stop offset="50%" stopColor="#EAF2E8" />
              <stop offset="100%" stopColor="#DFECE6" />
            </linearGradient>
            <radialGradient id="horizonSunMobile" cx="50%" cy="94%" r="28%">
              <stop offset="0%" stopColor="#FFFBF0" stopOpacity="0.88" />
              <stop offset="60%" stopColor="#FAF6E8" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#EAF2E8" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="aoIslandShadowMobile" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#233834" stopOpacity="0.3" />
              <stop offset="68%" stopColor="#233834" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#233834" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="foundationTopMobile" x1="15%" y1="10%" x2="88%" y2="90%">
              <stop offset="0%" stopColor="#E1F0DD" />
              <stop offset="55%" stopColor="#CFE4D1" />
              <stop offset="100%" stopColor="#B8D4BE" />
            </linearGradient>
            <linearGradient id="arenaTopMobile" x1="15%" y1="10%" x2="88%" y2="90%">
              <stop offset="0%" stopColor="#3B6558" />
              <stop offset="55%" stopColor="#2E5247" />
              <stop offset="100%" stopColor="#213D35" />
            </linearGradient>
            <linearGradient id="aiTopMobile" x1="15%" y1="10%" x2="88%" y2="90%">
              <stop offset="0%" stopColor="#D7EAE0" />
              <stop offset="60%" stopColor="#BDD6C8" />
              <stop offset="100%" stopColor="#9ABAA9" />
            </linearGradient>
            <filter id="worldShadowMobile" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow
                dx="0"
                dy="2"
                stdDeviation="2.4"
                floodColor="#233834"
                floodOpacity="0.16"
              />
            </filter>
            <LivingMapDefs prefix="world-mobile" />
          </defs>

          <rect width={MOBILE_WORLD_VIEWBOX.width} height={MOBILE_WORLD_VIEWBOX.height} fill="url(#worldSkySeaMobile)" />
          <rect width={MOBILE_WORLD_VIEWBOX.width} height={MOBILE_WORLD_VIEWBOX.height} fill="url(#horizonSunMobile)" />

          <LivingMapBackdropAtmosphere
            prefix="world-mobile"
            width={MOBILE_WORLD_VIEWBOX.width}
            height={MOBILE_WORLD_VIEWBOX.height}
            resolvedPreset={resolvedPreset}
            mode="world"
            isMobile
          />

          {/* Mist sea ripples */}
          <g fill="none" stroke="#CFE2D8" strokeWidth="1.1" opacity="0.72">
            <path d="M 48 258 Q 105 250 160 258" />
            <path d="M 230 465 Q 285 458 340 465" />
            <path d="M 54 680 Q 105 674 155 680" />
          </g>

          {/* Drifting clouds */}
          <g fill="#F6FAF5" opacity="0.76">
            <ellipse cx="305" cy="48" rx="44" ry="10" />
            <ellipse cx="75" cy="365" rx="36" ry="9" />
            <ellipse cx="320" cy="692" rx="38" ry="9.5" />
          </g>

          {/* ==================== 4 MOBILE WORLD ROUTES ==================== */}
          {MOBILE_WORLD_ROUTES.map((route) => {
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
                    stroke={routeColor}
                    strokeWidth={state.completed ? 2.8 : 2}
                    strokeDasharray="5 6"
                    strokeLinecap="round"
                    opacity={state.completed ? 0.85 : state.brightened ? 0.62 : 0.4}
                  />
                </g>
              );
            }

            return (
              <g key={route.id} data-route-id={route.id} data-route-state={routeStatus}>
                <path
                  d={route.pathD}
                  fill="none"
                  stroke="#DCE9DD"
                  strokeWidth="10"
                  strokeLinecap="round"
                  opacity="0.72"
                />
                <path
                  d={route.pathD}
                  fill="none"
                  stroke={routeColor}
                  strokeWidth={state.completed ? 4.8 : 3.8}
                  strokeLinecap="round"
                  strokeDasharray={state.completed ? undefined : '6 5'}
                />
                {route.kind === 'woodland-bridge' && (
                  <g transform={`translate(${route.midpoint.x}, ${route.midpoint.y}) rotate(${route.angleDeg})`}>
                    <rect x="-18" y="-6.5" width="36" height="13" rx="2.5" fill="#E6D6BC" stroke={routeColor} strokeWidth="1.2" />
                    {[-9, 0, 9].map((px) => (
                      <line key={px} x1={px} y1="-5" x2={px} y2="5" stroke="#8C7456" strokeWidth="1" />
                    ))}
                  </g>
                )}
                {route.kind === 'high-altitude-bridge' && (
                  <TimberBridgeSvg
                    x={route.midpoint.x}
                    y={route.midpoint.y}
                    angleDeg={route.angleDeg}
                    scale={0.72}
                  />
                )}
              </g>
            );
          })}

          {/* ==================== 1. FOUNDATION ISLAND ==================== */}
          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.islandAria(MOBILE_WORLD_ISLANDS.foundation.label, fndSummary.completedCount, fndSummary.totalCount, fndSummary.percentage)}
            onClick={() => onSelectIsland('foundation')}
            onKeyDown={(e) => handleIslandKeyDown(e, 'foundation')}
            className="cursor-pointer focus:outline-none"
          >
            <ellipse cx="179" cy="176" rx="122" ry="38" fill="url(#aoIslandShadowMobile)" />
            {/* Extruded 3D cliff underside */}
            <path
              d="M 64 130 C 62 170, 116 188, 178 190 C 240 192, 294 174, 294 130 L 291 146 C 284 186, 234 204, 178 202 C 118 200, 68 182, 64 144 Z"
              fill="#4E5A54"
            />
            <path
              d="M 64 128 C 62 166, 116 184, 178 186 C 240 188, 294 170, 294 128 L 292 138 C 286 176, 236 194, 178 192 C 118 190, 68 172, 64 138 Z"
              fill="#6F6256"
            />
            <path
              d="M 64 128 C 66 80, 118 54, 180 56 C 242 58, 294 84, 294 130 C 294 174, 240 192, 178 190 C 116 188, 62 170, 64 128 Z"
              fill="url(#foundationTopMobile)"
              stroke="#7CA892"
              strokeWidth="1.4"
              filter="url(#worldShadowMobile)"
            />
            <ellipse cx="192" cy="108" rx="66" ry="26" fill="#B9DBBE" opacity="0.68" />
            <PtitArchwaySvg x={114} y={120} scale={0.72} isNight={isNight} />
            <UniversityLibrarySvg x={198} y={100} scale={0.72} isNight={isNight} />
            <CodingPavilionSvg x={148} y={146} scale={0.56} isNight={isNight} />
            <StudyCabinSvg x={246} y={140} scale={0.68} isNight={isNight} />
            <LeafyTreeSvg x={84} y={142} scale={0.64} />
            <PineTreeSvg x={152} y={76} scale={0.62} />

            <MobileIslandPill
              x={MOBILE_WORLD_ISLANDS.foundation.pillPos.x}
              y={MOBILE_WORLD_ISLANDS.foundation.pillPos.y}
              width={MOBILE_WORLD_ISLANDS.foundation.pillWidth}
              label={MOBILE_WORLD_ISLANDS.foundation.label}
              completedCount={fndSummary.completedCount}
              totalCount={fndSummary.totalCount}
              percentage={fndSummary.percentage}
              isCurrent={travelerState.currentIslandId === 'foundation'}
            />
          </g>

          {/* ==================== 2. THE GRAND ARENA BRANCH ==================== */}
          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.islandAria(MOBILE_WORLD_ISLANDS.arena.label, arenaSummary.completedCount, arenaSummary.totalCount, arenaSummary.percentage)}
            onClick={() => onSelectIsland('arena')}
            onKeyDown={(e) => handleIslandKeyDown(e, 'arena')}
            className="cursor-pointer focus:outline-none"
          >
            <ellipse cx="225" cy="378" rx="118" ry="38" fill="url(#aoIslandShadowMobile)" />
            {/* Extruded 3D cliff underside */}
            <path
              d="M 114 328 C 114 368, 160 390, 222 392 C 286 394, 336 372, 336 330 L 333 346 C 326 384, 280 406, 222 404 C 162 402, 118 380, 114 344 Z"
              fill="#4E5A54"
            />
            <path
              d="M 114 326 C 114 364, 160 386, 222 388 C 286 390, 336 368, 336 328 L 334 338 C 328 374, 282 396, 222 394 C 162 392, 118 372, 114 336 Z"
              fill="#6F6256"
            />
            <path
              d="M 114 328 C 114 282, 162 256, 224 258 C 286 260, 336 288, 336 330 C 336 372, 286 394, 222 392 C 160 390, 114 368, 114 328 Z"
              fill="url(#arenaTopMobile)"
              stroke="#4E7A6D"
              strokeWidth="1.4"
              filter="url(#worldShadowMobile)"
            />
            <ellipse cx="225" cy="326" rx="92" ry="48" fill="#3B6558" />
            <g fill="none" stroke="#8EC0AE" strokeWidth="1.8" strokeLinecap="round" opacity="0.72">
              <path d="M 148 326 Q 192 298 240 322" />
              <path d="M 148 326 Q 192 326 240 326" />
              <path d="M 148 326 Q 192 354 240 330" />
            </g>
            <PrimordialTreeSvg x={162} y={282} scale={0.56} />
            <PrimordialTreeSvg x={286} y={286} scale={0.58} flip />
            <PrimordialTreeSvg x={288} y={362} scale={0.54} />
            <PrepCampSvg x={144} y={326} scale={0.58} isNight={isNight} />
            <StoneArenaSvg x={254} y={326} scale={0.86} />

            <MobileIslandPill
              x={MOBILE_WORLD_ISLANDS.arena.pillPos.x}
              y={MOBILE_WORLD_ISLANDS.arena.pillPos.y}
              width={MOBILE_WORLD_ISLANDS.arena.pillWidth}
              label={MOBILE_WORLD_ISLANDS.arena.label}
              completedCount={arenaSummary.completedCount}
              totalCount={arenaSummary.totalCount}
              percentage={arenaSummary.percentage}
              isCurrent={travelerState.currentIslandId === 'arena'}
            />
          </g>

          {/* ==================== 3. CLOUD KINGDOM (Cloud Eng & DevOps) ==================== */}
          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.islandAria(MOBILE_WORLD_ISLANDS.cloud.label, cloudSummary.completedCount, cloudSummary.totalCount, cloudSummary.percentage)}
            onClick={() => onSelectIsland('cloud')}
            onKeyDown={(e) => handleIslandKeyDown(e, 'cloud')}
            className="cursor-pointer focus:outline-none"
          >
            <ellipse cx="192" cy="596" rx="124" ry="34" fill="url(#aoIslandShadowMobile)" />
            <ellipse cx="192" cy="548" rx="134" ry="74" fill="#DFEEEF" opacity="0.78" />
            <path
              d="M 146 534 Q 186 556 226 572"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M 146 534 Q 186 556 226 572"
              fill="none"
              stroke="#729F91"
              strokeWidth="2.4"
              strokeDasharray="3.5 3.5"
              strokeLinecap="round"
            />

            <CloudObservatoryClusterSvg x={136} y={534} scale={0.78} withAirship={false} />
            <DevOpsRidgeSvg x={246} y={576} scale={0.8} />

            {(['cloud-eng', 'devops'] as const).map((sr) => {
              const info = MOBILE_CLOUD_SUBREGION_LABELS[sr];
              return (
                <g key={sr} transform={`translate(${info.pos.x}, ${info.pos.y})`} pointerEvents="none">
                  <rect x="-42" y="-8.5" width="84" height="17" rx="8.5" fill="#F6FAF5" stroke="#9CC4BC" strokeWidth="0.9" />
                  <text x="0" y="3" textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#2E5854">
                    {info.label}
                  </text>
                </g>
              );
            })}

            <MobileIslandPill
              x={MOBILE_WORLD_ISLANDS.cloud.pillPos.x}
              y={MOBILE_WORLD_ISLANDS.cloud.pillPos.y}
              width={MOBILE_WORLD_ISLANDS.cloud.pillWidth}
              label={MOBILE_WORLD_ISLANDS.cloud.label}
              completedCount={cloudSummary.completedCount}
              totalCount={cloudSummary.totalCount}
              percentage={cloudSummary.percentage}
              isCurrent={travelerState.currentIslandId === 'cloud'}
            />
          </g>

          {/* ==================== 4. AI FRONTIER ==================== */}
          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.islandAria(MOBILE_WORLD_ISLANDS['ai-frontier'].label, aiSummary.completedCount, aiSummary.totalCount, aiSummary.percentage)}
            onClick={() => onSelectIsland('ai-frontier')}
            onKeyDown={(e) => handleIslandKeyDown(e, 'ai-frontier')}
            className="cursor-pointer focus:outline-none"
          >
            <ellipse cx="202" cy="804" rx="106" ry="30" fill="url(#aoIslandShadowMobile)" />
            {/* Extruded 3D mountain rock base */}
            <path
              d="M 102 778 C 110 796, 154 806, 202 806 C 246 806, 288 796, 298 764 L 294 780 C 284 810, 244 820, 202 820 C 154 820, 114 810, 102 792 Z"
              fill="#4E5A54"
            />
            <path
              d="M 102 778 C 110 794, 154 802, 202 802 C 246 802, 288 792, 298 764 L 296 772 C 286 800, 246 810, 202 810 C 154 810, 112 800, 102 784 Z"
              fill="#6F6256"
            />
            <path
              d="M 102 778 L 148 712 L 182 728 L 214 676 L 260 726 L 298 764 C 288 796, 246 806, 202 806 C 154 806, 110 796, 102 778 Z"
              fill="url(#aiTopMobile)"
              stroke="#7CA695"
              strokeWidth="1.4"
              filter="url(#worldShadowMobile)"
            />
            <polygon points="214,676 260,726 298,764 236,784 214,732" fill="#8EAE9E" opacity="0.5" />
            <polygon points="193,710 214,676 235,710 222,702 214,713 204,702" fill="#F6FAF5" opacity="0.92" />
            <GpuComputePadSvg x={156} y={774} scale={0.58} />
            <AiResearchTowerSvg x={208} y={752} scale={0.86} isNight={isNight} />

            <MobileIslandPill
              x={MOBILE_WORLD_ISLANDS['ai-frontier'].pillPos.x}
              y={MOBILE_WORLD_ISLANDS['ai-frontier'].pillPos.y}
              width={MOBILE_WORLD_ISLANDS['ai-frontier'].pillWidth}
              label={MOBILE_WORLD_ISLANDS['ai-frontier'].label}
              completedCount={aiSummary.completedCount}
              totalCount={aiSummary.totalCount}
              percentage={aiSummary.percentage}
              isCurrent={travelerState.currentIslandId === 'ai-frontier'}
            />
          </g>

          {/* ==================== 5. PTIT GRADUATION BEACON ==================== */}
          <path
            d={gradTrailD}
            fill="none"
            stroke={travelerState.graduationCompleted ? '#C2A353' : '#9CC4B5'}
            strokeWidth="3.2"
            strokeDasharray={travelerState.graduationCompleted ? undefined : '4.5 4.5'}
            strokeLinecap="round"
          />

          <g
            role="button"
            tabIndex={0}
            aria-label={VI.worldMap.graduationAria}
            onClick={() => graduationMilestone && onSelectMilestone(graduationMilestone)}
            onKeyDown={handleGraduationKeyDown}
            className="cursor-pointer focus:outline-none"
          >
            <ellipse cx={MOBILE_GRADUATION_BEACON.pos.x} cy={MOBILE_GRADUATION_BEACON.pos.y + 18} rx="40" ry="13" fill="#D5E7D9" stroke="#9DC0AE" strokeWidth="1.2" />
            <GraduationBeaconSvg
              x={MOBILE_GRADUATION_BEACON.pos.x}
              y={MOBILE_GRADUATION_BEACON.pos.y}
              scale={0.88}
              completed={travelerState.graduationCompleted}
            />
            <g transform={`translate(${MOBILE_GRADUATION_BEACON.pillPos.x}, ${MOBILE_GRADUATION_BEACON.pillPos.y})`}>
              <rect
                x="-98"
                y="-13"
                width="196"
                height="26"
                rx="13"
                fill={travelerState.graduationCompleted ? '#FCF9EE' : '#F6FAF5'}
                stroke={travelerState.graduationCompleted ? '#C2A353' : '#B8D4C3'}
                strokeWidth="1.2"
                filter="url(#worldShadowMobile)"
              />
              <text
                x="0"
                y="3.2"
                textAnchor="middle"
                fontSize="9.8"
                fontWeight="700"
                fill={travelerState.graduationCompleted ? '#35534A' : '#233834'}
              >
                {VI.worldMap.graduationPill}
              </text>
            </g>
          </g>

          {/* ==================== "YOU ARE HERE" TRAVELER BEACON ==================== */}
          <g
            transform={`translate(${travelerState.mobileBeaconPoint.x}, ${travelerState.mobileBeaconPoint.y})`}
            pointerEvents="none"
            data-testid="mobile-you-are-here-beacon"
          >
            <circle cx="0" cy="0" r="14" fill="#426B62" className="marker-halo-pulse" />
            <circle cx="0" cy="0" r="7.8" fill="#FFFFFF" stroke="#426B62" strokeWidth="2.2" filter="url(#worldShadowMobile)" />
            <circle cx="0" cy="0" r="3.2" fill="#426B62" />
            <g transform="translate(0, -22)">
              <rect x="-46" y="-9.5" width="92" height="19" rx="9.5" fill="#426B62" filter="url(#worldShadowMobile)" />
              <text x="0" y="3.2" textAnchor="middle" fontSize="9.4" fontWeight="700" fill="#FFFFFF">
                {VI.worldMap.youAreHere}
              </text>
            </g>
          </g>

          <LivingMapTintAndFireflies
            prefix="world-mobile"
            width={MOBILE_WORLD_VIEWBOX.width}
            height={MOBILE_WORLD_VIEWBOX.height}
            resolvedPreset={resolvedPreset}
            isMobile
          />
        </svg>
      </div>
    </section>
  );
}
