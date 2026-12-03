import type { IslandId } from '../types/journey';
import type { Point2D } from '../data/worldGeometry';

export function PineTreeSvg({
  x,
  y,
  scale = 1,
  dark = false,
}: {
  x: number;
  y: number;
  scale?: number;
  dark?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Directional bottom-right cast shadow */}
      <ellipse
        cx="6"
        cy="17"
        rx="11"
        ry="3.6"
        transform="rotate(14 6 17)"
        fill="#1E332E"
        opacity={dark ? 0.28 : 0.16}
      />
      <rect x="-2" y="8" width="4" height="10" rx="1.4" fill={dark ? '#233834' : '#516B64'} />
      {/* Shaded right half + lit left half for 3D depth */}
      <polygon points="0,-19 -13,2 0,2" fill={dark ? '#294B43' : '#4E7C71'} />
      <polygon points="0,-19 0,2 13,2" fill={dark ? '#1F3A33' : '#385D54'} />
      <polygon points="0,-10 -15,10 0,10" fill={dark ? '#386358' : '#659588'} />
      <polygon points="0,-10 0,10 15,10" fill={dark ? '#2A4B42' : '#456F65'} />
    </g>
  );
}

export function LeafyTreeSvg({
  x,
  y,
  scale = 1,
  dark = false,
}: {
  x: number;
  y: number;
  scale?: number;
  dark?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Directional bottom-right cast shadow */}
      <ellipse
        cx="7"
        cy="17.5"
        rx="12.5"
        ry="4"
        transform="rotate(14 7 17.5)"
        fill="#1E332E"
        opacity={dark ? 0.28 : 0.16}
      />
      <rect x="-2.2" y="4" width="4.4" height="14" rx="1.8" fill={dark ? '#233834' : '#516B64'} />
      {/* Shaded lower-right canopy */}
      <ellipse cx="1.5" cy="-3" rx="14" ry="16.5" fill={dark ? '#2B4E45' : '#4C7A6E'} />
      {/* Mid canopy */}
      <ellipse cx="-1" cy="-5" rx="13" ry="15" fill={dark ? '#376156' : '#629184'} />
      {/* Sunlit top-left canopy highlight */}
      <ellipse cx="-5" cy="-9" rx="8.5" ry="10.5" fill={dark ? '#47786B' : '#7BA89A'} />
    </g>
  );
}

export function PtitArchwaySvg({
  x,
  y,
  scale = 1,
  isNight = false,
}: {
  x: number;
  y: number;
  scale?: number;
  isNight?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Directional cast shadow */}
      <ellipse cx="5" cy="16" rx="30" ry="6.8" fill="#233834" opacity="0.18" />
      {/* Left wing (isometric depth) */}
      <rect x="-21" y="-4" width="11" height="16" rx="1.2" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="-23,-4 -15,-11.5 -8,-4" fill="#7CA89B" stroke="#426B62" strokeWidth="1.1" strokeLinejoin="round" />
      {/* Right wing + shaded right side */}
      <rect x="9" y="-4" width="9" height="16" rx="1.2" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="18,-4 23,-7 23,9 18,12" fill="#C7DCD0" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      <polygon points="7,-4 14.5,-11.5 21,-4" fill="#6D988B" stroke="#426B62" strokeWidth="1.1" strokeLinejoin="round" />
      <polygon points="14.5,-11.5 21,-4 24.5,-6.5 18,-13.5" fill="#4E786D" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      {/* Center gatehouse with isometric side wall */}
      <rect x="-10" y="-13" width="18" height="25" rx="1.4" fill="#F1F7F1" stroke="#426B62" strokeWidth="1.3" />
      <polygon points="8,-13 13,-16 13,9 8,12" fill="#BFD5C8" stroke="#426B62" strokeWidth="1.1" strokeLinejoin="round" />
      {/* 3D Pitched Roof */}
      <polygon points="-13,-13 -1,-23.5 10,-13" fill="#4A776D" stroke="#35584F" strokeWidth="1.1" strokeLinejoin="round" />
      <polygon points="-1,-23.5 4.5,-25.5 15,-15.5 10,-13" fill="#35584F" stroke="#2D4A42" strokeWidth="1" strokeLinejoin="round" />
      {/* Archway tunnel */}
      <path d="M -5 12 V 3 a 4.2 4.2 0 0 1 8.4 0 V 12 Z" fill="#2E4F47" />
      <rect x="-7.8" y="-9" width="3" height="3.2" rx="0.5" fill={isNight ? '#FFE598' : '#FFFFFF'} stroke="#426B62" strokeWidth="0.6" />
      <rect x="2.8" y="-9" width="3" height="3.2" rx="0.5" fill={isNight ? '#FFE598' : '#FFFFFF'} stroke="#426B62" strokeWidth="0.6" />
      {/* Warmer night lantern/window glow */}
      <g className="living-map-tint" style={{ opacity: isNight ? 1 : 0 }} pointerEvents="none">
        <circle cx="-6.3" cy="-7.4" r="5" fill="#FFE28A" opacity="0.34" />
        <circle cx="4.3" cy="-7.4" r="5" fill="#FFE28A" opacity="0.34" />
        <circle cx="-0.8" cy="6" r="7" fill="#FFD87D" opacity="0.28" />
      </g>
    </g>
  );
}

export function UniversityLibrarySvg({
  x,
  y,
  scale = 1,
  isNight = false,
}: {
  x: number;
  y: number;
  scale?: number;
  isNight?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Cast shadow */}
      <ellipse cx="6" cy="16.5" rx="32" ry="6.2" fill="#233834" opacity="0.18" />
      {/* Main sunlit front facade */}
      <rect x="-24" y="-4" width="44" height="18" rx="1.5" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.2" />
      {/* Shaded right side wall */}
      <polygon points="20,-4 27,-8 27,10 20,14" fill="#C4DBD0" stroke="#426B62" strokeWidth="1.1" strokeLinejoin="round" />
      {/* 3D pitched roof */}
      <polygon points="-27,-4 -2,-16 22,-4" fill="#73A092" stroke="#35584F" strokeWidth="1.15" strokeLinejoin="round" />
      <polygon points="-2,-16 5,-19 29,-7.5 22,-4" fill="#4F7B6F" stroke="#35584F" strokeWidth="1.1" strokeLinejoin="round" />
      {/* Central bell/clock tower */}
      <rect x="-9" y="-12" width="16" height="26" rx="1.2" fill="#EAF2E8" stroke="#426B62" strokeWidth="1.2" />
      <polygon points="7,-12 12,-15 12,11 7,14" fill="#BDD5C8" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      <polygon points="-11,-12 -1,-21 9,-12" fill="#426B62" stroke="#2D4A42" strokeWidth="1" strokeLinejoin="round" />
      <polygon points="-1,-21 4,-23 14,-14.5 9,-12" fill="#31524A" stroke="#2D4A42" strokeWidth="0.9" strokeLinejoin="round" />
      {[-18, -13.5, 11.5, 16].map((wx) => (
        <rect
          key={wx}
          x={wx - 1.5}
          y="1"
          width="3"
          height="6.5"
          rx="1.3"
          fill={isNight ? '#FFE394' : '#B8D4C3'}
          stroke="#426B62"
          strokeWidth="0.7"
        />
      ))}
      <path d="M -4 14 V 6 a 3.2 3.2 0 0 1 6.4 0 V 14 Z" fill="#2E4F47" />
      {/* Warmer night window glows */}
      <g className="living-map-tint" style={{ opacity: isNight ? 1 : 0 }} pointerEvents="none">
        {[-18, -13.5, 11.5, 16].map((wx) => (
          <circle key={wx} cx={wx} cy="4.2" r="5.5" fill="#FFE28A" opacity="0.32" />
        ))}
        <circle cx="-1" cy="9" r="6.5" fill="#FFD87D" opacity="0.24" />
      </g>
    </g>
  );
}

