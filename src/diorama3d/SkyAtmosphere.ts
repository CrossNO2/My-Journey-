import * as THREE from 'three';
import {
  resolveSkyPreset,
  type ResolvedSkyPreset,
  type SkyTimePreset,
} from '../store/skyPresetStore';
import {
  createAuroraMaterial,
  createStarsMaterial,
  type RimLightUniforms,
} from './shaders';

export { resolveSkyPreset, type ResolvedSkyPreset, type SkyTimePreset };

interface SkyPresetConfig {
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  sunCore: THREE.Color;
  sunHalo: THREE.Color;
  cloudLit: THREE.Color;
  fog: THREE.Color;
  fogDensity: number;
  waterDeep: THREE.Color;
  waterMid: THREE.Color;
  waterSkyReflect: THREE.Color;
  waterSunGlint: THREE.Color;
  waterShoreFoam: THREE.Color;
  sunLightColor: THREE.Color;
  sunLightIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  hemiIntensity: number;
  rimLightColor: THREE.Color;
  rimIntensity: number;
  sunDir: THREE.Vector3;
  starOpacity: number;
  auroraOpacity: number;
  sunbeamOpacityScale: number;
}

const SKY_PRESETS: Record<ResolvedSkyPreset, SkyPresetConfig> = {
  sunset: {
    skyZenith: new THREE.Color('#584C7C'),
    skyMid: new THREE.Color('#C87E99'),
    skyHorizon: new THREE.Color('#F6B89A'),
    sunCore: new THREE.Color('#FFF6DC'),
    sunHalo: new THREE.Color('#FFC994'),
    cloudLit: new THREE.Color('#FFF1DE'),
    fog: new THREE.Color('#E0A89E'),
    fogDensity: 0.0038,
    waterDeep: new THREE.Color('#3F406B'),
    waterMid: new THREE.Color('#7C6A94'),
    waterSkyReflect: new THREE.Color('#E5A8A4'),
    waterSunGlint: new THREE.Color('#FFE5A3'),
    waterShoreFoam: new THREE.Color('#FFEFE4'),
    sunLightColor: new THREE.Color('#FFE2B5'),
    sunLightIntensity: 2.45,
    hemiSkyColor: new THREE.Color('#E8B4BC'),
    hemiGroundColor: new THREE.Color('#3C4B26'),
    hemiIntensity: 0.85,
    rimLightColor: new THREE.Color('#FFD09B'),
    rimIntensity: 1.05,
    sunDir: new THREE.Vector3(28, 42, 24).normalize(),
    starOpacity: 0,
    auroraOpacity: 0,
    sunbeamOpacityScale: 1.0,
  },
  dawn: {
    skyZenith: new THREE.Color('#3A768C'),
    skyMid: new THREE.Color('#85C5C4'),
    skyHorizon: new THREE.Color('#FBE6BE'),
    sunCore: new THREE.Color('#FFF9E6'),
    sunHalo: new THREE.Color('#FFE4A8'),
    cloudLit: new THREE.Color('#FFFBF0'),
    fog: new THREE.Color('#EEDBBF'),
    fogDensity: 0.0038,
    waterDeep: new THREE.Color('#2E6173'),
    waterMid: new THREE.Color('#65A4A6'),
    waterSkyReflect: new THREE.Color('#C5E5DF'),
    waterSunGlint: new THREE.Color('#FFF5CC'),
    waterShoreFoam: new THREE.Color('#FAF4E8'),
    sunLightColor: new THREE.Color('#FFF5D6'),
    sunLightIntensity: 2.35,
    hemiSkyColor: new THREE.Color('#BFE4DB'),
    hemiGroundColor: new THREE.Color('#485E34'),
    hemiIntensity: 0.90,
    rimLightColor: new THREE.Color('#FFF0C2'),
    rimIntensity: 0.95,
    sunDir: new THREE.Vector3(-26, 34, 24).normalize(),
    starOpacity: 0,
    auroraOpacity: 0,
    sunbeamOpacityScale: 0.95,
  },
  'twilight-night': {
    skyZenith: new THREE.Color('#090E24'),
    skyMid: new THREE.Color('#162044'),
    skyHorizon: new THREE.Color('#2B3560'),
    sunCore: new THREE.Color('#DCE8FF'),
    sunHalo: new THREE.Color('#7D9FE8'),
    cloudLit: new THREE.Color('#4C5B8A'),
    fog: new THREE.Color('#1F284C'),
    fogDensity: 0.0034,
    waterDeep: new THREE.Color('#080D20'),
    waterMid: new THREE.Color('#152042'),
    waterSkyReflect: new THREE.Color('#2C3A6B'),
    waterSunGlint: new THREE.Color('#BFD6FF'),
    waterShoreFoam: new THREE.Color('#6D82B8'),
    sunLightColor: new THREE.Color('#B6CEFF'),
    sunLightIntensity: 0.85,
    hemiSkyColor: new THREE.Color('#2E3E72'),
    hemiGroundColor: new THREE.Color('#141928'),
    hemiIntensity: 0.48,
    rimLightColor: new THREE.Color('#7FB2FF'),
    rimIntensity: 1.15,
    sunDir: new THREE.Vector3(-20, 38, 18).normalize(),
    starOpacity: 1.0,
    auroraOpacity: 1.0,
    sunbeamOpacityScale: 0.22,
  },
};

