import * as THREE from 'three';
import { DIORAMA_PALETTE } from './palette';

/**
 * Sky Dome GLSL ShaderMaterial:
 * Interpolates zenith (#8B7F9E) -> rose-mauve (#C4A6B8) -> warm cream-peach (#EBD3CC)
 * with a radiant Mie-style golden-hour sun core (#FFF8E7) & halo (#F6DDD0).
 */
export function createSkyDomeMaterial(sunDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() },
      uZenithColor: { value: new THREE.Color(DIORAMA_PALETTE.skyZenith) },
      uMidColor: { value: new THREE.Color(DIORAMA_PALETTE.skyMid) },
      uHorizonColor: { value: new THREE.Color(DIORAMA_PALETTE.skyHorizon) },
      uSunHaloColor: { value: new THREE.Color(DIORAMA_PALETTE.sunHalo) },
      uSunCoreColor: { value: new THREE.Color(DIORAMA_PALETTE.sunCore) },
      uCloudLitColor: { value: new THREE.Color(DIORAMA_PALETTE.cloudLit) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunHaloColor;
      uniform vec3 uSunCoreColor;
      uniform vec3 uCloudLitColor;

      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.25, 1.0);

        // 3-stop Sky: Children of the Light gradient
        float lowerBlend = smoothstep(-0.06, 0.22, h);
        float upperBlend = smoothstep(0.18, 0.78, h);

        vec3 sky = mix(uSunHaloColor, uHorizonColor, smoothstep(-0.15, 0.05, h));
        sky = mix(sky, uMidColor, lowerBlend);
        sky = mix(sky, uZenithColor, upperBlend);

        // Soft painterly high-altitude cloud wisps
        float skyProj = max(dir.y, 0.08);
        vec2 wispUv = dir.xz / skyProj * 1.45 + vec2(uTime * 0.007, uTime * 0.003);
        float wisp = sin(wispUv.x * 2.2 + sin(wispUv.y * 1.6)) * cos(wispUv.y * 2.1 - wispUv.x * 0.9);
        float wispMask = smoothstep(0.03, 0.42, h) * (1.0 - smoothstep(0.55, 0.94, h));
        sky = mix(sky, uCloudLitColor, clamp(wisp * 0.5 + 0.5, 0.0, 1.0) * 0.16 * wispMask);

        // Layered painterly horizon cloud bands (2 domain-warped sine octaves)
        float azim = atan(dir.z, dir.x);
        float warp = sin(azim * 3.0 + uTime * 0.035) * 0.45 + cos(azim * 5.0 - uTime * 0.025) * 0.25;
        float bandOct1 = sin((h * 22.0 + warp * 1.6) + sin(azim * 2.0 + uTime * 0.02));
        float bandOct2 = cos((h * 38.0 - warp * 2.1) + cos(azim * 4.0 - uTime * 0.03)) * 0.5;
        float horizonBand = clamp((bandOct1 * 0.65 + bandOct2 * 0.35) * 0.5 + 0.5, 0.0, 1.0);
        float horizonMask = smoothstep(-0.02, 0.06, h) * (1.0 - smoothstep(0.14, 0.38, h));
        vec3 horizonCloudTint = mix(uSunHaloColor, uCloudLitColor, 0.6);
        sky = mix(sky, horizonCloudTint, smoothstep(0.38, 0.85, horizonBand) * horizonMask * 0.26);

        // Warm Mie sun halo & radiant core
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float mieWide = pow(sunDot, 3.2) * 0.38;
        float mieHalo = pow(sunDot, 22.0) * 0.52;
        float sunDisc = smoothstep(0.9960, 0.9993, sunDot) * 0.78;

        sky += uSunHaloColor * mieWide + uSunCoreColor * (mieHalo + sunDisc);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
}

/**
 * Mirror-Ripple Sky-Reflective Water ShaderMaterial:
 * - Reflects the lavender-rose-peach sky gradient + warm #FFF3D6 sun specular path
 *   using Schlick Fresnel (pow(1.0 - max(dot(V, N), 0.0), 3.5)).
 * - Multi-octave micro-ripples + expanding concentric shoreline ripple rings (#F6E8E2)
 *   radiating from the 4 islands (uIslands).
 * - Synced with FogExp2('#E5CFCB', 0.0055).
 */
