import type { StructureArchetype } from '../../data/structureRegistry';

export interface StructureIconProps {
  archetype: StructureArchetype;
  x?: number;
  y?: number;
  size?: number;
  isCompleted?: boolean;
  isActive?: boolean;
  isArena?: boolean;
}

export function StructureIcon({
  archetype,
  x = 0,
  y = 0,
  size = 18,
  isCompleted = false,
  isActive = false,
  isArena = false,
}: StructureIconProps) {
  const scale = size / 24;
  const primary = isCompleted ? '#426B62' : isActive ? '#35584F' : '#588276';
  const secondary = isCompleted ? '#729F91' : '#8EB5A7';
  const surface = isArena ? '#263F39' : '#F6FAF5';
  const badgeBg = isArena ? '#233834' : '#EAF2E8';
  const badgeStroke = isCompleted ? '#426B62' : isActive ? '#426B62' : '#B8D4C3';
  const warmAccent = isCompleted ? '#E8B86D' : '#D99B4E';

  const renderGlyph = () => {
    switch (archetype) {
      case 'code-pavilion':
        return (
          <g>
            {/* Sloped pagoda/pavilion roof + terminal chevron */}
            <path
              d="M -7 -1 L 0 -6.5 L 7 -1 Z"
              fill={primary}
              stroke={primary}
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <rect x="-5" y="-1" width="10" height="7" rx="1" fill={surface} stroke={primary} strokeWidth="1.1" />
            <path
              d="M -2.6 1.6 L -0.9 2.9 L -2.6 4.2 M 0.4 4.2 L 2.7 4.2"
              fill="none"
              stroke={primary}
              strokeWidth="1.15"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );

      case 'library-arch':
        return (
          <g>
            {/* Classical arch + pediment */}
            <path d="M -6.5 -3.5 L 0 -7 L 6.5 -3.5 Z" fill={secondary} stroke={primary} strokeWidth="1" strokeLinejoin="round" />
            <rect x="-5.5" y="-3.5" width="2.2" height="9" rx="0.5" fill={primary} />
            <rect x="3.3" y="-3.5" width="2.2" height="9" rx="0.5" fill={primary} />
            <path d="M -3.3 0.5 A 3.3 3.3 0 0 1 3.3 0.5" fill="none" stroke={primary} strokeWidth="1.2" />
            <line x1="-6.8" y1="6" x2="6.8" y2="6" stroke={primary} strokeWidth="1.3" strokeLinecap="round" />
          </g>
        );

      case 'lecture-hall':
        return (
          <g>
            {/* Stepped hall with sunlit clerestory */}
            <rect x="-6.5" y="-2" width="13" height="7.5" rx="1.2" fill={surface} stroke={primary} strokeWidth="1.15" />
            <path d="M -7.5 -2 L 0 -6.5 L 7.5 -2 Z" fill={primary} />
            <rect x="-3.5" y="0.6" width="2.2" height="3.2" rx="0.4" fill={secondary} />
            <rect x="1.3" y="0.6" width="2.2" height="3.2" rx="0.4" fill={secondary} />
          </g>
        );

      case 'ptit-gate':
        return (
          <g>
            {/* Ceremonial twin-pillar torii-inspired campus gate */}
            <path d="M -7.5 -4.8 Q 0 -6.5 7.5 -4.8" fill="none" stroke={primary} strokeWidth="2.1" strokeLinecap="round" />
            <line x1="-5.8" y1="-2.2" x2="5.8" y2="-2.2" stroke={secondary} strokeWidth="1.4" strokeLinecap="round" />
            <line x1="-4.2" y1="-4.5" x2="-4.2" y2="6" stroke={primary} strokeWidth="1.9" strokeLinecap="round" />
            <line x1="4.2" y1="-4.5" x2="4.2" y2="6" stroke={primary} strokeWidth="1.9" strokeLinecap="round" />
          </g>
        );

      case 'arena-brazier':
        return (
          <g>
            {/* Stone brazier bowl + calm flame */}
            <path
              d="M 0 -6.8 C 2.3 -4.2 3 -1.8 1.5 0.2 C 0.8 1 -0.8 1 -1.5 0.2 C -3 -1.8 -2.3 -4.2 0 -6.8 Z"
              fill={warmAccent}
            />
            <path d="M -5.2 0.6 L 5.2 0.6 L 3.4 4.2 L -3.4 4.2 Z" fill={primary} />
            <line x1="-4.2" y1="6" x2="4.2" y2="6" stroke={secondary} strokeWidth="1.5" strokeLinecap="round" />
          </g>
        );

      case 'ancient-tree':
        return (
          <g>
            {/* Layered primordial pine / forest canopy */}
            <line x1="0" y1="2.5" x2="0" y2="6.4" stroke={primary} strokeWidth="2" strokeLinecap="round" />
            <path d="M -6 3 L 0 -2.4 L 6 3 Z" fill={primary} strokeLinejoin="round" />
            <path d="M -4.6 -0.2 L 0 -5.6 L 4.6 -0.2 Z" fill={secondary} strokeLinejoin="round" />
            <path d="M -3 -3 L 0 -7.2 L 3 -3 Z" fill={primary} strokeLinejoin="round" />
          </g>
        );

      case 'cloud-spire':
        return (
          <g>
            {/* Floating observatory spire + soft cloud wisp */}
            <path d="M -1.8 3.5 L 0 -7 L 1.8 3.5 Z" fill={primary} />
            <circle cx="0" cy="-7" r="1.3" fill={warmAccent} />
            <path
              d="M -6.2 4.8 C -6.2 3.1 -4.6 2.2 -3.2 2.8 C -2.4 1.6 -0.2 1.6 0.8 2.7 C 2.1 2 4.2 2.4 4.7 3.8 C 5.8 4 6.2 5.4 5.2 6 L -5 6 C -6 6 -6.2 5.4 -6.2 4.8 Z"
              fill={surface}
              stroke={secondary}
              strokeWidth="1.1"
            />
          </g>
        );

      case 'ai-obelisk':
        return (
          <g>
            {/* Sleek crystalline obelisk + orbital ring */}
            <path d="M -2.6 5.5 L -1.5 -5.2 L 0 -7.4 L 1.5 -5.2 L 2.6 5.5 Z" fill={primary} />
            <ellipse
              cx="0"
              cy="0"
              rx="6.8"
              ry="2.2"
              transform="rotate(-18)"
              fill="none"
              stroke={secondary}
              strokeWidth="1.2"
            />
            <circle cx="0" cy="-2.2" r="1.2" fill={surface} />
          </g>
        );

      case 'graduation-sanctuary':
        return (
          <g>
            {/* Summit sanctuary plinth + ascending star */}
            <path d="M -6.2 5.8 L -4.4 2.2 L 4.4 2.2 L 6.2 5.8 Z" fill={primary} />
            <path d="M -2.2 2.2 L -1.2 -3.4 L 1.2 -3.4 L 2.2 2.2 Z" fill={secondary} />
            <path
              d="M 0 -7.6 L 1.1 -4.9 L 3.8 -3.8 L 1.1 -2.7 L 0 0 L -1.1 -2.7 L -3.8 -3.8 L -1.1 -4.9 Z"
              fill={warmAccent}
            />
          </g>
        );
    }
  };

  return (
    <g
      transform={`translate(${x}, ${y}) scale(${scale})`}
      pointerEvents="none"
      aria-hidden="true"
    >
      <circle
        cx="0"
        cy="0"
        r="11.2"
        fill={badgeBg}
        stroke={badgeStroke}
        strokeWidth="1.25"
      />
      {renderGlyph()}
    </g>
  );
}
