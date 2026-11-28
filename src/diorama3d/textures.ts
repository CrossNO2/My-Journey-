import * as THREE from 'three';
import { DIORAMA_PALETTE } from './palette';

export interface PbrTextureBundle {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

export interface DioramaTextureSet {
  moss: PbrTextureBundle;
  bark: PbrTextureBundle;
  stone: PbrTextureBundle;
  ruinStone: PbrTextureBundle;
  dispose: () => void;
}

function createSeededRng(initialSeed: number): () => number {
  let state = initialSeed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D context for procedural diorama texture');
  }
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawWrappedEllipse(
  ctx: CanvasRenderingContext2D,
  size: number,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rotation: number,
): void {
  for (let ox = -1; ox <= 1; ox += 1) {
    for (let oy = -1; oy <= 1; oy += 1) {
      const px = x + ox * size;
      const py = y + oy * size;
      if (px + rx < 0 || px - rx > size || py + ry < 0 || py - ry > size) continue;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rotation, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * 256x256 olive-emerald mossy grass albedo + 128x128 bumpMap + 128x128 roughnessMap.
 * Repeat tuned for ExtrudeGeometry world-unit UVs.
 */
export function createMossTextures(seed = 101): PbrTextureBundle {
  const rand = createSeededRng(seed);
  const albedoSize = 256;
  const [albedoCanvas, aCtx] = makeCanvas(albedoSize);

  aCtx.fillStyle = DIORAMA_PALETTE.grassMid;
  aCtx.fillRect(0, 0, albedoSize, albedoSize);

  // Soft mossy blotches (deep shadow + sunlit olive patches)
  for (let i = 0; i < 95; i += 1) {
    const x = rand() * albedoSize;
    const y = rand() * albedoSize;
    const rx = 10 + rand() * 26;
    const ry = 8 + rand() * 20;
    const rot = rand() * Math.PI;
    aCtx.globalAlpha = 0.25 + rand() * 0.35;
    aCtx.fillStyle = rand() < 0.48 ? DIORAMA_PALETTE.grassDeep : DIORAMA_PALETTE.grassSunlit;
    drawWrappedEllipse(aCtx, albedoSize, x, y, rx, ry, rot);
  }

  // Painterly grass blade strokes
  aCtx.lineCap = 'round';
  for (let i = 0; i < 420; i += 1) {
    const x = rand() * albedoSize;
    const y = rand() * albedoSize;
    const len = 4 + rand() * 8;
    const lean = (rand() - 0.5) * 4;
    aCtx.globalAlpha = 0.32 + rand() * 0.38;
    aCtx.lineWidth = 1 + rand() * 1.4;
    const pick = rand();
    aCtx.strokeStyle =
      pick < 0.35
        ? DIORAMA_PALETTE.grassDeep
        : pick < 0.85
          ? DIORAMA_PALETTE.grassSunlit
          : DIORAMA_PALETTE.canopyLight;

    for (let ox = -1; ox <= 1; ox += 1) {
      const px = x + ox * albedoSize;
      if (px < -10 || px > albedoSize + 10) continue;
      aCtx.beginPath();
      aCtx.moveTo(px, y);
      aCtx.lineTo(px + lean, y - len);
      aCtx.stroke();
    }
  }

  // Subtle wildflower motes
  for (let i = 0; i < 24; i += 1) {
    const x = rand() * albedoSize;
    const y = rand() * albedoSize;
    const r = 1.1 + rand() * 1.3;
    aCtx.globalAlpha = 0.65;
    aCtx.fillStyle = DIORAMA_PALETTE.flowerMote;
    drawWrappedEllipse(aCtx, albedoSize, x, y, r, r, 0);
  }
  aCtx.globalAlpha = 1;

  // 128x128 bumpMap & roughnessMap
  const detailSize = 128;
  const [bumpCanvas, bCtx] = makeCanvas(detailSize);
  const [roughCanvas, rCtx] = makeCanvas(detailSize);

  bCtx.fillStyle = '#787878';
  bCtx.fillRect(0, 0, detailSize, detailSize);
  rCtx.fillStyle = '#D8D8D8'; // ~0.85 roughness base
  rCtx.fillRect(0, 0, detailSize, detailSize);

  for (let i = 0; i < 180; i += 1) {
    const x = rand() * detailSize;
    const y = rand() * detailSize;
    const rad = 2 + rand() * 6;
    const bright = Math.floor(95 + rand() * 110);
    bCtx.globalAlpha = 0.35;
    bCtx.fillStyle = `rgb(${bright},${bright},${bright})`;
    drawWrappedEllipse(bCtx, detailSize, x, y, rad, rad * 0.7, rand() * Math.PI);

    const roughVal = Math.floor(195 + rand() * 50);
    rCtx.globalAlpha = 0.3;
    rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    drawWrappedEllipse(rCtx, detailSize, x, y, rad * 1.2, rad, 0);
  }
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  return {
    map: toTexture(albedoCanvas, true, 0.22, 0.22),
    bumpMap: toTexture(bumpCanvas, false, 0.22, 0.22),
    roughnessMap: toTexture(roughCanvas, false, 0.22, 0.22),
  };
}

/**
 * 256x256 fibrous warm bark albedo + 128x128 vertical ridge bumpMap.
 */
export function createBarkTextures(seed = 202): PbrTextureBundle {
  const rand = createSeededRng(seed);
  const albedoSize = 256;
  const [albedoCanvas, aCtx] = makeCanvas(albedoSize);

  aCtx.fillStyle = DIORAMA_PALETTE.barkWarm;
  aCtx.fillRect(0, 0, albedoSize, albedoSize);

  const bumpSize = 128;
  const [bumpCanvas, bCtx] = makeCanvas(bumpSize);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, bumpSize, bumpSize);

  // Vertical bark fissures & warm fibrous ridges
  for (let i = 0; i < 160; i += 1) {
    const x = rand() * albedoSize;
    const w = 1.5 + rand() * 4.5;
    const isShadow = rand() < 0.55;
    aCtx.globalAlpha = 0.35 + rand() * 0.4;
    aCtx.fillStyle = isShadow ? DIORAMA_PALETTE.barkShadow : '#8F7375';
    aCtx.fillRect(x, 0, w, albedoSize);

    const bx = (x / albedoSize) * bumpSize;
    const bw = Math.max(1, (w / albedoSize) * bumpSize);
    const bVal = isShadow ? 55 : 190;
    bCtx.globalAlpha = 0.45;
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(bx, 0, bw, bumpSize);
  }

  // Subtle horizontal bark knots
  for (let i = 0; i < 36; i += 1) {
    const x = rand() * albedoSize;
    const y = rand() * albedoSize;
    aCtx.globalAlpha = 0.28;
    aCtx.fillStyle = DIORAMA_PALETTE.barkShadow;
    drawWrappedEllipse(aCtx, albedoSize, x, y, 4 + rand() * 7, 2 + rand() * 3, 0);
  }
  aCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  return {
    map: toTexture(albedoCanvas, true, 1.5, 1.5),
    bumpMap: toTexture(bumpCanvas, false, 1.5, 1.5),
  };
}

/**
 * 256x256 sedimentary cliff strata albedo + 128x128 bumpMap.
 */
export function createStoneTextures(seed = 303): PbrTextureBundle {
  const rand = createSeededRng(seed);
  const albedoSize = 256;
  const [albedoCanvas, aCtx] = makeCanvas(albedoSize);

  aCtx.fillStyle = DIORAMA_PALETTE.cliffMid;
  aCtx.fillRect(0, 0, albedoSize, albedoSize);

  const bumpSize = 128;
  const [bumpCanvas, bCtx] = makeCanvas(bumpSize);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, bumpSize, bumpSize);

  // Horizontal sedimentary strata bands
  let yCursor = 0;
  while (yCursor < albedoSize) {
    const bandH = 8 + rand() * 18;
    const pick = rand();
    aCtx.globalAlpha = 0.4 + rand() * 0.35;
    aCtx.fillStyle =
      pick < 0.38
        ? DIORAMA_PALETTE.cliffShadow
        : pick < 0.78
          ? DIORAMA_PALETTE.cliffMid
          : DIORAMA_PALETTE.cliffHighlight;
    aCtx.fillRect(0, yCursor, albedoSize, bandH);

    const by = (yCursor / albedoSize) * bumpSize;
    const bh = (bandH / albedoSize) * bumpSize;
    const bVal = pick < 0.38 ? 85 : pick < 0.78 ? 130 : 180;
    bCtx.globalAlpha = 0.5;
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, by, bumpSize, bh);

    yCursor += bandH * 0.85;
  }

  // Mineral speckles & weathering blotches
  for (let i = 0; i < 140; i += 1) {
    const x = rand() * albedoSize;
    const y = rand() * albedoSize;
    const r = 1.5 + rand() * 6;
    aCtx.globalAlpha = 0.18 + rand() * 0.2;
    aCtx.fillStyle = rand() < 0.5 ? DIORAMA_PALETTE.cliffShadow : DIORAMA_PALETTE.cliffHighlight;
    drawWrappedEllipse(aCtx, albedoSize, x, y, r * 1.4, r * 0.7, rand() * 0.4);
  }
  aCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  return {
    map: toTexture(albedoCanvas, true, 0.22, 0.22),
    bumpMap: toTexture(bumpCanvas, false, 0.22, 0.22),
  };
}

/**
 * 256x256 warm sandstone ruin albedo with faint mortar & moss joints + 128x128 bumpMap.
 */
export function createRuinStoneTextures(seed = 404): PbrTextureBundle {
  const rand = createSeededRng(seed);
  const albedoSize = 256;
  const [albedoCanvas, aCtx] = makeCanvas(albedoSize);

  aCtx.fillStyle = DIORAMA_PALETTE.ruinTrim;
  aCtx.fillRect(0, 0, albedoSize, albedoSize);

  const bumpSize = 128;
  const [bumpCanvas, bCtx] = makeCanvas(bumpSize);
  bCtx.fillStyle = '#A8A8A8';
  bCtx.fillRect(0, 0, bumpSize, bumpSize);

  const rows = 4;
  const cols = 4;
  const rowH = albedoSize / rows;
  const colW = albedoSize / cols;

  // Individual sandstone block tinting
  for (let r = 0; r < rows; r += 1) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = rand();
      aCtx.globalAlpha = 0.22;
      aCtx.fillStyle =
        shade < 0.33 ? '#9F9288' : shade < 0.66 ? DIORAMA_PALETTE.ruinTrim : '#C9BEB4';
      aCtx.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);
    }
  }

  // Faint mortar joints + subtle moss creeping into seams
  aCtx.lineWidth = 2.5;
  bCtx.lineWidth = 2;
  for (let r = 0; r <= rows; r += 1) {
    const y = r * rowH;
    aCtx.globalAlpha = 0.38;
    aCtx.strokeStyle = DIORAMA_PALETTE.cliffShadow;
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(albedoSize, y);
    aCtx.stroke();

    // Moss wisps along horizontal mortar
    aCtx.globalAlpha = 0.28;
    aCtx.strokeStyle = DIORAMA_PALETTE.grassMid;
    aCtx.beginPath();
    aCtx.moveTo(rand() * albedoSize * 0.4, y);
    aCtx.lineTo(albedoSize * (0.5 + rand() * 0.5), y);
    aCtx.stroke();

    const by = (y / albedoSize) * bumpSize;
    bCtx.globalAlpha = 0.7;
    bCtx.strokeStyle = '#383838';
    bCtx.beginPath();
    bCtx.moveTo(0, by);
    bCtx.lineTo(bumpSize, by);
    bCtx.stroke();
  }

  for (let r = 0; r < rows; r += 1) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = 0; c <= cols; c += 1) {
      const x = (c * colW + offset) % albedoSize;
      const y = r * rowH;
      aCtx.globalAlpha = 0.34;
      aCtx.strokeStyle = DIORAMA_PALETTE.cliffShadow;
      aCtx.beginPath();
      aCtx.moveTo(x, y);
      aCtx.lineTo(x, y + rowH);
      aCtx.stroke();

      const bx = (x / albedoSize) * bumpSize;
      const by = (y / albedoSize) * bumpSize;
      const bh = rowH * (bumpSize / albedoSize);
      bCtx.globalAlpha = 0.65;
      bCtx.strokeStyle = '#383838';
      bCtx.beginPath();
      bCtx.moveTo(bx, by);
      bCtx.lineTo(bx, by + bh);
      bCtx.stroke();
    }
  }
  aCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  return {
    map: toTexture(albedoCanvas, true, 1, 1),
    bumpMap: toTexture(bumpCanvas, false, 1, 1),
  };
}

/**
 * Creates and caches the complete procedural PBR texture set for one diorama world build.
 */
export function createDioramaTextures(): DioramaTextureSet {
  const moss = createMossTextures(101);
  const bark = createBarkTextures(202);
  const stone = createStoneTextures(303);
  const ruinStone = createRuinStoneTextures(404);

  const disposeBundle = (bundle: PbrTextureBundle) => {
    bundle.map.dispose();
    bundle.bumpMap.dispose();
    bundle.roughnessMap?.dispose();
  };

  return {
    moss,
    bark,
    stone,
    ruinStone,
    dispose: () => {
      disposeBundle(moss);
      disposeBundle(bark);
      disposeBundle(stone);
      disposeBundle(ruinStone);
    },
  };
}