export function createWaterMaterial(
  sunDir: THREE.Vector3,
  islandUniforms: THREE.Vector4[],
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: sunDir.clone().normalize() },
      uIslands: { value: islandUniforms },
      uDeepColor: { value: new THREE.Color(DIORAMA_PALETTE.waterDeep) },
      uMidColor: { value: new THREE.Color(DIORAMA_PALETTE.waterMid) },
      uSkyReflectColor: { value: new THREE.Color(DIORAMA_PALETTE.waterSkyReflect) },
      uSkyMidColor: { value: new THREE.Color(DIORAMA_PALETTE.skyMid) },
      uSkyZenithColor: { value: new THREE.Color(DIORAMA_PALETTE.skyZenith) },
      uSkyHorizonColor: { value: new THREE.Color(DIORAMA_PALETTE.skyHorizon) },
      uSunGlintColor: { value: new THREE.Color(DIORAMA_PALETTE.waterSunGlint) },
      uFoamColor: { value: new THREE.Color(DIORAMA_PALETTE.waterShoreFoam) },
      uFogColor: { value: new THREE.Color(DIORAMA_PALETTE.fog) },
      uFogDensity: { value: 0.0038 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vFogDepth;

      float waveHeight(vec2 p, float t) {
        float w1 = sin(p.x * 0.20 + t * 1.05) * 0.09;
        float w2 = cos(p.y * 0.24 + t * 0.85) * 0.08;
        float w3 = sin((p.x + p.y) * 0.36 - t * 1.35) * 0.04;
        return w1 + w2 + w3;
      }

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float h = waveHeight(worldPos.xz, uTime);
        worldPos.y += h;

        float eps = 0.35;
        float hx = waveHeight(worldPos.xz + vec2(eps, 0.0), uTime);
        float hz = waveHeight(worldPos.xz + vec2(0.0, eps), uTime);
        vWaveNormal = normalize(vec3(h - hx, eps, h - hz));
        vWorldPos = worldPos.xyz;

        vec4 mvPosition = viewMatrix * worldPos;
        vFogDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec4 uIslands[4];
      uniform vec3 uDeepColor;
      uniform vec3 uMidColor;
      uniform vec3 uSkyReflectColor;
      uniform vec3 uSkyMidColor;
      uniform vec3 uSkyZenithColor;
      uniform vec3 uSkyHorizonColor;
      uniform vec3 uSunGlintColor;
      uniform vec3 uFoamColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec3 vWaveNormal;
      varying float vFogDepth;

      float hash21(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.x + p3.y) * p3.z);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      void main() {
        // Signed distance to nearest island shore
        float minShoreDist = 999.0;
        float foamMaskScale = 1.0;
        for (int i = 0; i < 4; i++) {
          float d = length(vWorldPos.xz - uIslands[i].xy) - uIslands[i].z;
          if (d < minShoreDist) {
            minShoreDist = d;
            foamMaskScale = uIslands[i].w;
          }
        }

        // Base water depth blend
        float midToDeep = smoothstep(2.0, 24.0, minShoreDist);
        vec3 waterBase = mix(uMidColor, uDeepColor, midToDeep);

        // 3 non-axis-aligned rotated wave directions for silky organic micro-ripples
        vec2 p = vWorldPos.xz;
        float d1 = dot(p, vec2(0.86, 0.51));
        float d2 = dot(p, vec2(-0.42, 0.91));
        float d3 = dot(p, vec2(0.29, -0.96));
        float r1 = sin(d1 * 1.45 + uTime * 1.65);
        float r2 = sin(d2 * 1.95 - uTime * 1.35);
        float r3 = cos(d3 * 2.65 + uTime * 2.05) * 0.55;
        vec3 N = normalize(vWaveNormal + vec3((r1 * 0.86 - r2 * 0.42 + r3 * 0.29) * 0.036, 0.0, (r1 * 0.51 + r2 * 0.91 - r3 * 0.96) * 0.036));

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Mirror sky reflection along reflected view vector
        vec3 R = reflect(-V, N);
        float rh = clamp(R.y, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizonColor, uSkyReflectColor, smoothstep(0.0, 0.25, rh));
        skyRefl = mix(skyRefl, uSkyMidColor, smoothstep(0.20, 0.55, rh));
        skyRefl = mix(skyRefl, uSkyZenithColor, smoothstep(0.50, 0.92, rh));

        // Crisp Schlick Fresnel reflection of the sky dome gradient
        float ndotv = max(dot(V, N), 0.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 3.5);
        vec3 waterColor = mix(waterBase, skyRefl, clamp(fresnel * 0.88, 0.0, 1.0));

        // Soft organic shoreline foam & concentric ripple rings radiating from the 4 islands
        float rippleWave = sin(minShoreDist * 3.1 - uTime * 2.1 + r1 * 0.45 + r2 * 0.35);
        float innerFoam = (1.0 - smoothstep(0.0, 1.15, abs(minShoreDist))) * 0.72;
        float concentricRings =
          smoothstep(0.58, 0.94, rippleWave) *
          (1.0 - smoothstep(0.3, 6.2, minShoreDist)) *
          smoothstep(-1.0, 0.0, minShoreDist);
        float foam = clamp((innerFoam + concentricRings * 0.72) * foamMaskScale, 0.0, 1.0);
        waterColor = mix(waterColor, uFoamColor, foam * 0.76);

        // Delicate shallow water caustics around each island
        float shallowBand =
          (1.0 - smoothstep(0.0, 9.5, max(minShoreDist, 0.0))) *
          smoothstep(-1.4, 0.2, minShoreDist) *
          foamMaskScale;
        vec2 cUv1 = p * 0.85 + vec2(uTime * 0.22, -uTime * 0.17);
        vec2 cUv2 = p * 1.15 + vec2(-uTime * 0.19, uTime * 0.24);
        float c1 = abs(sin(cUv1.x + sin(cUv1.y * 1.4)) * cos(cUv1.y + cos(cUv1.x * 1.3)));
        float c2 = abs(sin(cUv2.x * 1.2 - cos(cUv2.y)) * cos(cUv2.y * 1.1 + sin(cUv2.x)));
        float caustics = pow(1.0 - clamp(min(c1, c2), 0.0, 1.0), 3.2);
        waterColor += vec3(1.0, 0.96, 0.88) * caustics * shallowBand * 0.22;

        // Warm sun/moon specular path & organic hash-based micro-glint confined to corridor
        vec3 H = normalize(L + V);
        float specTight = pow(max(dot(N, H), 0.0), 160.0);
        float specPath = pow(max(dot(N, H), 0.0), 20.0) * 0.22;
        waterColor += uSunGlintColor * (specTight * 1.45 + specPath);

        float corridor = pow(max(dot(N, H), 0.0), 28.0);
        mat2 rotA = mat2(0.80, -0.60, 0.60, 0.80);
        mat2 rotB = mat2(0.45, 0.89, -0.89, 0.45);
        vec2 gUvA = (rotA * p) * 1.65 + vec2(uTime * 0.75, -uTime * 0.55);
        vec2 gUvB = (rotB * p) * 2.35 + vec2(-uTime * 0.65, uTime * 0.85);
        float glintNoise = valueNoise(gUvA) * valueNoise(gUvB);
        float glintSpark = smoothstep(0.42, 0.72, glintNoise) * corridor;
        float nearMask = 1.0 - smoothstep(30.0, 105.0, vFogDepth);
        waterColor += uSunGlintColor * glintSpark * nearMask * 1.15;

        // Sync with scene FogExp2
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
        waterColor = mix(waterColor, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(waterColor, 1.0);
      }
    `,
  });
}

/**
 * Volumetric God-Ray / Sunbeam Cone ShaderMaterial:
 * Translucent additive cone slanting from the sky sun onto islands,
 * fading smoothly at top/bottom and at grazing view angles.
 */
export function createSunbeamMaterial(
  colorHex: string = DIORAMA_PALETTE.sunCore,
  opacity = 0.17,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;

      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vNormalView;

      void main() {
        // Smooth vertical fade at both ends of the cone
        float bottomFade = smoothstep(0.0, 0.22, vUv.y);
        float topFade = 1.0 - smoothstep(0.45, 1.0, vUv.y);
        float verticalMask = bottomFade * topFade;

        // Soft view-angle fresnel so cone edges dissolve seamlessly
        float viewFresnel = pow(abs(dot(normalize(vNormalView), vec3(0.0, 0.0, 1.0))), 1.8);

        // Gentle atmospheric shimmer
        float shimmer = 0.78 + 0.22 * sin(vUv.x * 6.28318 * 2.0 + uTime * 0.65 + vUv.y * 2.5);

        float alpha = verticalMask * viewFresnel * shimmer * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Sky-Style Vertical Light Pillar ShaderMaterial:
 * Additive translucent ascension beam with vertical smoothstep fade,
 * soft edge fresnel, and upward-scrolling light streaks.
 */
export function createLightPillarMaterial(
  colorHex: string,
  intensity = 1.25,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;

      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;

      void main() {
        float bottomFade = smoothstep(0.0, 0.14, vUv.y);
        float topFade = 1.0 - smoothstep(0.28, 1.0, vUv.y);
        float verticalMask = bottomFade * topFade;

        float edgeFade = pow(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 0.85);

        float streak1 = sin(vUv.x * 6.28318 * 3.0 + vUv.y * 4.5 - uTime * 2.1) * 0.5 + 0.5;
        float streak2 = sin(vUv.x * 6.28318 * 5.0 - vUv.y * 6.0 - uTime * 3.1) * 0.5 + 0.5;
        float streaks = 0.55 + 0.45 * (streak1 * 0.65 + streak2 * 0.35);

        float alpha = verticalMask * edgeFade * streaks * 0.48;
        vec3 col = uColor * uIntensity * (0.85 + streaks * 0.35);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Drifting Golden Light-Motes / Fireflies ShaderMaterial:
 * Soft additive particles with gentle 3D swirl/bobbing in vertex shader
 * and radial falloff + twinkle in fragment shader.
 */
export function createLightMotesMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uGoldColor: { value: new THREE.Color(DIORAMA_PALETTE.flowerMote) },
      uMistColor: { value: new THREE.Color(DIORAMA_PALETTE.cloudLit) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;

      attribute float aPhase;
      attribute float aScale;
      attribute float aColorMix;

      varying float vAlpha;
      varying float vColorMix;

      void main() {
        vColorMix = aColorMix;

        vec3 pos = position;
        pos.x += sin(uTime * 0.55 + aPhase) * 0.55;
        pos.y += sin(uTime * 0.85 + aPhase * 1.7) * 0.45 + mod(uTime * 0.22 + aPhase, 1.4) * 0.35;
        pos.z += cos(uTime * 0.50 + aPhase * 1.3) * 0.55;

        vAlpha = 0.45 + 0.55 * (sin(uTime * 1.9 + aPhase * 3.1) * 0.5 + 0.5);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = aScale * (210.0 / max(-mvPosition.z, 1.0));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uGoldColor;
      uniform vec3 uMistColor;

      varying float vAlpha;
      varying float vColorMix;

      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        float radial = smoothstep(0.5, 0.04, dist);
        if (radial <= 0.001) discard;

        vec3 col = mix(uGoldColor, uMistColor, vColorMix) * 1.28;
        gl_FragColor = vec4(col, radial * vAlpha * 0.82);
      }
    `,
  });
}