export function StudyCabinSvg({
  x,
  y,
  scale = 1,
  isNight = false,
}: {
  x: number;
  y: number;
  scale?: number;
  isNight?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="4" cy="13.5" rx="19" ry="4.5" fill="#233834" opacity="0.18" />
      {/* Chimney */}
      <rect x="6" y="-12" width="3.5" height="8" rx="0.8" fill="#5C8A7E" stroke="#35584F" strokeWidth="0.9" />
      <path d="M 8 -14 Q 10 -18 8.5 -21" fill="none" stroke="#F6FAF5" strokeWidth="1.2" strokeLinecap="round" opacity="0.75" />
      {/* Front & shaded right side */}
      <rect x="-12" y="-3" width="21" height="15" rx="1.3" fill="#F4EFE4" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="9,-3 15,-6.5 15,8.5 9,12" fill="#D4CBB8" stroke="#426B62" strokeWidth="1.05" strokeLinejoin="round" />
      {/* 3D Roof */}
      <polygon points="-15,-2.5 -1.5,-13.5 11,-2.5" fill="#639285" stroke="#35584F" strokeWidth="1.15" strokeLinejoin="round" />
      <polygon points="-1.5,-13.5 4.5,-16 17,-5.5 11,-2.5" fill="#466E63" stroke="#35584F" strokeWidth="1.05" strokeLinejoin="round" />
      <rect x="-3.5" y="4" width="4.8" height="8" rx="0.8" fill="#35584F" />
      <rect x="-9.5" y="1" width="3.8" height="4" rx="0.6" fill={isNight ? '#FFE48C' : '#F4E3B2'} stroke="#426B62" strokeWidth="0.8" />
      <rect x="3" y="1" width="3.8" height="4" rx="0.6" fill={isNight ? '#FFE48C' : '#F4E3B2'} stroke="#426B62" strokeWidth="0.8" />
      <g className="living-map-tint" style={{ opacity: isNight ? 1 : 0 }} pointerEvents="none">
        <circle cx="-7.6" cy="3" r="6" fill="#FFE28A" opacity="0.38" />
        <circle cx="4.9" cy="3" r="6" fill="#FFE28A" opacity="0.38" />
      </g>
    </g>
  );
}

export function CodingPavilionSvg({
  x,
  y,
  scale = 1,
  isNight = false,
}: {
  x: number;
  y: number;
  scale?: number;
  isNight?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="5" cy="15.5" rx="28" ry="5.5" fill="#233834" opacity="0.18" />
      <rect x="-20" y="-4" width="36" height="17" rx="1.8" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="16,-4 23,-8 23,9 16,13" fill="#C4DBD0" stroke="#426B62" strokeWidth="1.1" strokeLinejoin="round" />
      <polygon points="-24,-4 -2,-18 18,-4" fill="#629184" stroke="#35584F" strokeWidth="1.15" strokeLinejoin="round" />
      <polygon points="-2,-18 5,-21 25,-7.5 18,-4" fill="#466F64" stroke="#35584F" strokeWidth="1.1" strokeLinejoin="round" />
      <rect x="-13" y="0" width="22" height="10" rx="1.2" fill={isNight ? '#FFE9A8' : '#EAF2E8'} stroke="#729F91" strokeWidth="0.9" />
      <path
        d="M -7 3 L -10 5 L -7 7 M 3 3 L 6 5 L 3 7 M -3 8 L -1 2"
        fill="none"
        stroke="#426B62"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g className="living-map-tint" style={{ opacity: isNight ? 1 : 0 }} pointerEvents="none">
        <ellipse cx="-2" cy="5" rx="14" ry="8" fill="#FFE28A" opacity="0.32" />
      </g>
    </g>
  );
}

export function EngineeringHallSvg({
  x,
  y,
  scale = 1,
  isNight = false,
}: {
  x: number;
  y: number;
  scale?: number;
  isNight?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="6" cy="16.5" rx="30" ry="6" fill="#233834" opacity="0.18" />
      <rect x="-22" y="-5" width="40" height="19" rx="1.6" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="18,-5 25,-9 25,10 18,14" fill="#C4DBD0" stroke="#426B62" strokeWidth="1.1" strokeLinejoin="round" />
      <polygon points="-25,-5 -2,-17 20,-5" fill="#4E7B70" stroke="#35584F" strokeWidth="1.15" strokeLinejoin="round" />
      <polygon points="-2,-17 5,-20 27,-8.5 20,-5" fill="#375B52" stroke="#2D4A42" strokeWidth="1.05" strokeLinejoin="round" />
      <rect x="-16.5" y="-1" width="5.5" height="15" rx="1" fill={isNight ? '#FFE498' : '#E3EFE8'} stroke="#729F91" strokeWidth="0.9" />
      <rect x="7" y="-1" width="5.5" height="15" rx="1" fill={isNight ? '#FFE498' : '#E3EFE8'} stroke="#729F91" strokeWidth="0.9" />
      <rect x="-7" y="3" width="10" height="11" rx="1" fill="#35584F" />
      <circle cx="-2" cy="-10" r="2.6" fill={isNight ? '#FFE598' : '#F4E3B2'} stroke="#35584F" strokeWidth="0.8" />
      <g className="living-map-tint" style={{ opacity: isNight ? 1 : 0 }} pointerEvents="none">
        <circle cx="-13.8" cy="6.5" r="7" fill="#FFE28A" opacity="0.32" />
        <circle cx="9.8" cy="6.5" r="7" fill="#FFE28A" opacity="0.32" />
        <circle cx="-2" cy="-10" r="6" fill="#FFE598" opacity="0.38" />
      </g>
    </g>
  );
}

