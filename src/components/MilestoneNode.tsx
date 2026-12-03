import { useState } from 'react';
import type { StructureArchetype } from '../data/structureRegistry';
import type { IslandTrailNodeLayout } from '../data/worldGeometry';
import { getStatusLabel } from '../i18n/vi';
import type { Milestone } from '../types/journey';
import { StructureIcon } from './map2d/StructureIcons';

interface MilestoneNodeProps {
  layout: IslandTrailNodeLayout;
  archetype?: StructureArchetype;
  isArena?: boolean;
  isNight?: boolean;
  isHovered: boolean;
  showLabel?: boolean;
  isMobile?: boolean;
  filterId: string;
  onHoverChange: (hovered: boolean) => void;
  onSelect: (milestone: Milestone) => void;
}

export function MilestoneNode({
  layout,
  archetype,
  isArena = false,
  isNight = false,
  isHovered,
  showLabel = true,
  isMobile = false,
  filterId,
  onHoverChange,
  onSelect,
}: MilestoneNodeProps) {
  const [isFocused, setIsFocused] = useState(false);
  const { milestone, nodePos, pillPos, pillWidth, pillHeight, titleLines, dateLabel, leaderLine } =
    layout;
  const isCompleted = milestone.status === 'Completed';
  const isInProgress = milestone.status === 'In Progress';
  const isMajor = milestone.isMajor;
  const nodeRadius = isMajor ? (isMobile ? 12 : 13.5) : isMobile ? 7 : 7.5;
  const isActive = isHovered || isFocused;
  const isPillVisible = showLabel || isActive;

  const handleKeyDown = (event: React.KeyboardEvent<SVGGElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(milestone);
    }
  };

  const pillBorder = isMajor
    ? isCompleted
      ? '#426B62'
      : isInProgress
        ? '#729F91'
        : isActive
          ? '#426B62'
          : '#B8D4C3'
    : isActive
      ? '#426B62'
      : isCompleted
        ? '#729F91'
        : '#B8D4C3';

  const pillFill = isMajor ? (isCompleted ? '#F4F9F5' : '#FFFFFF') : '#F6FAF5';
  const titleFontSize = isMajor ? 10.2 : 9.4;
  const dateFontSize = isMajor ? 8.6 : 8.2;
  const lineStep = isMajor ? 11 : 10;
  const firstLineY = isMajor
    ? titleLines.length === 1
      ? -3.5
      : -8.5
    : titleLines.length === 1
      ? -2.5
      : -7;
  const dateLineY = isMajor
    ? titleLines.length === 1
      ? 9.5
      : 14
    : titleLines.length === 1
      ? 8.5
      : 12.5;

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`${milestone.title} — ${dateLabel} (${getStatusLabel(milestone.status)})`}
      onClick={() => onSelect(milestone)}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      className="cursor-pointer focus:outline-none"
    >
      <title>{`${milestone.title} · ${dateLabel} · ${getStatusLabel(milestone.status)}`}</title>

      {/* Subtle stem only when pill is pushed >18px from node */}
      {leaderLine && isPillVisible && (
        <line
          x1={nodePos.x}
          y1={nodePos.y}
          x2={pillPos.x}
          y2={pillPos.y}
          stroke={isCompleted ? '#426B62' : '#729F91'}
          strokeWidth="1"
          opacity="0.45"
        />
      )}

      {/* Contact shadow beneath 3D diorama marker */}
      <ellipse
        cx={nodePos.x + 1.2}
        cy={nodePos.y + nodeRadius * 0.78}
        rx={nodeRadius * 0.98}
        ry={nodeRadius * 0.42}
        fill="#233834"
        opacity={isCompleted ? 0.28 : 0.2}
      />

      {/* Major milestone subtle outer ring */}
      {isMajor && (
        <circle
          cx={nodePos.x}
          cy={nodePos.y}
          r={nodeRadius + 4}
          fill="none"
          stroke={isCompleted ? '#426B62' : '#729F91'}
          strokeWidth="1.2"
          strokeDasharray="3 2.5"
          opacity="0.65"
        />
      )}

      {/* Warmer lantern glow at night on active & completed milestones */}
      {(isCompleted || isInProgress) && (
        <circle
          cx={nodePos.x}
          cy={nodePos.y}
          r={nodeRadius + (isMajor ? 10 : 7.5)}
          fill="#FFE28A"
          className="living-map-tint"
          style={{ opacity: isNight ? 0.34 : 0 }}
        />
      )}

      {/* Completed dark forest-green subtle glow */}
      {isCompleted && (
        <circle
          cx={nodePos.x}
          cy={nodePos.y}
          r={nodeRadius + (isMajor ? 4.8 : 3.2)}
          fill="#426B62"
          opacity="0.18"
        />
      )}

      {/* In Progress soft teal pulsing halo */}
      {isInProgress && (
        <circle
          cx={nodePos.x}
          cy={nodePos.y}
          r={nodeRadius + (isMajor ? 7.5 : 5.5)}
          fill="#729F91"
          className="marker-halo-pulse"
        />
      )}

      {/* Hover/Focus ring */}
      {isActive && (
        <circle
          cx={nodePos.x}
          cy={nodePos.y}
          r={nodeRadius + (isMajor ? 5 : 3.8)}
          fill="none"
          stroke="#426B62"
          strokeWidth="1.5"
          opacity="0.78"
        />
      )}

      {/* 3D extruded pedestal base rim */}
      <circle
        cx={nodePos.x}
        cy={nodePos.y + (isMajor ? 2.5 : 1.9)}
        r={nodeRadius}
        fill={isCompleted ? '#223B35' : isInProgress ? '#4D786D' : '#8FA89C'}
      />

      {/* Elevated node cap */}
      <circle
        cx={nodePos.x}
        cy={nodePos.y}
        r={nodeRadius}
        fill={isCompleted ? '#426B62' : isInProgress ? '#E7F3EF' : '#F4F8F5'}
        stroke={isCompleted ? '#2D4D46' : isInProgress ? '#5D8E80' : '#9EB8AC'}
        strokeWidth={isMajor ? (isInProgress ? 2 : 1.7) : isInProgress ? 1.6 : 1.35}
        filter={isMajor ? `url(#${filterId})` : undefined}
      />

      {/* Top-left specular highlight on node cap */}
      <ellipse
        cx={nodePos.x - nodeRadius * 0.28}
        cy={nodePos.y - nodeRadius * 0.3}
        rx={nodeRadius * 0.44}
        ry={nodeRadius * 0.22}
        transform={`rotate(-32 ${nodePos.x - nodeRadius * 0.28} ${nodePos.y - nodeRadius * 0.3})`}
        fill="#FFFFFF"
        opacity={isCompleted ? 0.26 : 0.72}
        pointerEvents="none"
      />

      {/* Status glyph inside node */}
      {isCompleted ? (
        isMajor ? (
          <path
            d={`M ${nodePos.x - 4.2} ${nodePos.y + 0.2} L ${nodePos.x - 1.1} ${nodePos.y + 3.4} L ${nodePos.x + 4.6} ${nodePos.y - 3.2}`}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d={`M ${nodePos.x - 3} ${nodePos.y + 0.2} L ${nodePos.x - 0.8} ${nodePos.y + 2.4} L ${nodePos.x + 3.2} ${nodePos.y - 2.2}`}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )
      ) : isInProgress ? (
        <circle cx={nodePos.x} cy={nodePos.y} r={isMajor ? 3.5 : 2.5} fill="#729F91" />
      ) : (
        isMajor && <circle cx={nodePos.x} cy={nodePos.y} r="2.6" fill="#B8D4C3" />
      )}

      {/* Matching 2D Structure Archetype Badge */}
      {archetype && (
        <StructureIcon
          archetype={archetype}
          x={nodePos.x + nodeRadius + (isMobile ? 7.5 : 8.5)}
          y={nodePos.y - nodeRadius * 0.65}
          size={isMajor ? (isMobile ? 15 : 17) : isMobile ? 13 : 14.5}
          isCompleted={isCompleted}
          isActive={isActive || isInProgress}
          isArena={isArena}
        />
      )}

      {/* Milestone title + date pill */}
      {isPillVisible && (
        <g transform={`translate(${pillPos.x}, ${pillPos.y})`}>
          <rect
            x={-pillWidth / 2}
            y={-pillHeight / 2}
            width={pillWidth}
            height={pillHeight}
            rx={isMajor ? 9 : 8}
            fill={pillFill}
            fillOpacity={isMajor ? 0.98 : 0.94}
            stroke={pillBorder}
            strokeWidth={isMajor ? (isActive || isCompleted || isInProgress ? 1.4 : 1.1) : isActive ? 1.3 : 1}
            filter={isMajor ? `url(#${filterId})` : undefined}
          />
          <text
            x="0"
            textAnchor="middle"
            fontSize={titleFontSize}
            fontWeight={isMajor ? '600' : '550'}
            fill="#233834"
          >
            {titleLines.map((line, idx) => (
              <tspan key={idx} x="0" y={firstLineY + idx * lineStep}>
                {line}
              </tspan>
            ))}
          </text>
          <text
            x="0"
            y={dateLineY}
            textAnchor="middle"
            fontSize={dateFontSize}
            fontWeight="600"
            fill={isCompleted ? '#426B62' : isInProgress ? '#3E6E64' : '#516B64'}
          >
            {dateLabel}
          </text>
        </g>
      )}
    </g>
  );
}