export interface RimLightUniforms {
  uRimColor: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
}

/**
 * Injects a lightweight view-space Fresnel rim light into any MeshStandardMaterial
 * via onBeforeCompile, sharing uRimColor & uSunDir uniforms with zero extra draw calls.
 */
export function applyFresnelRimLight(
  material: THREE.MeshStandardMaterial,
  rimUniforms: RimLightUniforms,
  strength = 0.42,
): void {
  const strengthStr = strength.toFixed(3);
  material.customProgramCacheKey = () => `fresnel-rim-v1-${strengthStr}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rimUniforms.uRimColor;
    shader.uniforms.uSunDir = rimUniforms.uSunDir;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        varying vec3 vRimSunViewDir;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRimSunViewDir = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        varying vec3 vRimSunViewDir;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 rimViewDir = normalize(vViewPosition);
        float rimNdotV = clamp(dot(normal, rimViewDir), 0.0, 1.0);
        float rimFresnel = pow(1.0 - rimNdotV, 3.0);
        float rimSunBias = 0.35 + 0.65 * clamp(dot(normal, normalize(vRimSunViewDir)) * 0.5 + 0.5, 0.0, 1.0);
        outgoingLight += uRimColor * (rimFresnel * rimSunBias * ${strengthStr});
        #include <opaque_fragment>`,
      );
  };
}