export function GpuComputePadSvg({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* AO contact shadow */}
      <ellipse cx="3" cy="15" rx="28" ry="6" fill="#233834" opacity="0.22" />
      {/* Extruded stone/slate plinth */}
      <path d="M -22 8 L -18 14 L 18 14 L 24 8 Z" fill="#5D6F68" stroke="#35584F" strokeWidth="1" strokeLinejoin="round" />
      <polygon points="-22,8 -16,2 20,2 24,8" fill="#D5E5DC" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      {/* Isometric GPU rack housing */}
      <rect x="-18" y="-5" width="32" height="12" rx="1.6" fill="#F6FAF5" stroke="#35584F" strokeWidth="1.15" />
      <polygon points="14,-5 20,-8.5 20,3.5 14,7" fill="#BDD4C8" stroke="#35584F" strokeWidth="1.05" strokeLinejoin="round" />
      <polygon points="-18,-5 -12,-8.5 20,-8.5 14,-5" fill="#E4F0EA" stroke="#35584F" strokeWidth="1" strokeLinejoin="round" />
      {[-12, -5, 2, 9].map((rx) => (
        <rect key={rx} x={rx - 2} y="-2" width="4" height="6.5" rx="0.7" fill="#729F91" />
      ))}
      {/* Subtle sage/teal conduit bar */}
      <line x1="-13" y1="-7" x2="12" y2="-7" stroke="#5F9689" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}

export function StoneArenaSvg({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Sunken ancient stone sanctuary clearing (NOT a modern stadium) */}
      <ellipse cx="2" cy="10" rx="36" ry="16" fill="#1F3831" opacity="0.45" />
      {/* Outer mossy stone rim */}
      <ellipse cx="0" cy="4" rx="32" ry="14" fill="#6F867B" stroke="#2D4A42" strokeWidth="1.2" />
      {/* Sunlit upper-left stone step */}
      <ellipse cx="-1" cy="2" rx="26" ry="11" fill="#9BB3A7" stroke="#35584F" strokeWidth="1.1" />
      {/* Sunken inner sanctuary floor */}
      <ellipse cx="0" cy="2.8" rx="19" ry="8" fill="#5D786D" stroke="#2D4A42" strokeWidth="1" />
      <ellipse cx="0" cy="3" rx="12" ry="4.8" fill="#486359" stroke="#8FB8A6" strokeWidth="0.8" opacity="0.85" />
      {/* Ancient standing stone monoliths with 3D right shaded faces */}
      <g>
        <rect x="-22" y="-14" width="4.5" height="12" rx="0.7" fill="#DCE7E0" stroke="#35584F" strokeWidth="0.9" />
        <polygon points="-17.5,-14 -15.5,-15.5 -15.5,-3.5 -17.5,-2" fill="#8EA79B" stroke="#35584F" strokeWidth="0.7" />
        <rect x="-13" y="-18" width="4.8" height="14" rx="0.7" fill="#E3EDE7" stroke="#35584F" strokeWidth="0.9" />
        <polygon points="-8.2,-18 -6,-19.5 -6,-5.5 -8.2,-4" fill="#8EA79B" stroke="#35584F" strokeWidth="0.7" />
        <rect x="-3" y="-19.5" width="4.8" height="13.5" rx="0.7" fill="#DCE7E0" stroke="#35584F" strokeWidth="0.9" />
        <rect x="6" y="-17.5" width="4.5" height="11.5" rx="0.7" fill="#CFDCD4" stroke="#35584F" strokeWidth="0.9" />
        <rect x="14" y="-14.5" width="4.5" height="11" rx="0.7" fill="#C4D3CA" stroke="#35584F" strokeWidth="0.9" />
        <rect x="20.5" y="-10.5" width="4.2" height="9.5" rx="0.7" fill="#B6C8BE" stroke="#35584F" strokeWidth="0.9" />
      </g>
      {/* Stone lintel */}
      <polygon points="-14.5,-18.5 2,-18.5 3.5,-20.2 -12.5,-20.2" fill="#DCE7E0" stroke="#35584F" strokeWidth="0.85" strokeLinejoin="round" />
      {/* Moss vines & perimeter bushes */}
      <path d="M -20 -9 Q -16 -3 -18 2 M -2 -14 Q 1 -8 -1 -5 M 15 -11 Q 18 -6 16 0" fill="none" stroke="#3B6558" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="-21" cy="2" r="4.5" fill="#3B6558" stroke="#213D35" strokeWidth="0.8" />
      <circle cx="21" cy="2" r="4.8" fill="#2E5247" stroke="#213D35" strokeWidth="0.8" />
    </g>
  );
}

export function PrepCampSvg({
  x,
  y,
  scale = 1,
  isNight = false,
}: {
  x: number;
  y: number;
  scale?: number;
  isNight?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="2" cy="5.5" rx="28" ry="12.5" fill="#213D35" opacity="0.45" />
      <ellipse cx="0" cy="4" rx="26" ry="11.5" fill="#4E7A6D" stroke="#8EB8A6" strokeWidth="0.95" opacity="0.9" />
      <circle cx="-11" cy="-2" r={isNight ? 14 : 10} fill="#F5E1A4" opacity={isNight ? 0.45 : 0.28} className="living-map-tint" />
      {/* 3D Isometric Tent: sunlit left slope + shaded right slope */}
      <polygon points="-2,4 10,-15 15,4" fill="#F3EDE0" stroke="#35584F" strokeWidth="1.15" strokeLinejoin="round" />
      <polygon points="10,-15 24,4 15,4" fill="#B9C7BC" stroke="#35584F" strokeWidth="1.1" strokeLinejoin="round" />
      <polygon points="6,-4 10,4 2,4" fill={isNight ? '#FFD87D' : '#2D4A42'} />
      {/* Lantern post */}
      <line x1="-14" y1="5" x2="-14" y2="-9" stroke="#2D4A42" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="-14" y1="-9" x2="-9" y2="-9" stroke="#2D4A42" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="-9" cy="-6" r="2.6" fill={isNight ? '#FFE99E' : '#F4D58D'} stroke="#426B62" strokeWidth="0.8" />
      <circle cx="-2" cy="7" r="2" fill={isNight ? '#FFE48C' : '#E8C27A'} />
      <g className="living-map-tint" style={{ opacity: isNight ? 1 : 0 }} pointerEvents="none">
        <circle cx="-9" cy="-6" r="8" fill="#FFE28A" opacity="0.46" />
        <circle cx="-2" cy="7" r="7" fill="#FFCE73" opacity="0.4" />
      </g>
    </g>
  );
}

