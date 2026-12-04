/**
 * Value-stepped golden-hour Sky: Children of the Light palette.
 * Warm radiant sunbeams through lavender-rose & cream-gold clouds,
 * mirror-like sky-reflective water, sunlit olive-emerald mossy grass,
 * and warm bark/stone surfaces.
 */
export const DIORAMA_PALETTE = {
  // Sky & Atmosphere
  skyZenith: '#584C7C',
  skyMid: '#C87E99',
  skyHorizon: '#F6B89A',
  sunCore: '#FFF6DC',
  sunHalo: '#FFC994',
  fog: '#E0A89E',
  skyBg: '#F6B89A',

  // 3-Point Golden-Hour Lights
  sunLight: '#FFE2B5',
  hemiSky: '#E8B4BC',
  hemiGround: '#3C4B26',
  rimLight: '#FFD09B',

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
  cloudLit: '#FFF1DE',
  birdBody: '#FFFDF7',
  birdTrail: '#FFE6B8',

  // Mirror-Ripple Water
  waterDeep: '#3F406B',
  waterMid: '#7C6A94',
  waterSkyReflect: '#E5A8A4',
  waterSunGlint: '#FFE5A3',
  waterShoreFoam: '#FFEFE4',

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
