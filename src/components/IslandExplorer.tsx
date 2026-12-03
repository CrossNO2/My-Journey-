import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Compass, Eye, EyeOff, Plus } from 'lucide-react';
import { resolveMilestoneAnchor } from '../data/structureRegistry';
import type { MilestoneSpatialAnchor } from '../data/structureRegistry';
import { computeIslandTrailLayout } from '../data/worldGeometry';
import type { IslandTrailLayout } from '../data/worldGeometry';
import { getStatusLabel, VI } from '../i18n/vi';
import { useResolvedSkyPreset } from '../store/skyPresetStore';
import { emitNearbyMilestone, setTravelerPositionFrom2D } from '../store/travelerBridge';
import type { IslandId, Milestone } from '../types/journey';
import { calculateIslandProgress } from '../utils/progress';
import { ISLAND_META } from '../utils/theme';
import { DioramaTiltShiftFrame } from './DioramaTiltShiftFrame';
import { IslandLandmarks } from './IslandLandmarks';
import {
  LivingMapBackdropAtmosphere,
  LivingMapDefs,
  LivingMapTintAndFireflies,
} from './map2d/LivingMapAtmosphere';
import { TravelerAvatar2D } from './map2d/TravelerAvatar2D';
import { MilestoneNode } from './MilestoneNode';

interface IslandExplorerProps {
  islandId: IslandId;
  milestones: Milestone[];
  onBack: () => void;
  onSelectMilestone: (milestone: Milestone) => void;
  onAddMilestone: (islandId: IslandId) => void;
}