function dampColor(current: THREE.Color, target: THREE.Color, lambda: number, dt: number): void {
  current.r = THREE.MathUtils.damp(current.r, target.r, lambda, dt);
  current.g = THREE.MathUtils.damp(current.g, target.g, lambda, dt);
  current.b = THREE.MathUtils.damp(current.b, target.b, lambda, dt);
}

export interface SkyAtmosphereWorldBindings {
  skyDomeMat: THREE.ShaderMaterial;
  waterMat: THREE.ShaderMaterial;
  sunbeamEntries: Array<{ material: THREE.ShaderMaterial; baseOpacity: number }>;
  starsMat: THREE.ShaderMaterial;
  auroraMat: THREE.ShaderMaterial;
  cloudMat?: THREE.MeshStandardMaterial;
  puffMat?: THREE.MeshStandardMaterial;
  distantCloudMats?: THREE.MeshBasicMaterial[];
}

export interface SkyAtmosphereLights {
  hemiLight: THREE.HemisphereLight;
  dirLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
}

/**
 * Manages time-of-day sky atmosphere transitions, twinkling stars,
 * twilight aurora, and shared Fresnel rim light uniforms.
 */
export class SkyAtmosphere {
  public readonly rimUniforms: RimLightUniforms;

  private preset: SkyTimePreset;
  private resolved: ResolvedSkyPreset;
  private evolutionOverride: ResolvedSkyPreset | null = null;
  private bindings: SkyAtmosphereWorldBindings | null = null;

  private currentStarOpacity = 0;
  private currentAuroraOpacity = 0;
  private currentSunbeamScale = 1;
  private readonly currentSunDir: THREE.Vector3;

  constructor(initialPreset: SkyTimePreset = 'sunset') {
    this.preset = initialPreset;
    this.resolved = resolveSkyPreset(initialPreset);
    const cfg = SKY_PRESETS[this.resolved];

    this.currentStarOpacity = cfg.starOpacity;
    this.currentAuroraOpacity = cfg.auroraOpacity;
    this.currentSunbeamScale = cfg.sunbeamOpacityScale;
    this.currentSunDir = cfg.sunDir.clone();

    this.rimUniforms = {
      uRimColor: { value: cfg.rimLightColor.clone() },
      uSunDir: { value: cfg.sunDir.clone() },
    };
  }

  public setPreset(nextPreset: SkyTimePreset): void {
    this.preset = nextPreset;
    this.resolved = this.evolutionOverride ?? resolveSkyPreset(nextPreset);
  }