/**
 * Stylized Wind-Swaying Meadow Grass Material:
 * Uses MeshStandardMaterial + onBeforeCompile driven by uTime and a position.y
 * height mask, with per-instance world-space phase variation and optional Fresnel rim light.
 */
export function createWindGrassMaterial(
  rimUniforms?: RimLightUniforms,
  strength = 0.34,
): THREE.MeshStandardMaterial {
  const timeUniform = { value: 0 };
  const strengthStr = strength.toFixed(3);
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
    flatShading: true,
  });

  material.userData.uTime = timeUniform;
  material.customProgramCacheKey = () =>
    rimUniforms ? `wind-grass-rim-v1-${strengthStr}` : 'wind-grass-v1';

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    if (rimUniforms) {
      shader.uniforms.uRimColor = rimUniforms.uRimColor;
      shader.uniforms.uSunDir = rimUniforms.uSunDir;
    }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        ${rimUniforms ? 'uniform vec3 uSunDir;\nvarying vec3 vRimSunViewDir;' : ''}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float grassHeightMask = clamp(position.y / 0.36, 0.0, 1.0);
        float swayPhase = position.x * 1.7 + position.z * 1.3;
        #ifdef USE_INSTANCING
          swayPhase += instanceMatrix[3][0] * 0.85 + instanceMatrix[3][2] * 0.75;
        #endif
        float windGust = sin(uTime * 2.3 + swayPhase) * 0.11 + cos(uTime * 3.7 + swayPhase * 1.6) * 0.04;
        float heightWeight = grassHeightMask * grassHeightMask;
        transformed.x += windGust * heightWeight;
        transformed.z += cos(uTime * 1.9 + swayPhase * 0.9) * 0.065 * heightWeight;
        ${rimUniforms ? 'vRimSunViewDir = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);' : ''}`,
      );

    if (rimUniforms) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec3 uRimColor;
          varying vec3 vRimSunViewDir;`,
        )
        .replace(
          '#include <opaque_fragment>',
          `vec3 rimViewDir = normalize(vViewPosition);
          float rimNdotV = clamp(dot(normal, rimViewDir), 0.0, 1.0);
          float rimFresnel = pow(1.0 - rimNdotV, 3.0);
          float rimSunBias = 0.35 + 0.65 * clamp(dot(normal, normalize(vRimSunViewDir)) * 0.5 + 0.5, 0.0, 1.0);
          outgoingLight += uRimColor * (rimFresnel * rimSunBias * ${strengthStr});
          #include <opaque_fragment>`,
        );
    }
  };

  return material;
}