export function IslandExplorer({
  islandId,
  milestones,
  onBack,
  onSelectMilestone,
  onAddMilestone,
}: IslandExplorerProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const resolvedPreset = useResolvedSkyPreset();
  const isNight = resolvedPreset === 'twilight-night';
  const meta = ISLAND_META[islandId];
  const progress = useMemo(
    () => calculateIslandProgress(milestones, islandId),
    [milestones, islandId],
  );

  const desktopLayout = useMemo(
    () => computeIslandTrailLayout(islandId, milestones, false),
    [islandId, milestones],
  );
  const mobileLayout = useMemo(
    () => computeIslandTrailLayout(islandId, milestones, true),
    [islandId, milestones],
  );

  const anchorsByMilestoneId = useMemo(() => {
    const map = new Map<string, MilestoneSpatialAnchor>();
    for (const node of desktopLayout.nodes) {
      map.set(node.milestone.id, resolveMilestoneAnchor(node.milestone, milestones));
    }
    return map;
  }, [desktopLayout.nodes, milestones]);

  const activeTravelerMilestoneId = useMemo(() => {
    if (selectedMilestoneId && anchorsByMilestoneId.has(selectedMilestoneId)) {
      return selectedMilestoneId;
    }
    const inProgress = desktopLayout.nodes.find((n) => n.milestone.status === 'In Progress');
    if (inProgress) return inProgress.milestone.id;
    const completed = [...desktopLayout.nodes]
      .reverse()
      .find((n) => n.milestone.status === 'Completed');
    if (completed) return completed.milestone.id;
    return desktopLayout.nodes[0]?.milestone.id ?? null;
  }, [selectedMilestoneId, anchorsByMilestoneId, desktopLayout.nodes]);

  useEffect(() => {
    if (!activeTravelerMilestoneId) return;
    const anchor = anchorsByMilestoneId.get(activeTravelerMilestoneId);
    if (!anchor) return;
    setTravelerPositionFrom2D(islandId, anchor.u, anchor.v, anchor.tier, anchor.facingYaw);
    emitNearbyMilestone(activeTravelerMilestoneId);
  }, [islandId, activeTravelerMilestoneId, anchorsByMilestoneId]);

  const handleSelectMilestone = useCallback(
    (milestone: Milestone) => {
      setSelectedMilestoneId(milestone.id);
      const anchor = anchorsByMilestoneId.get(milestone.id);
      if (anchor) {
        setTravelerPositionFrom2D(islandId, anchor.u, anchor.v, anchor.tier, anchor.facingYaw);
      }
      emitNearbyMilestone(milestone.id);
      onSelectMilestone(milestone);
    },
    [anchorsByMilestoneId, islandId, onSelectMilestone],
  );

  const isArena = islandId === 'arena';

  const renderSvgContent = (
    layout: IslandTrailLayout,
    isMobile: boolean,
    filterId: string,
  ) => {
    const livingPrefix = `${isMobile ? 'island-mobile' : 'island-desktop'}-${islandId}`;
    return (
    <>
      <defs>
        <filter id={filterId} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow
            dx="0"
            dy="1.6"
            stdDeviation="2.2"
            floodColor="#233834"
            floodOpacity="0.14"
          />
        </filter>
        <LivingMapDefs prefix={livingPrefix} />
      </defs>

      <IslandLandmarks
        islandId={islandId}
        viewBox={layout.viewBox}
        landmarkAnchors={layout.landmarkAnchors}
        arenaSeasons={layout.arenaSeasons}
        isMobile={isMobile}
        isNight={isNight}
      />

      {/* Living 2D Sky Clouds, Water Shimmer & Twilight Stars */}
      <LivingMapBackdropAtmosphere
        prefix={livingPrefix}
        width={layout.viewBox.width}
        height={layout.viewBox.height}
        resolvedPreset={resolvedPreset}
        mode="island"
        islandId={islandId}
        isMobile={isMobile}
      />

      {/* Trail paths */}
      {layout.trails.map((trail) => {
        const pct = Math.max(0, Math.min(100, Math.round(trail.completedRatio * 100)));
        return (
          <g key={trail.id}>
            {/* Embankment */}
            <path
              d={trail.pathD}
              fill="none"
              stroke={isArena ? '#233F37' : '#D9E8DA'}
              strokeWidth={isMobile ? 12 : 14}
              strokeLinecap="round"
              opacity={isArena ? 0.65 : 0.88}
            />
            {/* Upcoming trail */}
            <path
              d={trail.pathD}
              fill="none"
              stroke={trail.strokeColor}
              strokeWidth={isMobile ? 5.5 : 6.5}
              strokeLinecap="round"
              strokeDasharray={trail.dashed ? '6 6' : undefined}
            />
            {/* Completed prefix */}
            {pct > 0 && !trail.dashed && (
              <path
                d={trail.pathD}
                pathLength={100}
                fill="none"
                stroke={trail.completedStrokeColor}
                strokeWidth={isMobile ? 5.8 : 6.8}
                strokeLinecap="round"
                strokeDasharray={`${pct} 100`}
              />
            )}
            {/* Subtle center stitch */}
            <path
              d={trail.pathD}
              fill="none"
              stroke="#F6FAF5"
              strokeWidth="1.2"
              strokeDasharray="4 6"
              strokeLinecap="round"
              opacity="0.55"
            />
          </g>
        );
      })}

      {/* Subtle Preset Tint Overlay & Night Fireflies (underneath pills so labels stay crisp) */}
      <LivingMapTintAndFireflies
        prefix={livingPrefix}
        width={layout.viewBox.width}
        height={layout.viewBox.height}
        resolvedPreset={resolvedPreset}
        isArena={isArena}
        isMobile={isMobile}
      />

      {/* Region / trail labels */}
      {layout.regionLabels.map((region) => {
        const labelLen = region.sublabel
          ? Math.max(region.label.length, region.sublabel.length * 0.85)
          : region.label.length;
        const boxW = Math.max(138, Math.min(276, Math.round(labelLen * 6.5 + 30)));
        const boxH = region.sublabel ? 34 : 22;

        return (
          <g
            key={region.id}
            transform={`translate(${region.pos.x}, ${region.pos.y})`}
            pointerEvents="none"
          >
            <rect
              x={-boxW / 2}
              y={-boxH / 2}
              width={boxW}
              height={boxH}
              rx={boxH / 2}
              fill={isArena ? '#1E322E' : '#FFFFFF'}
              fillOpacity={isArena ? 0.94 : 0.96}
              stroke={isArena ? '#96C4B6' : '#8EB8A5'}
              strokeWidth="1.25"
            />
            <text
              x="0"
              y={region.sublabel ? -2 : 3.4}
              textAnchor="middle"
              fontSize="10.2"
              fontWeight="700"
              fill={isArena ? '#EAF2E8' : '#35584F'}
            >
              {region.label}
            </text>
            {region.sublabel && (
              <text
                x="0"
                y="10.5"
                textAnchor="middle"
                fontSize="8.6"
                fontWeight="500"
                fill={isArena ? '#B8D4C3' : '#516B64'}
              >
                {region.sublabel}
              </text>
            )}
          </g>
        );
      })}

      {/* Milestone nodes (render hovered node last so its pill sits on top) */}
      {[...layout.nodes]
        .sort((a, b) =>
          a.milestone.id === hoveredId ? 1 : b.milestone.id === hoveredId ? -1 : 0,
        )
        .map((nodeLayout) => (
          <MilestoneNode
            key={nodeLayout.milestone.id}
            layout={nodeLayout}
            archetype={anchorsByMilestoneId.get(nodeLayout.milestone.id)?.archetype}
            isArena={isArena}
            isNight={isNight}
            isHovered={hoveredId === nodeLayout.milestone.id}
            showLabel={showLabels}
            isMobile={isMobile}
            filterId={filterId}
            onHoverChange={(hovered) =>
              setHoveredId(hovered ? nodeLayout.milestone.id : null)
            }
            onSelect={handleSelectMilestone}
          />
        ))}

      {/* Synced 2D Sky-inspired Traveler Avatar */}
      {(() => {
        const travelerNode =
          layout.nodes.find((n) => n.milestone.id === activeTravelerMilestoneId) ??
          layout.nodes[0];
        if (!travelerNode) return null;
        return (
          <TravelerAvatar2D
            islandId={islandId}
            targetPos={{
              x: travelerNode.nodePos.x,
              y: travelerNode.nodePos.y - (isMobile ? 18 : 20),
            }}
            isArena={isArena}
            isMobile={isMobile}
          />
        );
      })()}
    </>
    );
  };

  return (
    <section
      key={islandId}
      aria-label={`${meta.label}`}
      className="island-explorer-enter mx-auto mt-3 max-w-7xl px-3 sm:px-6 lg:px-8"
    >
      {/* Explorer Top Bar */}
      <div className="mb-3 flex flex-col gap-3 rounded-2xl border border-[#B8D4C3] bg-[#F6FAF5]/95 px-4 py-3 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-3 py-1.5 text-xs font-semibold text-[#426B62] shadow-2xs transition-colors hover:border-[#729F91] hover:bg-[#EAF2E8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{VI.islandExplorer.returnToMap}</span>
          </button>

          <span className="hidden text-xs font-medium text-[#516B64] sm:inline">
            {VI.islandExplorer.breadcrumbRoot} → <span className="font-semibold text-[#233834]">{meta.label}</span>
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 shrink-0 text-[#426B62]" />
              <h2 className="font-serif-journal text-lg font-semibold text-[#233834] sm:text-xl">
                {meta.label}
              </h2>
            </div>
            <p className="text-xs text-[#516B64]">{meta.subtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
          <button
            type="button"
            onClick={() => setShowLabels((prev) => !prev)}
            aria-pressed={showLabels}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold shadow-2xs transition-colors ${
              showLabels
                ? 'border-[#729F91] bg-[#EAF2E8] text-[#233834]'
                : 'border-[#B8D4C3] bg-white text-[#516B64] hover:border-[#729F91] hover:text-[#233834]'
            }`}
          >
            {showLabels ? (
              <Eye className="h-3.5 w-3.5 text-[#426B62]" />
            ) : (
              <EyeOff className="h-3.5 w-3.5 text-[#516B64]" />
            )}
            <span>{showLabels ? VI.islandExplorer.hideLabels : VI.islandExplorer.showLabels}</span>
          </button>
          {/* Compact island progress bar */}
          <div className="flex min-w-[190px] items-center gap-3 rounded-xl border border-[#B8D4C3]/80 bg-white px-3 py-1.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#233834]">
                <span>
                  {progress.completedCount} / {progress.totalCount} {VI.islandExplorer.doneSuffix}
                </span>
                <span className="text-[#426B62]">{progress.percentage}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EAF2E8]">
                <div
                  className="h-full rounded-full bg-[#426B62] transition-all duration-300"
                  style={{ width: `${progress.percentage}%` }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onAddMilestone(islandId)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#426B62] px-3 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#34564E]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{VI.islandExplorer.addMilestone}</span>
          </button>
        </div>
      </div>

      {/* Subtle status legend */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#516B64]">
        <p className="font-serif-journal italic">{meta.description}</p>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#426B62]" />
            {getStatusLabel('Completed')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border border-[#729F91] bg-[#EAF4F1]" />
            {getStatusLabel('In Progress')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full border border-[#B8D4C3] bg-[#F6FAF5]" />
            {getStatusLabel('Upcoming')}
          </span>
        </div>
      </div>

      {/* Illustrated Island Trail Canvas */}
      <div className="relative overflow-hidden rounded-3xl border border-[#B8D4C3] bg-[#EAF2E8] shadow-md ring-1 ring-[#729F91]/15">
        {progress.totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
            <Compass className="h-8 w-8 text-[#729F91]" />
            <h3 className="font-serif-journal mt-3 text-lg font-semibold text-[#233834]">
              {VI.islandExplorer.emptyTitle(meta.label)}
            </h3>
            <p className="mt-1 max-w-md text-xs text-[#516B64]">
              {VI.islandExplorer.emptySubtitle}
            </p>
            <button
              type="button"
              onClick={() => onAddMilestone(islandId)}
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#426B62] px-4 py-2 text-xs font-semibold text-white hover:bg-[#34564E]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{VI.islandExplorer.addMilestone}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Island Trail SVG */}
            <div className="hidden md:block">
              <svg
                viewBox={`0 0 ${desktopLayout.viewBox.width} ${desktopLayout.viewBox.height}`}
                role="img"
                aria-label={VI.islandExplorer.desktopTrailAria(meta.label)}
                className="h-auto w-full select-none"
              >
                {renderSvgContent(desktopLayout, false, `island-shadow-desktop-${islandId}`)}
              </svg>
            </div>

            {/* Mobile Vertical Island Trail SVG */}
            <div className="md:hidden">
              <svg
                viewBox={`0 0 ${mobileLayout.viewBox.width} ${mobileLayout.viewBox.height}`}
                role="img"
                aria-label={VI.islandExplorer.mobileTrailAria(meta.label)}
                className="h-auto w-full select-none"
              >
                {renderSvgContent(mobileLayout, true, `island-shadow-mobile-${islandId}`)}
              </svg>
            </div>

            <DioramaTiltShiftFrame variant={isArena ? 'arena' : 'sage'} />
          </>
        )}
      </div>
    </section>
  );
}