  public setEvolutionOverride(overridePreset: ResolvedSkyPreset | null): void {
    this.evolutionOverride = overridePreset;
    this.resolved = this.evolutionOverride ?? resolveSkyPreset(this.preset);
  }

  public getPreset(): SkyTimePreset {
    return this.preset;
  }

  public getResolvedPreset(): ResolvedSkyPreset {
    return this.resolved;
  }

  public bindWorldMaterials(bindings: SkyAtmosphereWorldBindings): void {
    this.bindings = bindings;
    const cfg = SKY_PRESETS[this.resolved];

    // Snap bound materials on initial bind / rebuild so there is no flash
    const skyU = bindings.skyDomeMat.uniforms;
    (skyU.uZenithColor.value as THREE.Color).copy(cfg.skyZenith);
    (skyU.uMidColor.value as THREE.Color).copy(cfg.skyMid);
    (skyU.uHorizonColor.value as THREE.Color).copy(cfg.skyHorizon);
    (skyU.uSunCoreColor.value as THREE.Color).copy(cfg.sunCore);
    (skyU.uSunHaloColor.value as THREE.Color).copy(cfg.sunHalo);
    (skyU.uCloudLitColor.value as THREE.Color).copy(cfg.cloudLit);
    (skyU.uSunDir.value as THREE.Vector3).copy(this.currentSunDir);

    const waterU = bindings.waterMat.uniforms;
    (waterU.uDeepColor.value as THREE.Color).copy(cfg.waterDeep);
    (waterU.uMidColor.value as THREE.Color).copy(cfg.waterMid);
    (waterU.uSkyReflectColor.value as THREE.Color).copy(cfg.waterSkyReflect);
    (waterU.uSkyMidColor.value as THREE.Color).copy(cfg.skyMid);
    (waterU.uSkyZenithColor.value as THREE.Color).copy(cfg.skyZenith);
    (waterU.uSkyHorizonColor.value as THREE.Color).copy(cfg.skyHorizon);
    (waterU.uSunGlintColor.value as THREE.Color).copy(cfg.waterSunGlint);
    (waterU.uFoamColor.value as THREE.Color).copy(cfg.waterShoreFoam);
    (waterU.uFogColor.value as THREE.Color).copy(cfg.fog);
    waterU.uFogDensity.value = cfg.fogDensity;
    (waterU.uSunDir.value as THREE.Vector3).copy(this.currentSunDir);

    bindings.starsMat.uniforms.uOpacity.value = this.currentStarOpacity;
    bindings.auroraMat.uniforms.uOpacity.value = this.currentAuroraOpacity;
    if (bindings.cloudMat) {
      bindings.cloudMat.color.copy(cfg.cloudLit);
      bindings.cloudMat.emissive.copy(cfg.skyMid);
    }
    if (bindings.puffMat) {
      bindings.puffMat.color.copy(cfg.cloudLit);
      bindings.puffMat.emissive.copy(cfg.skyMid);
    }
    if (bindings.distantCloudMats) {
      for (let i = 0; i < bindings.distantCloudMats.length; i += 1) {
        bindings.distantCloudMats[i].color.copy(cfg.cloudLit);
      }
    }
    for (let i = 0; i < bindings.sunbeamEntries.length; i += 1) {
      const entry = bindings.sunbeamEntries[i];
      (entry.material.uniforms.uColor.value as THREE.Color).copy(cfg.sunCore);
      entry.material.uniforms.uOpacity.value = entry.baseOpacity * this.currentSunbeamScale;
    }
  }