/**
 * Twinkling Starfield ShaderMaterial for the sky hemisphere during twilight-night.
 */
export function createStarsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float aPhase;
      attribute float aSize;
      attribute float aTint;

      varying float vTwinkle;
      varying float vTint;

      void main() {
        vTint = aTint;
        vTwinkle = 0.52 + 0.48 * sin(uTime * (1.35 + aTint * 0.9) + aPhase);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (320.0 / max(-mvPosition.z, 1.0));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vTwinkle;
      varying float vTint;

      void main() {
        if (uOpacity <= 0.002) discard;
        float dist = length(gl_PointCoord - vec2(0.5));
        float core = smoothstep(0.48, 0.04, dist);
        if (core <= 0.001) discard;

        vec3 coolStar = vec3(0.84, 0.90, 1.0);
        vec3 warmStar = vec3(1.0, 0.95, 0.85);
        vec3 col = mix(coolStar, warmStar, vTint) * 1.25;
        gl_FragColor = vec4(col, core * vTwinkle * uOpacity);
      }
    `,
  });
}

/**
 * Translucent undulating Aurora ribbon ShaderMaterial (AdditiveBlending, depthWrite: false)
 * gracefully waving above Miền Biên Giới AI during twilight-night.
 */
export function createAuroraMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColorA: { value: new THREE.Color('#6EE7B7') },
      uColorB: { value: new THREE.Color('#818CF8') },
      uColorC: { value: new THREE.Color('#C084FC') },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float wave1 = sin(uv.x * 6.28318 * 1.5 + uTime * 0.45) * 1.35;
        float wave2 = cos(uv.x * 6.28318 * 2.5 - uTime * 0.32) * 0.75;
        pos.z += (wave1 + wave2) * (0.4 + uv.y * 0.6);
        pos.y += sin(uv.x * 6.28318 * 2.0 + uTime * 0.55) * 0.45 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uColorC;

      varying vec2 vUv;

      void main() {
        if (uOpacity <= 0.002) discard;

        // Soft edge fade horizontally and vertically
        float hMask = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float vMask = smoothstep(0.0, 0.25, vUv.y) * pow(1.0 - vUv.y, 1.45);

        // Flowing curtain folds
        float curtain1 = sin(vUv.x * 18.0 + uTime * 0.65 + sin(vUv.y * 4.0)) * 0.5 + 0.5;
        float curtain2 = cos(vUv.x * 29.0 - uTime * 0.45 + vUv.y * 3.0) * 0.5 + 0.5;
        float folds = 0.45 + 0.55 * (curtain1 * 0.65 + curtain2 * 0.35);

        vec3 col = mix(uColorA, uColorB, smoothstep(0.15, 0.65, vUv.y));
        col = mix(col, uColorC, smoothstep(0.55, 0.95, vUv.y) * 0.65 + curtain2 * 0.25);

        float alpha = hMask * vMask * folds * 0.52 * uOpacity;
        gl_FragColor = vec4(col * 1.15, alpha);
      }
    `,
  });
}

