/**
 * Value-stepped golden-hour Sky: Children of the Light palette.
 * Warm radiant sunbeams through lavender-rose & cream-gold clouds,
 * mirror-like sky-reflective water, sunlit olive-emerald mossy grass,
 * and warm bark/stone surfaces.
 */
export const DIORAMA_PALETTE = {
  // Sky & Atmosphere
  skyZenith: '#8B7F9E',
  skyMid: '#C4A6B8',
  skyHorizon: '#EBD3CC',
  sunCore: '#FFF8E7',
  sunHalo: '#F6DDD0',
  fog: '#E5CFCB',
  skyBg: '#EBD3CC',

  // 3-Point Golden-Hour Lights
  sunLight: '#FFF0D4',
  hemiSky: '#D6BCC4',
  hemiGround: '#5A6638',
  rimLight: '#F6DDD0',

  // Terrain & Foliage
  grassDeep: '#495C28',
  grassMid: '#647A38',
  grassSunlit: '#8EA24A',
  flowerMote: '#FFE89E',
  barkShadow: '#554147',
  barkWarm: '#7A6064',
  canopyShadow: '#526832',
  canopyLight: '#889E48',

  // Stone & Architecture
  cliffShadow: '#6E667A',
  cliffMid: '#998E9E',
  cliffHighlight: '#C9BFC9',
  ruinTrim: '#B5A89E',

  // Clouds & Light-Birds
  cloudShadow: '#A696B2',
  cloudMid: '#DFC5C8',
  cloudLit: '#FFF4E4',
  birdBody: '#FFFDF7',
  birdTrail: '#FFE6B8',

  // Mirror-Ripple Water
  waterDeep: '#8E88A6',
  waterMid: '#B8ACC2',
  waterSkyReflect: '#D8C8D4',
  waterSunGlint: '#FFF3D6',
  waterShoreFoam: '#F6E8E2',

  // Distant Vista Silhouettes
  distantPeak: '#8A7E96',
  distantPeakFar: '#A696B2',
  distantCloud: '#F6DDD0',

  // Island-Specific Accents
  foundationRoof: '#7A6064',
  foundationWall: '#F6E8E2',
  arenaPlateau: '#495C28',
  arenaCanopy: '#526832',
  arenaMoss: '#8EA24A',
  aiTowerBody: '#DFC5C8',
  aiConduitGlow: '#FFE6B8',
  aiSnowCap: '#FFF8E7',
  aiRock: '#6E667A',
  waterfall: '#EBD3CC',
  waterfallFoam: '#FFF4E4',

  // Milestone, Light Pillar & Beacon Statuses
  statusCompleted: '#647A38',
  statusInProgress: '#FFE6B8',
  statusUpcoming: '#C9BFC9',
  beaconGold: '#FFE89E',
  beaconCore: '#FFFDF7',
  pillarMajor: '#FFF0D4',
  pillarSage: '#D8C8D4',
} as const;