export function PrimordialTreeSvg({
  x,
  y,
  scale = 1,
  flip = false,
}: {
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${flip ? -scale : scale}, ${scale})`}>
      {/* Directional cast shadow */}
      <ellipse cx="5" cy="24.5" rx="16" ry="4" fill="#162924" opacity="0.44" />
      {/* Buttress roots & textured trunk */}
      <path d="M -5 3 C -5 12, -7 20, -13 25 L -4 25 L 0 21 L 4 25 L 12 25 C 6 20, 5 12, 5 3 Z" fill="#1F3630" />
      <path d="M -2 5 L -2 21 L 2 21 L 2 5 Z" fill="#2B4941" opacity="0.65" />
      {/* Deep layered canopy (#213D35, #2E5247, #3B6558) */}
      <path
        d="M -27 4 C -34 -2, -33 -14, -21 -17 C -21 -29, -6 -34, 4 -28 C 14 -33, 27 -24, 25 -13 C 34 -9, 33 2, 23 6 C 14 11, -15 11, -27 4 Z"
        fill="#213D35"
      />
      <ellipse cx="10" cy="-5" rx="12.5" ry="9.5" fill="#2E5247" />
      <ellipse cx="-10" cy="-7" rx="13.5" ry="10.5" fill="#3B6558" />
      <ellipse cx="-2" cy="-16" rx="14" ry="11" fill="#3B6558" />
      <ellipse cx="-6" cy="-19" rx="8.5" ry="6.5" fill="#4B7B6C" opacity="0.8" />
      {/* Hanging primordial vines */}
      <path d="M -16 5 Q -18 13 -15 19 M 14 4 Q 16 12 13 18" fill="none" stroke="#4F7F71" strokeWidth="1.1" strokeLinecap="round" opacity="0.72" />
    </g>
  );
}

export function CloudObservatoryClusterSvg({
  x,
  y,
  scale = 1,
  withAirship = true,
}: {
  x: number;
  y: number;
  scale?: number;
  withAirship?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Extruded floating isometric rock/soil underside (#8B7B6B / #6F6256 / #4E5A54) */}
      <path d="M -46 6 L -28 29 L 0 38 L 28 28 L 46 6 Z" fill="#4E5A54" stroke="#394640" strokeWidth="1" strokeLinejoin="round" />
      <path d="M -46 6 L -28 29 L 0 38 L -6 11 Z" fill="#6F6256" opacity="0.92" />
      <path d="M -36 6 L -20 18 L 4 21 L 24 16 L 38 6 Z" fill="#8B7B6B" opacity="0.92" />

      {/* Subtle cascading waterfall into clouds */}
      <path
        d="M 14 9 Q 17 20 15 34"
        fill="none"
        stroke="#9ED0CA"
        strokeWidth="4.2"
        strokeLinecap="round"
        opacity="0.78"
      />
      <path
        d="M 14 9 Q 17 20 15 34"
        fill="none"
        stroke="#F6FAF5"
        strokeWidth="1.6"
        strokeDasharray="3 3"
        strokeLinecap="round"
        opacity="0.9"
        className="diorama-water-shimmer"
      />
      <ellipse cx="15" cy="36" rx="9" ry="3.5" fill="#F6FAF5" opacity="0.86" className="diorama-water-ripple" />

      {/* Volumetric cloud cushion & grassy top */}
      <ellipse cx="-26" cy="3" rx="22" ry="10.5" fill="#EEF6F5" />
      <ellipse cx="26" cy="3" rx="22" ry="10.5" fill="#E3F0EE" />
      <ellipse cx="0" cy="0" rx="37" ry="14" fill="#FFFFFF" stroke="#B8D4C3" strokeWidth="1" />
      <ellipse cx="-2" cy="-2" rx="28" ry="9" fill="#DCECE0" opacity="0.65" />

      {/* Isometric 3D Cloud Server Towers */}
      <rect x="-29" y="-26" width="9" height="22" rx="1.4" fill="#EAF3F1" stroke="#426B62" strokeWidth="1.1" />
      <polygon points="-20,-26 -16,-29 -16,-7 -20,-4" fill="#BDD5CE" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      <line x1="-26.5" y1="-20" x2="-22.5" y2="-20" stroke="#426B62" strokeWidth="1.3" strokeLinecap="round" />
      <line x1="-26.5" y1="-15" x2="-22.5" y2="-15" stroke="#729F91" strokeWidth="1.3" strokeLinecap="round" />

      <rect x="-15" y="-33" width="10" height="29" rx="1.6" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="-5,-33 0,-36 0,-7 -5,-4" fill="#C4DBD4" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="-10" cy="-26" r="1.8" fill="#729F91" />
      <line x1="-12.5" y1="-19" x2="-7.5" y2="-19" stroke="#426B62" strokeWidth="1.3" strokeLinecap="round" />

      {/* Isometric Observatory Dome */}
      <rect x="4" y="-17" width="17" height="13" rx="1.5" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.1" />
      <polygon points="21,-17 25,-19.5 25,-6.5 21,-4" fill="#C4DBD4" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      <path d="M 5 -17 a 8 8 0 0 1 16 0 Z" fill="#82AEA5" stroke="#426B62" strokeWidth="1.1" />
      <path d="M 7 -19 a 5 5 0 0 1 6 -4" fill="none" stroke="#EAF4F2" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="17" y1="-23" x2="23" y2="-29" stroke="#426B62" strokeWidth="1.5" strokeLinecap="round" />

      {/* Moored airship */}
      {withAirship && (
        <g transform="translate(34, -24)">
          <line x1="-10" y1="16" x2="-10" y2="2" stroke="#426B62" strokeWidth="1.3" />
          <ellipse cx="10" cy="-6" rx="15" ry="6.2" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.1" />
          <path d="M -1 -6 H 21" stroke="#729F91" strokeWidth="1.2" />
          <polygon points="22,-6 28,-10 26,-6 28,-2" fill="#5C8A7E" />
          <rect x="6" y="0" width="8" height="3.5" rx="0.8" fill="#426B62" />
        </g>
      )}
    </g>
  );
}

export function DevOpsRidgeSvg({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Extruded floating rock/soil strata */}
      <path d="M -38 8 L -20 24 L 0 30 L 22 23 L 38 8 Z" fill="#4E5A54" stroke="#394640" strokeWidth="1" strokeLinejoin="round" />
      <path d="M -38 8 L -20 24 L 0 30 L -4 10 Z" fill="#6F6256" opacity="0.9" />
      <path d="M -30 8 L -14 16 L 6 18 L 24 14 L 32 8 Z" fill="#8B7B6B" opacity="0.88" />

      <ellipse cx="0" cy="4" rx="40" ry="11.5" fill="#F6FAF5" stroke="#B8D4C3" strokeWidth="1" />
      <ellipse cx="-2" cy="3" rx="30" ry="7.5" fill="#DCECE0" opacity="0.6" />

      {/* Pipeline arch */}
      <path d="M -13 -11 C -13 -22, 13 -22, 13 -11" fill="none" stroke="#426B62" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="0" cy="-19" r="2.8" fill="#729F91" stroke="#426B62" strokeWidth="1.1" />

      {/* Twin Isometric DevOps Towers */}
      <rect x="-21" y="-13" width="10" height="16" rx="1.6" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="-11,-13 -7,-15.5 -7,0.5 -11,3" fill="#C4DBD4" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      <line x1="-18.5" y1="-8" x2="-13.5" y2="-8" stroke="#426B62" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="-18.5" y1="-3.5" x2="-13.5" y2="-3.5" stroke="#729F91" strokeWidth="1.4" strokeLinecap="round" />

      <rect x="7" y="-13" width="10" height="16" rx="1.6" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="17,-13 21,-15.5 21,0.5 17,3" fill="#C4DBD4" stroke="#426B62" strokeWidth="1" strokeLinejoin="round" />
      <line x1="9.5" y1="-8" x2="14.5" y2="-8" stroke="#426B62" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="9.5" y1="-3.5" x2="14.5" y2="-3.5" stroke="#729F91" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  );
}

export function AiResearchTowerSvg({
  x,
  y,
  scale = 1,
  isNight = false,
}: {
  x: number;
  y: number;
  scale?: number;
  isNight?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Contact shadow */}
      <ellipse cx="4" cy="14.5" rx="26" ry="5.5" fill="#233834" opacity="0.2" />
      {/* Isometric 3D Base */}
      <rect x="-18" y="-4" width="32" height="15" rx="1.6" fill="#F6FAF5" stroke="#35584F" strokeWidth="1.15" />
      <polygon points="14,-4 20,-7.5 20,7.5 14,11" fill="#C2D9CE" stroke="#35584F" strokeWidth="1.05" strokeLinejoin="round" />
      {/* Upper tier */}
      <rect x="-12" y="-13" width="21" height="10" rx="1.4" fill="#E5F0EE" stroke="#35584F" strokeWidth="1.1" />
      <polygon points="9,-13 14,-16 14,-6 9,-3" fill="#B5CEC4" stroke="#35584F" strokeWidth="1" strokeLinejoin="round" />
      {/* Calm sage/teal data panels */}
      <rect x="-14" y="1" width="8.5" height="4.5" rx="0.8" fill={isNight ? '#FFE598' : '#729F91'} />
      <rect x="-3" y="1" width="8.5" height="4.5" rx="0.8" fill={isNight ? '#FFE598' : '#729F91'} />
      <rect x="7" y="1" width="4.5" height="10" rx="0.8" fill="#426B62" />
      <line x1="11.5" y1="-14" x2="11.5" y2="-26" stroke="#35584F" strokeWidth="1.35" strokeLinecap="round" />
      <circle cx="11.5" cy="-27" r="2.4" fill={isNight ? '#FFE89E' : '#729F91'} />
      <g className="living-map-tint" style={{ opacity: isNight ? 1 : 0 }} pointerEvents="none">
        <circle cx="-9.8" cy="3.2" r="6" fill="#FFE28A" opacity="0.34" />
        <circle cx="1.2" cy="3.2" r="6" fill="#FFE28A" opacity="0.34" />
        <circle cx="11.5" cy="-27" r="6.5" fill="#FFE89E" opacity="0.46" />
      </g>
      {/* Calm luminous data-pipeline conduits (NO neon cyberpunk) */}
      <g
        stroke="#729F91"
        strokeWidth="1.1"
        strokeDasharray="2.5 2.5"
        opacity="0.85"
        className="diorama-conduit-pulse"
      >
        <line x1="-22" y1="-18" x2="-10" y2="-11" />
        <line x1="-22" y1="-18" x2="-15" y2="-28" />
        <line x1="25" y1="-21" x2="11.5" y2="-27" />
      </g>
      <circle cx="-22" cy="-18" r="3" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.1" />
      <circle cx="-15" cy="-28" r="2.4" fill="#729F91" />
      <circle cx="25" cy="-21" r="2.8" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.1" />
    </g>
  );
}

export function GraduationBeaconSvg({
  x,
  y,
  scale = 1,
  completed = false,
}: {
  x: number;
  y: number;
  scale?: number;
  completed?: boolean;
}) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Warm sunrise aura */}
      <circle
        cx="14"
        cy="-14"
        r="15"
        fill={completed ? '#F3E6BC' : '#FAF6E8'}
        opacity="0.86"
        className="diorama-beacon-glow"
      />
      <circle
        cx="14"
        cy="-14"
        r="7.5"
        fill={completed ? '#EAD28B' : '#F2E7C3'}
        className="diorama-beacon-glow"
      />
      <circle cx="14" cy="-14" r="3.8" fill="#FFFDF5" />

      {/* Extruded stone summit dais */}
      <path d="M -25 14 Q 0 6 25 14 L 22 22 Q 0 18 -22 22 Z" fill="#6F6256" stroke="#4E5A54" strokeWidth="0.9" />
      <path d="M -26 14 Q 0 5 26 14 L 22 18 Q 0 13 -22 18 Z" fill="#C7DEC9" stroke="#7EA893" strokeWidth="0.9" />
      <rect x="-15" y="11" width="28" height="3.8" rx="1" fill="#E3EFE4" stroke="#729F91" strokeWidth="0.9" />

      {/* Ceremonial 3D pillars */}
      <rect x="-12" y="-5" width="4.8" height="17" rx="0.9" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="-7.2,-5 -5.2,-6.5 -5.2,10.5 -7.2,12" fill="#BDD4C8" stroke="#426B62" strokeWidth="0.8" />
      <rect x="5" y="-5" width="4.8" height="17" rx="0.9" fill="#F6FAF5" stroke="#426B62" strokeWidth="1.15" />
      <polygon points="9.8,-5 11.8,-6.5 11.8,10.5 9.8,12" fill="#BDD4C8" stroke="#426B62" strokeWidth="0.8" />

      <path d="M -14 -5 Q -1 -15 12 -5" fill="none" stroke="#426B62" strokeWidth="2.4" strokeLinecap="round" />
      <rect x="-14" y="-6" width="26" height="3.2" rx="1" fill="#729F91" stroke="#426B62" strokeWidth="1" />
      <line x1="-1" y1="-9" x2="-1" y2="-24" stroke="#426B62" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M -1 -23.5 Q 5 -25.5 10 -22.5 Q 5 -19.5 -1 -18 Z" fill={completed ? '#C2A353' : '#426B62'} />
    </g>
  );
}

export function TimberBridgeSvg({
  x,
  y,
  angleDeg = 0,
  scale = 1,
}: {
  x: number;
  y: number;
  angleDeg?: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${angleDeg}) scale(${scale})`}>
      {/* Bridge shadow */}
      <rect x="-22" y="-6" width="44" height="20" rx="3" fill="#233834" opacity="0.16" />
      {/* 3D bridge deck side thickness */}
      <rect x="-22" y="-8" width="44" height="20" rx="3" fill="#A68B6B" stroke="#426B62" strokeWidth="1.1" />
      {/* Sunlit timber deck */}
      <rect x="-22" y="-11" width="44" height="19" rx="3" fill="#EFE4CE" stroke="#426B62" strokeWidth="1.25" />
      {[-14, -7, 0, 7, 14].map((px) => (
        <line key={px} x1={px} y1="-8.5" x2={px} y2="6" stroke="#A68B6B" strokeWidth="1.15" />
      ))}
      <rect x="-19" y="-16" width="4.5" height="30" rx="1.4" fill="#8BAEA4" stroke="#35584F" strokeWidth="1.1" />
      <rect x="14.5" y="-16" width="4.5" height="30" rx="1.4" fill="#8BAEA4" stroke="#35584F" strokeWidth="1.1" />
      <path d="M -19 -15 Q 0 -7 19 -15" fill="none" stroke="#35584F" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M -19 13 Q 0 5 19 13" fill="none" stroke="#35584F" strokeWidth="1.3" strokeLinecap="round" />
    </g>
  );
}