  public update(
    delta: number,
    elapsed: number,
    scene: THREE.Scene,
    lights: SkyAtmosphereLights,
  ): void {
    const dt = Math.min(delta, 0.05);
    if (this.evolutionOverride !== null) {
      this.resolved = this.evolutionOverride;
    } else if (this.preset === 'auto') {
      this.resolved = resolveSkyPreset('auto');
    }
    const cfg = SKY_PRESETS[this.resolved];
    const lambda = 3.2;

    // Smoothly damp sun direction & rim uniforms
    this.currentSunDir.x = THREE.MathUtils.damp(this.currentSunDir.x, cfg.sunDir.x, lambda, dt);
    this.currentSunDir.y = THREE.MathUtils.damp(this.currentSunDir.y, cfg.sunDir.y, lambda, dt);
    this.currentSunDir.z = THREE.MathUtils.damp(this.currentSunDir.z, cfg.sunDir.z, lambda, dt);
    if (this.currentSunDir.lengthSq() > 0.0001) {
      this.currentSunDir.normalize();
    }

    this.rimUniforms.uSunDir.value.copy(this.currentSunDir);
    dampColor(this.rimUniforms.uRimColor.value, cfg.rimLightColor, lambda, dt);

    // Smoothly damp 3-point lights
    dampColor(lights.dirLight.color, cfg.sunLightColor, lambda, dt);
    lights.dirLight.intensity = THREE.MathUtils.damp(
      lights.dirLight.intensity,
      cfg.sunLightIntensity,
      lambda,
      dt,
    );
    lights.dirLight.position.copy(this.currentSunDir).multiplyScalar(56);

    dampColor(lights.hemiLight.color, cfg.hemiSkyColor, lambda, dt);
    dampColor(lights.hemiLight.groundColor, cfg.hemiGroundColor, lambda, dt);
    lights.hemiLight.intensity = THREE.MathUtils.damp(
      lights.hemiLight.intensity,
      cfg.hemiIntensity,
      lambda,
      dt,
    );

    dampColor(lights.rimLight.color, cfg.rimLightColor, lambda, dt);
    lights.rimLight.intensity = THREE.MathUtils.damp(
      lights.rimLight.intensity,
      cfg.rimIntensity,
      lambda,
      dt,
    );

    // Smoothly damp scene background & fog color
    if (scene.background instanceof THREE.Color) {
      dampColor(scene.background, cfg.skyHorizon, lambda, dt);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      dampColor(scene.fog.color, cfg.fog, lambda, dt);
      scene.fog.density = THREE.MathUtils.damp(scene.fog.density, cfg.fogDensity, lambda, dt);
    }

    // Smoothly damp star & aurora opacity
    this.currentStarOpacity = THREE.MathUtils.damp(
      this.currentStarOpacity,
      cfg.starOpacity,
      lambda,
      dt,
    );
    this.currentAuroraOpacity = THREE.MathUtils.damp(
      this.currentAuroraOpacity,
      cfg.auroraOpacity,
      lambda,
      dt,
    );
    this.currentSunbeamScale = THREE.MathUtils.damp(
      this.currentSunbeamScale,
      cfg.sunbeamOpacityScale,
      lambda,
      dt,
    );

    if (!this.bindings) return;

    const skyU = this.bindings.skyDomeMat.uniforms;
    dampColor(skyU.uZenithColor.value as THREE.Color, cfg.skyZenith, lambda, dt);
    dampColor(skyU.uMidColor.value as THREE.Color, cfg.skyMid, lambda, dt);
    dampColor(skyU.uHorizonColor.value as THREE.Color, cfg.skyHorizon, lambda, dt);
    dampColor(skyU.uSunCoreColor.value as THREE.Color, cfg.sunCore, lambda, dt);
    dampColor(skyU.uSunHaloColor.value as THREE.Color, cfg.sunHalo, lambda, dt);
    dampColor(skyU.uCloudLitColor.value as THREE.Color, cfg.cloudLit, lambda, dt);
    (skyU.uSunDir.value as THREE.Vector3).copy(this.currentSunDir);

    const waterU = this.bindings.waterMat.uniforms;
    dampColor(waterU.uDeepColor.value as THREE.Color, cfg.waterDeep, lambda, dt);
    dampColor(waterU.uMidColor.value as THREE.Color, cfg.waterMid, lambda, dt);
    dampColor(waterU.uSkyReflectColor.value as THREE.Color, cfg.waterSkyReflect, lambda, dt);
    dampColor(waterU.uSkyMidColor.value as THREE.Color, cfg.skyMid, lambda, dt);
    dampColor(waterU.uSkyZenithColor.value as THREE.Color, cfg.skyZenith, lambda, dt);
    dampColor(waterU.uSkyHorizonColor.value as THREE.Color, cfg.skyHorizon, lambda, dt);
    dampColor(waterU.uSunGlintColor.value as THREE.Color, cfg.waterSunGlint, lambda, dt);
    dampColor(waterU.uFoamColor.value as THREE.Color, cfg.waterShoreFoam, lambda, dt);
    dampColor(waterU.uFogColor.value as THREE.Color, cfg.fog, lambda, dt);
    waterU.uFogDensity.value = THREE.MathUtils.damp(
      waterU.uFogDensity.value as number,
      cfg.fogDensity,
      lambda,
      dt,
    );
    (waterU.uSunDir.value as THREE.Vector3).copy(this.currentSunDir);

    this.bindings.starsMat.uniforms.uTime.value = elapsed;
    this.bindings.starsMat.uniforms.uOpacity.value = this.currentStarOpacity;

    this.bindings.auroraMat.uniforms.uTime.value = elapsed;
    this.bindings.auroraMat.uniforms.uOpacity.value = this.currentAuroraOpacity;

    if (this.bindings.cloudMat) {
      dampColor(this.bindings.cloudMat.color, cfg.cloudLit, lambda, dt);
      dampColor(this.bindings.cloudMat.emissive, cfg.skyMid, lambda, dt);
    }
    if (this.bindings.puffMat) {
      dampColor(this.bindings.puffMat.color, cfg.cloudLit, lambda, dt);
      dampColor(this.bindings.puffMat.emissive, cfg.skyMid, lambda, dt);
    }
    if (this.bindings.distantCloudMats) {
      for (let i = 0; i < this.bindings.distantCloudMats.length; i += 1) {
        dampColor(this.bindings.distantCloudMats[i].color, cfg.cloudLit, lambda, dt);
      }
    }

    for (let i = 0; i < this.bindings.sunbeamEntries.length; i += 1) {
      const entry = this.bindings.sunbeamEntries[i];
      dampColor(entry.material.uniforms.uColor.value as THREE.Color, cfg.sunCore, lambda, dt);
      entry.material.uniforms.uOpacity.value = entry.baseOpacity * this.currentSunbeamScale;
    }
  }
}