/**
 * Swirling translucent sage-gold-cyan energy vortex shader for Island-to-Island Teleport Portals.
 */
export function createPortalVortexMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 0 },
      uSageColor: { value: new THREE.Color('#6EE7B7') },
      uCyanColor: { value: new THREE.Color('#5EEAD4') },
      uGoldColor: { value: new THREE.Color('#FFE89E') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uGlow;
      uniform vec3 uSageColor;
      uniform vec3 uCyanColor;
      uniform vec3 uGoldColor;

      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        float swirl = sin(angle * 4.0 - r * 10.0 + uTime * 3.4) * 0.5 + 0.5;
        float ripple = sin(r * 16.0 - uTime * 4.2 + swirl * 2.0) * 0.5 + 0.5;

        float coreMask = smoothstep(1.0, 0.18, r);
        float rimRing = smoothstep(0.55, 0.88, r) * (1.0 - smoothstep(0.88, 1.0, r));

        vec3 col = mix(uSageColor, uCyanColor, swirl);
        col = mix(col, uGoldColor, clamp(ripple * 0.55 + rimRing * 0.8 + uGlow * 0.45, 0.0, 1.0));

        float boost = 1.0 + uGlow * 0.85;
        float alpha = (coreMask * (0.42 + 0.36 * swirl) + rimRing * 0.55) * (0.72 + uGlow * 0.28);
        gl_FragColor = vec4(col * boost, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}