export interface ArenaSeasonMarker {
  year: number;
  x: number;
  y?: number;
  hasCompleted: boolean;
  isActive: boolean;
}

interface IslandLandmarksProps {
  islandId: IslandId;
  viewBox: { width: number; height: number };
  landmarkAnchors: Record<string, Point2D>;
  arenaSeasons?: ArenaSeasonMarker[];
  isMobile?: boolean;
  isNight?: boolean;
}

export function IslandLandmarks({
  islandId,
  viewBox,
  landmarkAnchors,
  arenaSeasons = [],
  isMobile = false,
  isNight = false,
}: IslandLandmarksProps) {
  const { width, height } = viewBox;

  if (islandId === 'foundation') {
    const archway = landmarkAnchors.archway ?? { x: 108, y: 472 };
    const codingPavilion = landmarkAnchors.codingPavilion ?? { x: 132, y: 148 };
    const library = landmarkAnchors.library ?? { x: 690, y: 122 };
    const engineeringHall = landmarkAnchors.engineeringHall ?? { x: 1058, y: 425 };

    if (isMobile) {
      return (
        <g>
          <rect width={width} height={height} fill="#EAF2E8" />
          {/* Elevated terrace tiers with subtle earth bevel */}
          <path d={`M 0 80 Q 120 48 240 82 T ${width} 68 L ${width} ${height} L 0 ${height} Z`} fill="#DCEAD9" opacity="0.85" />
          <path d={`M 0 82 Q 120 50 240 84 T ${width} 70`} fill="none" stroke="#8B7B6B" strokeWidth="2.4" opacity="0.35" />
          <path d={`M 0 ${height * 0.48} Q 150 ${height * 0.42} ${width} ${height * 0.5} L ${width} ${height} L 0 ${height} Z`} fill="#CFE3CE" opacity="0.7" />
          <PtitArchwaySvg x={archway.x} y={archway.y} scale={0.86} isNight={isNight} />
          <CodingPavilionSvg x={codingPavilion.x} y={codingPavilion.y} scale={0.82} isNight={isNight} />
          <UniversityLibrarySvg x={library.x} y={library.y} scale={0.78} isNight={isNight} />
          <EngineeringHallSvg x={engineeringHall.x} y={engineeringHall.y} scale={0.82} isNight={isNight} />
          <PineTreeSvg x={344} y={height - 110} scale={0.82} />
          <LeafyTreeSvg x={352} y={height - 72} scale={0.78} />
        </g>
      );
    }

    return (
      <g>
        <rect width={width} height={height} fill="#E9F2EA" />
        {/* Sunlit upper-left to shaded lower-right elevation tiers */}
        <path d="M 0 185 Q 240 132 520 178 T 1020 148 L 1200 170 L 1200 620 L 0 620 Z" fill="#DDEBD9" opacity="0.78" />
        <path d="M 0 186 Q 240 133 520 179 T 1020 149 L 1200 171" fill="none" stroke="#8B7B6B" strokeWidth="3" opacity="0.28" />
        <path d="M 0 355 Q 290 305 620 345 T 1200 305 L 1200 620 L 0 620 Z" fill="#CFE3CE" opacity="0.65" />
        <path d="M 0 356 Q 290 306 620 346 T 1200 306" fill="none" stroke="#8B7B6B" strokeWidth="3" opacity="0.25" />
        <path d="M 0 510 Q 310 465 660 512 T 1200 485 L 1200 620 L 0 620 Z" fill="#C2DBC3" opacity="0.6" />

        {/* Elevated stone-rimmed campus quads */}
        <ellipse cx="220" cy="489" rx="170" ry="86" fill="#8B7B6B" opacity="0.16" />
        <ellipse cx="220" cy="485" rx="168" ry="86" fill="#D5E7D4" opacity="0.82" />
        <ellipse cx="225" cy="229" rx="147" ry="84" fill="#8B7B6B" opacity="0.15" />
        <ellipse cx="225" cy="225" rx="145" ry="84" fill="#D8E9D7" opacity="0.8" />
        <ellipse cx="645" cy="179" rx="237" ry="92" fill="#8B7B6B" opacity="0.16" />
        <ellipse cx="645" cy="175" rx="235" ry="92" fill="#D5E7D5" opacity="0.82" />
        <ellipse cx="1015" cy="429" rx="150" ry="102" fill="#8B7B6B" opacity="0.16" />
        <ellipse cx="1015" cy="425" rx="148" ry="102" fill="#CFE2CE" opacity="0.8" />

        {/* Gentle stream tucked cleanly in the upper-right corner/background */}
        <path
          d="M 1035 0 C 1075 45, 1135 80, 1200 98"
          fill="none"
          stroke="#DFECE0"
          strokeWidth="18"
          strokeLinecap="round"
          opacity="0.75"
        />
        <path
          d="M 1035 0 C 1075 45, 1135 80, 1200 98"
          fill="none"
          stroke="#86B3A5"
          strokeWidth="8"
          strokeLinecap="round"
          opacity="0.58"
        />

        <PtitArchwaySvg x={archway.x} y={archway.y} scale={1.06} isNight={isNight} />
        <CodingPavilionSvg x={codingPavilion.x} y={codingPavilion.y} scale={1.04} isNight={isNight} />
        <UniversityLibrarySvg x={library.x} y={library.y} scale={1.04} isNight={isNight} />
        <EngineeringHallSvg x={engineeringHall.x} y={engineeringHall.y} scale={1.04} isNight={isNight} />
        <StudyCabinSvg x={445} y={535} scale={0.86} isNight={isNight} />

        {/* Framing trees with cast shadows */}
        <LeafyTreeSvg x={44} y={375} scale={0.84} />
        <PineTreeSvg x={54} y={135} scale={0.82} />
        <LeafyTreeSvg x={450} y={88} scale={0.76} />
        <PineTreeSvg x={1008} y={118} scale={0.84} />
        <LeafyTreeSvg x={1152} y={248} scale={0.82} />
        <PineTreeSvg x={1146} y={532} scale={0.84} />
      </g>
    );
  }

  if (islandId === 'arena') {
    const camp = landmarkAnchors.camp ?? { x: 112, y: 310 };
    const arena = landmarkAnchors.arena ?? { x: 1085, y: 310 };

    if (isMobile) {
      return (
        <g>
          <rect width={width} height={height} fill="#213D35" />
          <rect x="14" y="14" width={width - 28} height={height - 28} rx="22" fill="#2E5247" opacity="0.92" />
          <PrimordialTreeSvg x={36} y={48} scale={0.76} />
          <PrimordialTreeSvg x={352} y={70} scale={0.8} flip />
          <PrimordialTreeSvg x={346} y={height * 0.45} scale={0.78} flip />
          <PrimordialTreeSvg x={34} y={height * 0.72} scale={0.75} />
          <PrimordialTreeSvg x={352} y={height - 86} scale={0.82} flip />
          <PrepCampSvg x={camp.x} y={camp.y} scale={0.85} isNight={isNight} />
          <StoneArenaSvg x={arena.x} y={arena.y} scale={1.15} />
        </g>
      );
    }

    return (
      <g>
        <rect width={width} height={height} fill="#213D35" />
        {/* Deep forest plateau with sunken clearing */}
        <rect x="36" y="34" width={width - 72} height={height - 68} rx="42" fill="#2E5247" />
        <ellipse cx="600" cy="310" rx="495" ry="235" fill="#3B6558" opacity="0.72" />

        {/* Soft diagonal sunbeams through primordial canopy */}
        <g pointerEvents="none">
          <polygon points="240,20 340,20 480,600 360,600" fill="#F6FAF5" opacity="0.06" />
          <polygon points="580,20 690,20 840,600 710,600" fill="#FAF6E8" opacity="0.07" />
          <polygon points="910,20 1010,20 1150,600 1030,600" fill="#F6FAF5" opacity="0.06" />
        </g>

        {/* Annual Season Clearings & Lantern Markers (2027, 2028, 2029) */}
        {arenaSeasons.map((season) => {
          const glowColor = season.hasCompleted
            ? '#F4D58D'
            : season.isActive
              ? '#86B3A5'
              : '#4E7A6D';
          const badgeFill = season.hasCompleted
            ? '#463A21'
            : season.isActive
              ? '#233834'
              : '#253F38';
          const badgeStroke = season.hasCompleted
            ? '#E8C27A'
            : season.isActive
              ? '#86B3A5'
              : '#4D7568';
          const textColor = season.hasCompleted
            ? '#F7E3AC'
            : season.isActive
              ? '#EAF2E8'
              : '#8EB8A6';

          return (
            <g key={season.year} pointerEvents="none">
              <ellipse
                cx={season.x}
                cy="310"
                rx="96"
                ry="215"
                fill={glowColor}
                opacity={season.hasCompleted ? 0.14 : season.isActive ? 0.1 : 0.05}
              />
              <line
                x1={season.x}
                y1="72"
                x2={season.x}
                y2="548"
                stroke={badgeStroke}
                strokeWidth="1"
                strokeDasharray="4 6"
                opacity={season.hasCompleted ? 0.45 : 0.24}
              />
              <g transform={`translate(${season.x}, 54)`}>
                <rect
                  x="-32"
                  y="-11"
                  width="64"
                  height="22"
                  rx="11"
                  fill={badgeFill}
                  stroke={badgeStroke}
                  strokeWidth="1.1"
                />
                {season.hasCompleted && <circle cx="-18" cy="0" r="3" fill="#F4D58D" />}
                <text
                  x={season.hasCompleted ? 4 : 0}
                  y="3.5"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill={textColor}
                >
                  {season.year}
                </text>
              </g>
            </g>
          );
        })}

        {/* Ancient mossy stone ruins with 3D shaded faces */}
        <g opacity="0.88">
          <rect x="360" y="54" width="6" height="18" rx="1" fill="#A1B9AE" stroke="#213D35" strokeWidth="1" />
          <polygon points="366,54 369,52 369,70 366,72" fill="#6F867B" />
          <rect x="382" y="59" width="6" height="13" rx="1" fill="#89A499" stroke="#213D35" strokeWidth="1" />
          <rect x="745" y="542" width="6" height="18" rx="1" fill="#A1B9AE" stroke="#213D35" strokeWidth="1" />
          <polygon points="751,542 754,540 754,558 751,560" fill="#6F867B" />
          <rect x="767" y="546" width="6" height="14" rx="1" fill="#89A499" stroke="#213D35" strokeWidth="1" />
        </g>

        {/* Perimeter primordial canopy trees */}
        <PrimordialTreeSvg x={62} y={76} scale={0.95} />
        <PrimordialTreeSvg x={190} y={52} scale={0.82} flip />
        <PrimordialTreeSvg x={540} y={46} scale={0.86} />
        <PrimordialTreeSvg x={845} y={48} scale={0.92} flip />
        <PrimordialTreeSvg x={1125} y={78} scale={0.98} />
        <PrimordialTreeSvg x={64} y={548} scale={0.96} flip />
        <PrimordialTreeSvg x={365} y={566} scale={0.86} />
        <PrimordialTreeSvg x={965} y={562} scale={0.9} flip />
        <PrimordialTreeSvg x={1135} y={542} scale={0.96} />

        <PrepCampSvg x={camp.x} y={camp.y} scale={1.12} isNight={isNight} />
        <StoneArenaSvg x={arena.x} y={arena.y} scale={1.38} />
      </g>
    );
  }

  if (islandId === 'cloud') {
    const observatory = landmarkAnchors.observatory ?? { x: 105, y: 382 };
    const bridge = landmarkAnchors.bridge ?? { x: 1110, y: 294 };
    const towers = landmarkAnchors.towers ?? { x: 155, y: 154 };

    if (isMobile) {
      return (
        <g>
          <rect width={width} height={height} fill="#E4F0EE" />
          <ellipse cx="195" cy="144" rx="172" ry="72" fill="#8B7B6B" opacity="0.12" />
          <ellipse cx="195" cy="140" rx="170" ry="70" fill="#F6FAF5" opacity="0.72" />
          <ellipse cx="195" cy={height * 0.68 + 6} rx="172" ry="80" fill="#6F6256" opacity="0.12" />
          <ellipse cx="195" cy={height * 0.68} rx="170" ry="80" fill="#DCECE8" opacity="0.72" />
          <CloudObservatoryClusterSvg x={observatory.x} y={observatory.y} scale={0.72} withAirship={false} />
          <TimberBridgeSvg x={bridge.x} y={bridge.y} angleDeg={90} scale={0.78} />
          <DevOpsRidgeSvg x={towers.x} y={towers.y} scale={0.74} />
        </g>
      );
    }

    return (
      <g>
        <rect width={width} height={height} fill="#E4F0EE" />
        {/* Upper & Lower floating isometric sky tiers with rock/cloud depth */}
        <ellipse cx="604" cy="182" rx="520" ry="125" fill="#6F6256" opacity="0.1" />
        <ellipse cx="600" cy="170" rx="520" ry="125" fill="#EEF6F5" opacity="0.9" />
        <ellipse cx="604" cy="477" rx="540" ry="130" fill="#4E5A54" opacity="0.1" />
        <ellipse cx="600" cy="465" rx="540" ry="130" fill="#D9EAE6" opacity="0.82" />

        {/* Soft volumetric cloud cushions */}
        <g fill="#F6FAF5" opacity="0.86">
          <g className="diorama-cloud-drift">
            <ellipse cx="170" cy="195" rx="90" ry="20" />
            <ellipse cx="590" cy="212" rx="135" ry="24" />
            <ellipse cx="965" cy="195" rx="105" ry="22" />
          </g>
          <g
            className="diorama-cloud-drift"
            style={{ ['--drift-duration' as string]: '24s', ['--drift-delay' as string]: '-7s' }}
          >
            <ellipse cx="260" cy="500" rx="140" ry="26" />
            <ellipse cx="670" cy="485" rx="165" ry="28" />
            <ellipse cx="995" cy="450" rx="120" ry="24" />
          </g>
        </g>

        <CloudObservatoryClusterSvg x={observatory.x} y={observatory.y} scale={1.08} />
        <DevOpsRidgeSvg x={towers.x} y={towers.y} scale={1.1} />
        <TimberBridgeSvg x={bridge.x} y={bridge.y} angleDeg={-86} scale={0.96} />
      </g>
    );
  }

  // AI Frontier
  const computePad = landmarkAnchors.computePad ?? { x: 165, y: 455 };
  const lab = landmarkAnchors.lab ?? { x: 560, y: 270 };
  const graduation = landmarkAnchors.graduation ?? { x: 1088, y: 118 };

  if (isMobile) {
    return (
      <g>
        <rect width={width} height={height} fill="#E5F0EC" />
        {/* Sunlit left vs shaded right 3D mountain facets */}
        <polygon points={`20,${height} 145,160 145,${height}`} fill="#D3E6DB" opacity="0.72" />
        <polygon points={`145,160 280,${height} 145,${height}`} fill="#9DBCAE" opacity="0.65" />
        <polygon points={`120,${height} 265,90 265,${height}`} fill="#C8DFD3" opacity="0.68" />
        <polygon points={`265,90 ${width},${height} 265,${height}`} fill="#8EAE9E" opacity="0.62" />
        <circle cx={graduation.x} cy={graduation.y} r="44" fill="#FAF6E8" opacity="0.78" />
        {/* Subtle luminous data-pipeline conduits */}
        <path
          d={`M ${computePad.x} ${computePad.y} Q ${(computePad.x + lab.x) / 2} ${computePad.y - 40} ${lab.x} ${lab.y} Q ${(lab.x + graduation.x) / 2} ${lab.y - 35} ${graduation.x} ${graduation.y}`}
          fill="none"
          stroke="#729F91"
          strokeWidth="2.2"
          strokeDasharray="5 5"
          opacity="0.52"
          className="diorama-conduit-pulse"
        />
        <GpuComputePadSvg x={computePad.x} y={computePad.y} scale={0.78} />
        <AiResearchTowerSvg x={lab.x} y={lab.y} scale={0.82} isNight={isNight} />
        <GraduationBeaconSvg x={graduation.x} y={graduation.y} scale={0.95} completed={isNight} />
      </g>
    );
  }

  return (
    <g>
      <rect width={width} height={height} fill="#E5F0EC" />
      {/* Sunlit horizon glow */}
      <circle cx="1095" cy="112" r="120" fill="#FAF6E8" opacity="0.75" />
      <circle cx="1095" cy="112" r="64" fill="#FFFFFF" opacity="0.76" />

      {/* Sculpted 3D mountain peaks: sunlit left facets vs shaded right facets */}
      <polygon points="0,620 220,340 220,620" fill="#CFE3D7" opacity="0.88" />
      <polygon points="220,340 380,420 380,620 220,620" fill="#9BBAA9" opacity="0.82" />
      <polygon points="320,620 580,185 580,620" fill="#D5E8DC" opacity="0.9" />
      <polygon points="580,185 740,315 740,620 580,620" fill="#96B6A5" opacity="0.84" />
      <polygon points="680,620 930,120 930,620" fill="#D7EAE0" opacity="0.9" />
      <polygon points="930,120 1200,130 1200,620 930,620" fill="#90B1A0" opacity="0.82" />

      {/* Snow crowns */}
      <polygon points="545,232 580,185 615,232 594,220 580,236 566,220" fill="#F6FAF5" opacity="0.92" />
      <polygon points="894,166 930,120 966,166 944,154 930,170 916,154" fill="#F6FAF5" opacity="0.94" />

      {/* Cloud-kissed ridges */}
      <g fill="#F6FAF5" opacity="0.74">
        <ellipse cx="420" cy="365" rx="95" ry="18" />
        <ellipse cx="780" cy="275" rx="110" ry="20" />
        <ellipse cx="1040" cy="225" rx="85" ry="16" />
      </g>

      {/* Subtle luminous sage/teal data-pipeline conduits (NO neon cyberpunk) */}
      <path
        d={`M ${computePad.x} ${computePad.y} C 310 430, 420 340, ${lab.x} ${lab.y} C 740 215, 920 155, ${graduation.x} ${graduation.y}`}
        fill="none"
        stroke="#A4CCC0"
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.32"
      />
      <path
        d={`M ${computePad.x} ${computePad.y} C 310 430, 420 340, ${lab.x} ${lab.y} C 740 215, 920 155, ${graduation.x} ${graduation.y}`}
        fill="none"
        stroke="#5F9689"
        strokeWidth="2.2"
        strokeDasharray="6 5"
        strokeLinecap="round"
        opacity="0.72"
        className="diorama-conduit-pulse"
      />

      <GpuComputePadSvg x={computePad.x} y={computePad.y} scale={1.05} />
      <AiResearchTowerSvg x={lab.x} y={lab.y} scale={1.18} isNight={isNight} />
      <GraduationBeaconSvg x={graduation.x} y={graduation.y} scale={1.25} completed={isNight} />
    </g>
  );
}