/**
 * Builds a twinkling hemisphere starfield (THREE.Points) for twilight-night.
 */
export function createSkyStars(starCount = 320): {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
} {
  const positions = new Float32Array(starCount * 3);
  const phases = new Float32Array(starCount);
  const sizes = new Float32Array(starCount);
  const tints = new Float32Array(starCount);

  let seed = 20290101;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < starCount; i += 1) {
    const theta = nextRand() * Math.PI * 2;
    const phi = Math.acos(0.12 + nextRand() * 0.88);
    const radius = 152 + nextRand() * 14;

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.cos(phi);
    positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    phases[i] = nextRand() * Math.PI * 2;
    sizes[i] = 1.4 + nextRand() * 2.2;
    tints[i] = nextRand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));

  const material = createStarsMaterial();
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;

  return { points, material };
}

/**
 * Builds a curved translucent aurora ribbon above Miền Biên Giới AI.
 */
export function createAuroraRibbon(aiAnchor: THREE.Vector3): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const geo = new THREE.PlaneGeometry(34, 9.5, 48, 8);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i += 1) {
    const x = posAttr.getX(i);
    const normX = x / 17;
    // Gentle arc curving around the summit of Miền Biên Giới AI
    posAttr.setZ(i, Math.sin(normX * Math.PI * 0.85) * 4.5 - normX * normX * 2.2);
  }
  geo.computeVertexNormals();

  const material = createAuroraMaterial();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(aiAnchor.x + 1.5, aiAnchor.y + 18.5, aiAnchor.z - 4.5);
  mesh.rotation.y = -0.35;
  mesh.frustumCulled = false;

  return { mesh, material };
}
