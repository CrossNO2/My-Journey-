import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  EyeOff,
  Maximize2,
  MoonStar,
  Plus,
  Sparkles,
  Sunrise,
  Sunset,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { WORLD_ISLANDS } from '../data/worldGeometry';
import { VI } from '../i18n/vi';
import type { IslandId, Milestone } from '../types/journey';
import {
  calculateIslandProgress,
  compareMilestonesChronologically,
  resolveMilestoneIsland,
} from '../utils/progress';
import { proceduralSfx } from '../utils/proceduralSfx';
import { DIORAMA_PALETTE } from './palette';
import {
  buildDioramaWorld,
  type DioramaWorldHandle,
  type TeleportPortal,
  type TravelerBirdGuideState,
} from './sceneBuilder';
import { SkyAtmosphere, type SkyTimePreset } from './SkyAtmosphere';
import {
  CameraDirector,
  computeOverviewCamera,
  WORLD_OVERVIEW_TARGET,
} from './CameraDirector';
import { MobileControls } from './MobileControls';
import { SkyTraveler } from './SkyTraveler';
import { TravelerPhysics } from './TravelerPhysics';
import { WorldEvolutionController } from './WorldEvolution';
import { ISLAND_TOPOLOGY } from '../data/worldTopology';
import {
  emitNearbyMilestone,
  subscribeTravelerEvents,
  travelerLiveState,
} from '../store/travelerBridge';

export interface DioramaWorld3DProps {
  milestones: Milestone[];
  activeIslandId: IslandId | null;
  detailOpen?: boolean;
  zenMode?: boolean;
  onZenModeChange?: (zen: boolean) => void;
  onSelectIsland: (islandId: IslandId | null) => void;
  onSelectMilestone: (milestone: Milestone) => void;
  onAddMilestone: (islandId: IslandId) => void;
  fallbackContent: ReactNode;
  modeToggle?: ReactNode;
}

const ISLAND_ORDER: IslandId[] = ['foundation', 'arena', 'cloud', 'ai-frontier'];

const SKY_PRESET_OPTIONS: Array<{
  id: SkyTimePreset;
  label: string;
  Icon: typeof Sunset;
}> = [
  { id: 'sunset', label: VI.worldMap.skyPresets.sunset, Icon: Sunset },
  { id: 'dawn', label: VI.worldMap.skyPresets.dawn, Icon: Sunrise },
  { id: 'twilight-night', label: VI.worldMap.skyPresets['twilight-night'], Icon: MoonStar },
  { id: 'auto', label: VI.worldMap.skyPresets.auto, Icon: Clock },
];

function projectToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number,
  out: THREE.Vector3,
): { x: number; y: number; visible: boolean } {
  out.copy(worldPos).project(camera);
  const visible = out.z >= -1 && out.z <= 1;
  const x = (out.x * 0.5 + 0.5) * width;
  const y = (-out.y * 0.5 + 0.5) * height;
  return { x, y, visible };
}

function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl')),
    );
  } catch {
    return false;
  }
}

export function DioramaWorld3D({
  milestones,
  activeIslandId,
  detailOpen = false,
  zenMode: controlledZenMode,
  onZenModeChange,
  onSelectIsland,
  onSelectMilestone,
  onAddMilestone,
  fallbackContent,
  modeToggle,
}: DioramaWorld3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(() => !isWebGLAvailable());
  const [showLabels, setShowLabels] = useState(true);
  const [skyPreset, setSkyPreset] = useState<SkyTimePreset>('sunset');
  const [dawnPreview, setDawnPreview] = useState(false);
  const [internalZenMode, setInternalZenMode] = useState(false);
  const zenMode = controlledZenMode ?? internalZenMode;
  const setZenMode = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(zenMode) : next;
    if (onZenModeChange) {
      onZenModeChange(resolved);
    } else {
      setInternalZenMode(resolved);
    }
  };
  const [isHoveringInteractive, setIsHoveringInteractive] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const [selectedMobileMilestoneId, setSelectedMobileMilestoneId] = useState<string | null>(null);
  const [nearbyMilestoneId, setNearbyMilestoneId] = useState<string | null>(
    () => travelerLiveState.nearestMilestoneId,
  );
  const [nearbyPortal, setNearbyPortal] = useState<TeleportPortal | null>(null);
  const effectiveNearbyPortal =
    activeIslandId !== null && nearbyPortal?.fromIsland === activeIslandId
      ? nearbyPortal
      : null;
  const [teleportPortals, setTeleportPortals] = useState<TeleportPortal[]>([]);

  // Refs for imperative 60fps HTML pin positioning (zero React re-renders per frame)
  const islandPinRefs = useRef<Record<IslandId, HTMLButtonElement | null>>({
    foundation: null,
    arena: null,
    cloud: null,
    'ai-frontier': null,
  });
  const beaconPinRef = useRef<HTMLDivElement | null>(null);
  const graduationPinRef = useRef<HTMLButtonElement | null>(null);
  const milestonePinRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const portalPinRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Latest props in refs for event listeners & RAF loop
  const activeIslandRef = useRef<IslandId | null>(activeIslandId);
  const prevActiveIslandRef = useRef<IslandId | null>(activeIslandId);
  const detailOpenRef = useRef<boolean>(detailOpen);
  const showLabelsRef = useRef<boolean>(showLabels);
  const milestonesRef = useRef<Milestone[]>(milestones);
  const callbacksRef = useRef({ onSelectIsland, onSelectMilestone });

  useEffect(() => {
    activeIslandRef.current = activeIslandId;
  }, [activeIslandId]);

  useEffect(() => {
    detailOpenRef.current = detailOpen;
  }, [detailOpen]);

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  useEffect(() => {
    zenModeRef.current = zenMode;
  }, [zenMode]);

  // Keyboard shortcut: 'H' toggles Zen Mode, 'Esc' exits Zen Mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        if (detailOpenRef.current) return;
        e.preventDefault();
        const nextZen = !zenModeRef.current;
        if (onZenModeChange) {
          onZenModeChange(nextZen);
        } else {
          setInternalZenMode(nextZen);
        }
      } else if (e.key === 'Escape' && zenModeRef.current) {
        e.preventDefault();
        if (onZenModeChange) {
          onZenModeChange(false);
        } else {
          setInternalZenMode(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onZenModeChange]);

  useEffect(() => {
    milestonesRef.current = milestones;
  }, [milestones]);

  useEffect(() => {
    callbacksRef.current = { onSelectIsland, onSelectMilestone };
  }, [onSelectIsland, onSelectMilestone]);

  const worldHandleRef = useRef<DioramaWorldHandle | null>(null);
  const worldEvolutionRef = useRef<WorldEvolutionController | null>(null);
  const skyAtmosphereRef = useRef<SkyAtmosphere | null>(null);
  const skyPresetRef = useRef<SkyTimePreset>(skyPreset);
  const dawnPreviewRef = useRef<boolean>(dawnPreview);
  const zenModeRef = useRef<boolean>(zenMode);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const skyTravelerRef = useRef<SkyTraveler | null>(null);
  const physicsRef = useRef<TravelerPhysics | null>(null);
  const cameraDirectorRef = useRef<CameraDirector | null>(null);
  const triggerSkyCallRef = useRef<() => void>(() => {});
  const baseFovRef = useRef<number>(42);

  // Compute island summaries for pills & HUD
  const islandSummaries = useMemo(() => {
    return {
      foundation: calculateIslandProgress(milestones, 'foundation'),
      arena: calculateIslandProgress(milestones, 'arena'),
      cloud: calculateIslandProgress(milestones, 'cloud'),
      'ai-frontier': calculateIslandProgress(milestones, 'ai-frontier'),
    };
  }, [milestones]);

  const capeStarCount = useMemo(() => {
    const completedIslands = ISLAND_ORDER.filter(
      (id) => islandSummaries[id].percentage === 100,
    ).length;
    return Math.max(1, Math.min(5, 1 + completedIslands));
  }, [islandSummaries]);
  const capeStarCountRef = useRef<number>(capeStarCount);

  useEffect(() => {
    capeStarCountRef.current = capeStarCount;
    skyTravelerRef.current?.setCapeStarCount(capeStarCount);
  }, [capeStarCount]);

  // Subscribe to discrete traveler events (nearby milestone + 2D->3D sync)
  useEffect(() => {
    return subscribeTravelerEvents((event) => {
      if (event.type === 'nearby-milestone') {
        setNearbyMilestoneId(event.milestoneId);
      } else if (event.type === 'sync-to-3d') {
        physicsRef.current?.spawnAtUV(
          event.islandId,
          travelerLiveState.u,
          travelerLiveState.v,
          event.tier,
          false,
        );
      }
    });
  }, []);

  const activeIslandMilestones = useMemo(() => {
    if (!activeIslandId) return [];
    return milestones
      .filter((m) => resolveMilestoneIsland(m) === activeIslandId)
      .sort(compareMilestonesChronologically);
  }, [milestones, activeIslandId]);

  const nearbyMilestone = useMemo(
    () =>
      nearbyMilestoneId
        ? milestones.find((m) => m.id === nearbyMilestoneId) ?? null
        : null,
    [milestones, nearbyMilestoneId],
  );

  const focusedIndex = useMemo(() => {
    if (activeIslandMilestones.length === 0) return -1;
    if (selectedMobileMilestoneId) {
      const idx = activeIslandMilestones.findIndex((m) => m.id === selectedMobileMilestoneId);
      if (idx !== -1) return idx;
    }
    const inProgressIdx = activeIslandMilestones.findIndex((m) => m.status === 'In Progress');
    return inProgressIdx !== -1 ? inProgressIdx : 0;
  }, [activeIslandMilestones, selectedMobileMilestoneId]);

  const focusedMilestone = focusedIndex >= 0 ? activeIslandMilestones[focusedIndex] : null;

  const graduationMilestone = useMemo(
    () => milestones.find((m) => m.id === 'ptit-graduation-2029') ?? null,
    [milestones],
  );

  // Transition between Overview and Island Mode (spawn traveler + CameraDirector)
  useEffect(() => {
    const prevIsland = prevActiveIslandRef.current;
    prevActiveIslandRef.current = activeIslandId;
    if (prevIsland === activeIslandId) return;

    const director = cameraDirectorRef.current;
    const physics = physicsRef.current;
    const traveler = skyTravelerRef.current;
    if (!director || !physics || !traveler) return;

    if (activeIslandId === null) {
      traveler.rootGroup.visible = false;
      emitNearbyMilestone(null);
      const w = containerRef.current?.clientWidth ?? window.innerWidth;
      const h = containerRef.current?.clientHeight ?? window.innerHeight;
      const aspect = w / Math.max(h, 1);
      const overview = computeOverviewCamera(aspect);
      baseFovRef.current = overview.fov;
      director.enterOverview(aspect, false);
    } else {
      const topo = ISLAND_TOPOLOGY[activeIslandId];
      const dropFromSky = true;
      physics.spawnAtUV(
        activeIslandId,
        topo.spawnUV.u,
        topo.spawnUV.v,
        topo.spawnUV.tier,
        dropFromSky,
      );
      traveler.rootGroup.visible = true;
      traveler.setTransform(
        physics.position.x,
        physics.position.y,
        physics.position.z,
        physics.yaw,
      );
      director.enterIsland(physics.position, physics.yaw, false);
    }
  }, [activeIslandId]);

  // Initialize Three.js WebGL scene, renderer, controls, and RAF loop
  useEffect(() => {
    if (webglUnavailable) return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      queueMicrotask(() => setWebglUnavailable(true));
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 420);
    const isMobileInit = window.innerWidth < 640;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, isMobileInit ? 1.5 : 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(DIORAMA_PALETTE.skyHorizon);
    scene.fog = new THREE.FogExp2(DIORAMA_PALETTE.fog, 0.0055);
    sceneRef.current = scene;

    const initialAspect = width / height;
    const initialOverview = computeOverviewCamera(initialAspect);
    baseFovRef.current = initialOverview.fov;
    const camera = new THREE.PerspectiveCamera(initialOverview.fov, initialAspect, 0.5, 380);
    cameraRef.current = camera;
    camera.position.copy(initialOverview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(WORLD_OVERVIEW_TARGET);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.45;
    controls.minPolarAngle = Math.PI * 0.12;
    controls.minDistance = 10;
    controls.maxDistance = Math.max(125, initialOverview.distance * 1.35);
    controls.enablePan = true;
    controls.update();

    const cameraDirector = new CameraDirector(camera, controls, renderer.domElement);
    cameraDirectorRef.current = cameraDirector;

    // 3-Point Golden-Hour Sky Rig: Lavender-Rose / Olive Hemisphere + Warm Key Sun + Peach Rim
    const hemiLight = new THREE.HemisphereLight(
      DIORAMA_PALETTE.hemiSky,
      DIORAMA_PALETTE.hemiGround,
      1.05,
    );
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(DIORAMA_PALETTE.sunLight, 2.25);
    dirLight.position.set(28, 42, 24);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 5;
    dirLight.shadow.camera.far = 120;
    dirLight.shadow.camera.left = -38;
    dirLight.shadow.camera.right = 38;
    dirLight.shadow.camera.top = 38;
    dirLight.shadow.camera.bottom = -38;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(DIORAMA_PALETTE.rimLight, 0.8);
    rimLight.position.set(-28, 22, -26);
    scene.add(rimLight);

    // Build 3D Diorama World with SkyAtmosphere
    const skyAtmosphere = new SkyAtmosphere(skyPresetRef.current);
    skyAtmosphereRef.current = skyAtmosphere;

    const worldHandle = buildDioramaWorld(scene, milestonesRef.current, {
      isMobile: isMobileInit,
      birdCount: isMobileInit ? 30 : 75,
      skyAtmosphere,
    });
    worldHandleRef.current = worldHandle;
    setTeleportPortals(worldHandle.teleportPortals);

    const worldEvolution = new WorldEvolutionController(scene, { skyAtmosphere });
    worldEvolution.setMilestones(
      milestonesRef.current,
      worldHandle.structures,
      worldHandle,
    );
    worldEvolution.setDawnPreview(dawnPreviewRef.current);
    worldEvolutionRef.current = worldEvolution;

    // Sky-style Traveler, Physics & CameraDirector Initial Placement
    const skyTraveler = new SkyTraveler(scene, skyAtmosphere.rimUniforms);
    skyTraveler.setCapeStarCount(capeStarCountRef.current);
    skyTravelerRef.current = skyTraveler;

    // Sky Call wave sweep state (zero per-frame allocations)
    let callWaveActive = false;
    let callWaveAge = 0;
    const CALL_WAVE_DURATION = 1.1;
    const CALL_WAVE_MAX_RADIUS = 17.5;
    const callWaveOrigin = new THREE.Vector3();
    const repliedStructures = new Set<string>();

    const triggerSkyCall = () => {
      if (activeIslandRef.current === null) return;
      proceduralSfx.unlock();
      proceduralSfx.playSkyCall();
      skyTraveler.triggerCall();
      callWaveActive = true;
      callWaveAge = 0;
      callWaveOrigin.copy(physics.position);
      repliedStructures.clear();
    };
    triggerSkyCallRef.current = triggerSkyCall;

    const handleTeleportToIsland = (toIsland: IslandId) => {
      proceduralSfx.unlock();
      proceduralSfx.playWingSpread();
      setNearbyPortal(null);
      callbacksRef.current.onSelectIsland(toIsland);
    };

    const physics = new TravelerPhysics({
      onInteract: (milestoneId) => {
        const found = milestonesRef.current.find((m) => m.id === milestoneId);
        if (found) {
          setSelectedMobileMilestoneId(found.id);
          callbacksRef.current.onSelectMilestone(found);
        }
      },
      onTeleport: handleTeleportToIsland,
      onNearbyPortalChange: (portal) => {
        setNearbyPortal(portal);
      },
      onCall: triggerSkyCall,
    });
    physicsRef.current = physics;

    if (activeIslandRef.current !== null) {
      const id = activeIslandRef.current;
      const topo = ISLAND_TOPOLOGY[id];
      const useLive = travelerLiveState.islandId === id;
      physics.spawnAtUV(
        id,
        useLive ? travelerLiveState.u : topo.spawnUV.u,
        useLive ? travelerLiveState.v : topo.spawnUV.v,
        useLive ? travelerLiveState.tier : topo.spawnUV.tier,
        false,
      );
      skyTraveler.rootGroup.visible = true;
      skyTraveler.setTransform(
        physics.position.x,
        physics.position.y,
        physics.position.z,
        physics.yaw,
      );
      cameraDirector.enterIsland(physics.position, physics.yaw, true);
    } else {
      skyTraveler.rootGroup.visible = false;
      cameraDirector.enterOverview(initialAspect, true);
    }

    // Selective Bloom Post-Processing (EffectComposer + RenderPass + UnrealBloomPass + OutputPass)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    try {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      const renderPass = new RenderPass(scene, camera);
      const bloomWidth = isMobileInit ? Math.max(1, Math.floor(width * 0.5)) : width;
      const bloomHeight = isMobileInit ? Math.max(1, Math.floor(height * 0.5)) : height;
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(bloomWidth, bloomHeight),
        0.28,
        0.45,
        0.88,
      );
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
    } catch {
      composer = null;
      bloomPass = null;
    }

    // Raycaster & pointer interaction
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos: { x: number; y: number } | null = null;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const getInteractiveMeshes = (): THREE.Mesh[] => {
      const handle = worldHandleRef.current;
      if (!handle) return [];
      const currentIsland = activeIslandRef.current;
      if (currentIsland === null) {
        return ISLAND_ORDER.map((id) => handle.islandGroups[id].hitMesh);
      }
      const meshes = handle.milestonePins
        .filter((p) => p.islandId === currentIsland)
        .map((p) => p.hitMesh);
      handle.teleportPortals.forEach((p) => {
        if (p.fromIsland === currentIsland) {
          meshes.push(p.hitMesh);
        }
      });
      if (skyTraveler.rootGroup.visible) {
        meshes.push(skyTraveler.hitMesh);
      }
      return meshes;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      proceduralSfx.unlock();
    };

    const onPointerMove = (e: PointerEvent) => {
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(getInteractiveMeshes(), false);
      setIsHoveringInteractive(hits.length > 0);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      pointerDownPos = null;
      if (dist >= 5) return; // Drag/orbit gesture, ignore click

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(getInteractiveMeshes(), false);
      if (hits.length === 0) return;

      const userData = hits[0].object.userData as {
        islandId?: IslandId;
        milestoneId?: string;
        teleportToIsland?: IslandId;
        isTraveler?: boolean;
      };

      if (userData.isTraveler && activeIslandRef.current !== null) {
        triggerSkyCall();
        return;
      }

      if (activeIslandRef.current !== null && userData.teleportToIsland) {
        handleTeleportToIsland(userData.teleportToIsland);
        return;
      }

      if (activeIslandRef.current === null && userData.islandId) {
        callbacksRef.current.onSelectIsland(userData.islandId);
      } else if (activeIslandRef.current !== null && userData.milestoneId) {
        const found = milestonesRef.current.find((m) => m.id === userData.milestoneId);
        if (found) {
          const struct = worldHandleRef.current?.structures.get(found.id);
          if (struct) {
            physicsRef.current?.setAutoNavTarget(struct.frontPos);
          }
          setSelectedMobileMilestoneId(found.id);
          callbacksRef.current.onSelectMilestone(found);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // ResizeObserver
    let currentWidth = width;
    let currentHeight = height;
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 300);
        const h = Math.max(Math.floor(entry.contentRect.height), 400);
        if (w !== currentWidth || h !== currentHeight) {
          const prevAspect = currentWidth / Math.max(currentHeight, 1);
          const nextAspect = w / h;
          const wasPortrait = prevAspect < 0.85;
          const isPortrait = nextAspect < 0.85;
          const wasMobile = currentWidth < 640;
          const nextIsMobile = window.innerWidth < 640;
          currentWidth = w;
          currentHeight = h;
          setIsMobile(nextIsMobile);

          const overview = computeOverviewCamera(nextAspect);
          baseFovRef.current = overview.fov;
          camera.aspect = nextAspect;
          camera.fov = overview.fov;
          camera.updateProjectionMatrix();
          controls.maxDistance = Math.max(125, overview.distance * 1.35);

          renderer.setSize(w, h);
          composer?.setSize(w, h);
          bloomPass?.setSize(
            nextIsMobile ? Math.max(1, Math.floor(w * 0.5)) : w,
            nextIsMobile ? Math.max(1, Math.floor(h * 0.5)) : h,
          );
          if (activeIslandRef.current === null && (wasPortrait !== isPortrait || wasMobile !== nextIsMobile)) {
            cameraDirector.triggerOverviewResizeFly(nextAspect);
          }
        }
      }
    });
    resizeObserver.observe(container);

    // Animation loop
    let rafId = 0;
    let prevTime = performance.now();
    const startTime = prevTime;
    const projVec = new THREE.Vector3();
    const travelerBirdState: TravelerBirdGuideState = {
      active: false,
      position: physics.position,
      yaw: 0,
      isGliding: false,
    };

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const delta = Math.min((now - prevTime) / 1000, 0.1);
      prevTime = now;
      const elapsed = (now - startTime) / 1000;

      const handle = worldHandleRef.current;
      const currentIsland = activeIslandRef.current;
      const isIslandMode = currentIsland !== null;

      skyTraveler.rootGroup.visible = isIslandMode;
      if (handle && isIslandMode) {
        physics.update(
          delta,
          elapsed,
          camera,
          skyTraveler,
          handle.structures,
          currentIsland,
          handle.teleportPortals,
        );
      }

      cameraDirector.update(delta, {
        travelerPos: physics.position,
        travelerVel: physics.velocity,
        isGliding: physics.isGliding,
        detailOpen: detailOpenRef.current,
        isMobile: currentWidth < 640,
        viewportWidth: currentWidth,
        viewportHeight: currentHeight,
        baseFov: baseFovRef.current,
      });

      if (handle) {
        // Sweep expanding Sky Call wave across structures on the active island
        if (callWaveActive && isIslandMode) {
          callWaveAge += delta;
          const p = Math.min(1, callWaveAge / CALL_WAVE_DURATION);
          const waveRadius = 0.35 + (1 - Math.pow(1 - p, 2.2)) * CALL_WAVE_MAX_RADIUS;
          handle.structures.forEach((struct, milestoneId) => {
            if (repliedStructures.has(milestoneId)) return;
            if (Math.abs(struct.worldPos.y - callWaveOrigin.y) > 14) return;
            const dist = Math.hypot(
              struct.worldPos.x - callWaveOrigin.x,
              struct.worldPos.z - callWaveOrigin.z,
            );
            if (dist <= waveRadius) {
              repliedStructures.add(milestoneId);
              const strength =
                struct.status === 'In Progress'
                  ? 1.15
                  : struct.status === 'Upcoming'
                    ? 0.95
                    : 0.45;
              struct.triggerCallReply(strength);
            }
          });
          if (callWaveAge >= CALL_WAVE_DURATION) {
            callWaveActive = false;
          }
        }

        skyAtmosphere.update(delta, elapsed, scene, {
          hemiLight,
          dirLight,
          rimLight,
        });
        worldEvolution.update(delta, elapsed);
        travelerBirdState.active = isIslandMode;
        travelerBirdState.yaw = physics.yaw;
        travelerBirdState.isGliding = physics.isGliding;
        handle.update(elapsed, delta, travelerBirdState);

        // 60fps Imperative Screen-Space Projection

        ISLAND_ORDER.forEach((id) => {
          const el = islandPinRefs.current[id];
          if (!el) return;
          if (currentIsland !== null) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            return;
          }
          const proj = projectToScreen(
            handle.islandGroups[id].labelAnchor,
            camera,
            currentWidth,
            currentHeight,
            projVec,
          );
          if (!proj.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${proj.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        });

        // "Bạn đang ở đây" beacon pin
        const beaconEl = beaconPinRef.current;
        if (beaconEl) {
          if (currentIsland !== null) {
            beaconEl.style.opacity = '0';
          } else {
            const proj = projectToScreen(
              handle.currentBeaconPos,
              camera,
              currentWidth,
              currentHeight,
              projVec,
            );
            if (!proj.visible) {
              beaconEl.style.opacity = '0';
            } else {
              beaconEl.style.opacity = '1';
              beaconEl.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${(proj.y - 18).toFixed(1)}px, 0) translate(-50%, -100%)`;
            }
          }
        }

        // Graduation beacon pin
        const gradEl = graduationPinRef.current;
        if (gradEl) {
          const showGrad =
            currentIsland === null ||
            (currentIsland === 'ai-frontier' && showLabelsRef.current);
          if (!showGrad) {
            gradEl.style.opacity = '0';
            gradEl.style.pointerEvents = 'none';
          } else {
            const proj = projectToScreen(
              handle.graduationAnchor,
              camera,
              currentWidth,
              currentHeight,
              projVec,
            );
            if (!proj.visible) {
              gradEl.style.opacity = '0';
              gradEl.style.pointerEvents = 'none';
            } else {
              gradEl.style.opacity = '1';
              gradEl.style.pointerEvents = 'auto';
              gradEl.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${proj.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
            }
          }
        }

        // Active island milestone pins with lightweight screen-space de-overlap pass
        const placedBoxes: Array<{ x: number; y: number }> = [];
        const isMobileFrame = currentWidth < 640;
        const minPinY = isMobileFrame ? 68 : 48;
        const maxPinY = Math.max(minPinY, currentHeight - (isMobileFrame ? 76 : 32));
        const overlapX = isMobileFrame ? 44 : 140;
        const overlapY = isMobileFrame ? 24 : 28;
        const overlapsPlaced = (cx: number, cy: number) =>
          placedBoxes.some((box) => Math.abs(cx - box.x) < overlapX && Math.abs(cy - box.y) < overlapY);

        handle.milestonePins.forEach((pin) => {
          const el = milestonePinRefs.current[pin.id];
          if (!el) return;
          if (currentIsland !== pin.islandId || !showLabelsRef.current) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            return;
          }
          const proj = projectToScreen(
            pin.worldPos,
            camera,
            currentWidth,
            currentHeight,
            projVec,
          );
          if (!proj.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            let py = THREE.MathUtils.clamp(proj.y, minPinY, maxPinY);
            if (overlapsPlaced(proj.x, py)) {
              for (let step = 1; step <= 6; step += 1) {
                const offset = step * 30;
                const upCandidate = THREE.MathUtils.clamp(py - offset, minPinY, maxPinY);
                if (!overlapsPlaced(proj.x, upCandidate)) {
                  py = upCandidate;
                  break;
                }
                const downCandidate = THREE.MathUtils.clamp(py + offset, minPinY, maxPinY);
                if (!overlapsPlaced(proj.x, downCandidate)) {
                  py = downCandidate;
                  break;
                }
              }
            }
            placedBoxes.push({ x: proj.x, y: py });
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        });

        // Active island teleport portal pills
        handle.teleportPortals.forEach((portal) => {
          const el = portalPinRefs.current[portal.id];
          if (!el) return;
          if (currentIsland !== portal.fromIsland || !showLabelsRef.current) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            return;
          }
          const proj = projectToScreen(
            portal.labelPos,
            camera,
            currentWidth,
            currentHeight,
            projVec,
          );
          if (!proj.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            const py = THREE.MathUtils.clamp(proj.y, minPinY, maxPinY);
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        });
      }

      if (composer) {
        try {
          composer.render();
        } catch {
          renderer.render(scene, camera);
        }
      } else {
        renderer.render(scene, camera);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (rafId === 0) {
        prevTime = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    if (!document.hidden) {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resizeObserver.disconnect();
      cameraDirector.dispose();
      cameraDirectorRef.current = null;
      physics.dispose();
      physicsRef.current = null;
      skyTraveler.dispose();
      skyTravelerRef.current = null;
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      worldEvolutionRef.current?.dispose();
      worldEvolutionRef.current = null;
      worldHandleRef.current?.dispose();
      worldHandleRef.current = null;
      skyAtmosphereRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      composer?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [webglUnavailable]);

  // Sync sky time preset changes without rebuilding the WebGL scene
  useEffect(() => {
    skyPresetRef.current = skyPreset;
    skyAtmosphereRef.current?.setPreset(skyPreset);
  }, [skyPreset]);

  // Sync Bình Minh 2029 preview toggle without rebuilding the WebGL scene
  useEffect(() => {
    dawnPreviewRef.current = dawnPreview;
    worldEvolutionRef.current?.setDawnPreview(dawnPreview);
  }, [dawnPreview]);

  // Rebuild 3D milestone pins & beacon when milestones change without destroying the WebGL context
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !worldHandleRef.current) return;
    const isMobileCurrent = window.innerWidth < 640;
    worldHandleRef.current.dispose();
    const nextHandle = buildDioramaWorld(scene, milestones, {
      isMobile: isMobileCurrent,
      birdCount: isMobileCurrent ? 30 : 75,
      skyAtmosphere: skyAtmosphereRef.current ?? undefined,
    });
    worldHandleRef.current = nextHandle;
    setTeleportPortals(nextHandle.teleportPortals);
    worldEvolutionRef.current?.setMilestones(
      milestones,
      nextHandle.structures,
      nextHandle,
    );
  }, [milestones]);

  if (webglUnavailable) {
    return <>{fallbackContent}</>;
  }

  const activeIslandInfo = activeIslandId ? WORLD_ISLANDS[activeIslandId] : null;
  const activeSummary = activeIslandId ? islandSummaries[activeIslandId] : null;
  const zenOverlayClass = zenMode
    ? 'opacity-0 pointer-events-none [&_*]:pointer-events-none transition-opacity duration-300'
    : 'opacity-100 transition-opacity duration-300';

  const skyPresetSwitcher = (
    <div
      role="group"
      aria-label={VI.worldMap.skyPresetAria}
      className="inline-flex items-center rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/95 p-0.5 shadow-sm backdrop-blur-md"
    >
      {SKY_PRESET_OPTIONS.map(({ id, label, Icon }) => {
        const active = skyPreset === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setSkyPreset(id)}
            aria-pressed={active}
            title={label}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
              active
                ? 'bg-[#426B62] text-white shadow-xs'
                : 'text-[#516B64] hover:text-[#233834]'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden md:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );

  const isGraduated = graduationMilestone?.status === 'Completed';
  const dawnPreviewButton = !isGraduated ? (
    <button
      type="button"
      onClick={() => {
        proceduralSfx.unlock();
        setDawnPreview((prev) => !prev);
      }}
      aria-pressed={dawnPreview}
      title={dawnPreview ? VI.dioramaControls.exitPreviewDawn : VI.dioramaControls.previewDawn}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-md transition-colors ${
        dawnPreview
          ? 'border-[#FFE89E] bg-[#FFF4D2] text-[#5C4418] hover:bg-[#FFEEC0]'
          : 'border-[#B8D4C3] bg-[#F6FAF5]/95 text-[#233834] hover:bg-white'
      }`}
    >
      <Sparkles className={`h-3.5 w-3.5 shrink-0 ${dawnPreview ? 'text-[#B57C1E]' : 'text-[#426B62]'}`} />
      <span>{dawnPreview ? VI.dioramaControls.exitPreviewDawn : VI.dioramaControls.previewDawn}</span>
    </button>
  ) : null;

  const zenModeButton = (
    <button
      type="button"
      onClick={() => setZenMode((prev) => !prev)}
      title={zenMode ? VI.worldMap.exitZenMode : VI.worldMap.zenMode}
      aria-label={zenMode ? VI.worldMap.exitZenMode : VI.worldMap.zenMode}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/95 px-2.5 py-1.5 text-xs font-semibold text-[#233834] shadow-sm backdrop-blur-md transition-colors hover:bg-white"
    >
      <Maximize2 className="h-3.5 w-3.5 text-[#426B62]" />
      <span className="hidden lg:inline">{VI.worldMap.zenMode}</span>
    </button>
  );

  return (
    <section
      aria-label={VI.worldMap.dioramaViewAria}
      className="mx-auto max-w-7xl px-3 pt-4 sm:px-6 lg:px-8"
    >
      <div className="relative h-[70vh] min-h-[480px] max-h-[780px] w-full overflow-hidden rounded-3xl border border-[#D6BCC4] bg-[#EBD3CC] shadow-[0_14px_40px_rgba(34,27,44,0.14)]">
        {/* Three.js WebGL Mount */}
        <div
          ref={containerRef}
          className={`h-full w-full ${isHoveringInteractive ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
        />

        {/* Subtle Zen Mode Cinematic Letterbox */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 z-30 h-6 bg-[#181220]/70 transition-transform duration-500 ease-out ${
            zenMode ? 'translate-y-0' : '-translate-y-full'
          }`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-30 h-6 bg-[#181220]/70 transition-transform duration-500 ease-out ${
            zenMode ? 'translate-y-0' : 'translate-y-full'
          }`}
        />

        {/* World Mode Top Bar */}
        {activeIslandId === null && (
          <>
            <div
              className={`pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-end gap-2 sm:inset-x-4 sm:top-4 sm:justify-between ${zenOverlayClass}`}
            >
              <div className="pointer-events-auto hidden items-center gap-2 rounded-full border border-[#B8D4C3]/90 bg-[#F6FAF5]/90 px-3.5 py-1.5 text-xs font-medium text-[#426B62] shadow-sm backdrop-blur-md xl:inline-flex">
                <Compass className="h-3.5 w-3.5 shrink-0 text-[#729F91]" />
                <span>{VI.worldMap.dioramaHint}</span>
              </div>
              <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
                {dawnPreviewButton}
                {skyPresetSwitcher}
                {zenModeButton}
                {modeToggle && <div className="shrink-0">{modeToggle}</div>}
              </div>
            </div>
            {/* Mobile Quick Island Bar */}
            <nav
              aria-label={VI.worldMap.quickIslandBarAria}
              className={`pointer-events-auto absolute inset-x-3 bottom-2.5 z-20 flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#F6DDD0]/35 bg-[#221B2C]/85 p-1.5 shadow-lg backdrop-blur-md sm:hidden ${zenOverlayClass}`}
            >
              {ISLAND_ORDER.map((id) => {
                const info = WORLD_ISLANDS[id];
                const summary = islandSummaries[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectIsland(id)}
                    aria-label={VI.worldMap.islandAria(
                      info.label,
                      summary.completedCount,
                      summary.totalCount,
                      summary.percentage,
                    )}
                    className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#F6DDD0]/25 bg-[#2B2238]/90 px-2.5 py-1.5 text-left text-[#FFF8F0] transition-colors active:border-[#FFE89E]"
                  >
                    <span className="whitespace-nowrap text-[11px] font-semibold text-[#FFF8F0]">
                      {info.label}
                    </span>
                    <span className="rounded-full bg-[#F6DDD0]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FFE89E]">
                      {summary.completedCount}/{summary.totalCount}
                    </span>
                  </button>
                );
              })}
            </nav>
          </>
        )}

        {/* Island Mode Top HUD */}
        {activeIslandId !== null && activeIslandInfo && activeSummary && (
          <div
            className={`pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-4 sm:top-4 ${zenOverlayClass}`}
          >
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-2xl border border-[#B8D4C3] bg-[#F6FAF5]/92 px-3 py-2 shadow-md backdrop-blur-md">
              <button
                type="button"
                onClick={() => onSelectIsland(null)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#233834] transition-colors hover:bg-[#EAF2E8]"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#426B62]" />
                <span>{VI.islandExplorer.returnToMap}</span>
              </button>

              <div className="hidden h-4 w-px bg-[#B8D4C3] sm:block" />

              <div className="flex items-center gap-2 px-1">
                <span className="font-serif-journal text-sm font-bold text-[#233834]">
                  {activeIslandInfo.label}
                </span>
                <span className="rounded-full bg-[#DCE9DD] px-2 py-0.5 text-[11px] font-semibold text-[#426B62]">
                  {activeSummary.completedCount}/{activeSummary.totalCount}{' '}
                  {VI.islandExplorer.doneSuffix}
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowLabels((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/92 px-3 py-2 text-xs font-semibold text-[#233834] shadow-sm backdrop-blur-md transition-colors hover:bg-white"
              >
                {showLabels ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-[#516B64]" />
                    <span>{VI.islandExplorer.hideLabels}</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5 text-[#426B62]" />
                    <span>{VI.islandExplorer.showLabels}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onAddMilestone(activeIslandId)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#426B62] px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#355850]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{VI.islandExplorer.addMilestone}</span>
              </button>

              {dawnPreviewButton}
              {skyPresetSwitcher}
              {zenModeButton}
              {modeToggle}
            </div>
          </div>
        )}

        {/* Island Mode Traveler Controls (Mobile Joystick/Jump + Desktop Keyboard Hint & [E] Prompt) */}
        {activeIslandId !== null && (
          <div className={zenOverlayClass}>
            <MobileControls
              nearbyMilestone={nearbyMilestone}
              nearbyPortal={effectiveNearbyPortal}
              onInteract={(milestone) => {
                setSelectedMobileMilestoneId(milestone.id);
                onSelectMilestone(milestone);
              }}
              onTeleport={(toIsland) => {
                proceduralSfx.unlock();
                proceduralSfx.playWingSpread();
                setNearbyPortal(null);
                onSelectIsland(toIsland);
              }}
              onCall={() => triggerSkyCallRef.current()}
            />
          </div>
        )}

        {/* Mobile Island Milestone Stepper Bar */}
        {activeIslandId !== null && focusedMilestone && activeIslandMilestones.length > 0 && (
          <nav
            aria-label={VI.islandExplorer.stepperAria}
            className={`pointer-events-auto absolute inset-x-3 bottom-2.5 z-20 flex items-center justify-between gap-1.5 rounded-2xl border border-[#F6DDD0]/35 bg-[#221B2C]/90 p-1.5 text-[#FFF8F0] shadow-lg backdrop-blur-md sm:hidden ${zenOverlayClass}`}
          >
            <button
              type="button"
              onClick={() => {
                const prevIdx =
                  (focusedIndex - 1 + activeIslandMilestones.length) %
                  activeIslandMilestones.length;
                setSelectedMobileMilestoneId(activeIslandMilestones[prevIdx].id);
              }}
              className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-xl border border-[#F6DDD0]/25 bg-[#2B2238] px-2 py-1.5 text-[11px] font-semibold text-[#FFF8F0] active:border-[#FFE89E]"
            >
              <ChevronLeft className="h-3.5 w-3.5 text-[#FFE89E]" />
              <span>{VI.islandExplorer.prevMilestone}</span>
            </button>

            <div className="min-w-0 flex-1 px-1 text-center">
              <p className="truncate text-[11px] font-semibold text-[#FFF8F0]">
                <span className="font-bold text-[#FFE89E]">
                  {String(focusedIndex + 1).padStart(2, '0')}/
                  {String(activeIslandMilestones.length).padStart(2, '0')}
                </span>
                {' · '}
                {focusedMilestone.shortLabel ?? focusedMilestone.title}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                const nextIdx = (focusedIndex + 1) % activeIslandMilestones.length;
                setSelectedMobileMilestoneId(activeIslandMilestones[nextIdx].id);
              }}
              className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-xl border border-[#F6DDD0]/25 bg-[#2B2238] px-2 py-1.5 text-[11px] font-semibold text-[#FFF8F0] active:border-[#FFE89E]"
            >
              <span>{VI.islandExplorer.nextMilestone}</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#FFE89E]" />
            </button>

            <button
              type="button"
              onClick={() => onSelectMilestone(focusedMilestone)}
              className="shrink-0 cursor-pointer rounded-xl bg-[#426B62] px-2.5 py-1.5 text-[11px] font-semibold text-white active:bg-[#355850]"
            >
              {VI.islandExplorer.milestoneDetails}
            </button>
          </nav>
        )}

        {/* Screen-Space Projected HTML Overlay Layer */}
        <div
          className={`pointer-events-none absolute inset-0 z-10 overflow-hidden ${zenOverlayClass}`}
        >
          {/* 4 Island Pills (World Mode) */}
          {ISLAND_ORDER.map((id) => {
            const info = WORLD_ISLANDS[id];
            const summary = islandSummaries[id];
            return (
              <button
                key={id}
                ref={(el) => {
                  islandPinRefs.current[id] = el;
                }}
                type="button"
                onClick={() => onSelectIsland(id)}
                aria-label={VI.worldMap.islandAria(
                  info.label,
                  summary.completedCount,
                  summary.totalCount,
                  summary.percentage,
                )}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className="absolute left-0 top-0 cursor-pointer rounded-2xl border border-[#F6DDD0]/35 bg-[#221B2C]/85 px-3 py-1.5 text-left text-[#FFF8F0] shadow-lg backdrop-blur-md transition-colors hover:border-[#FFE89E]/70 hover:bg-[#2B2238]/95"
              >
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <span className="font-serif-journal text-xs font-bold text-[#FFF8F0] sm:text-sm">
                    {info.label}
                  </span>
                  <span className="rounded-full bg-[#F6DDD0]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FFE89E]">
                    {summary.completedCount}/{summary.totalCount}
                  </span>
                </div>
              </button>
            );
          })}

          {/* "Bạn đang ở đây" Beacon Pin */}
          <div
            ref={beaconPinRef}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full border border-[#FFE89E]/60 bg-[#221B2C]/85 px-2.5 py-1 text-[11px] font-bold text-[#FFE89E] shadow-lg backdrop-blur-md"
          >
            {VI.worldMap.youAreHere}
          </div>

          {/* Graduation Summit Pin */}
          <button
            ref={graduationPinRef}
            type="button"
            onClick={() => {
              if (graduationMilestone) {
                onSelectMilestone(graduationMilestone);
              } else {
                onSelectIsland('ai-frontier');
              }
            }}
            aria-label={VI.worldMap.graduationAria}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="absolute left-0 top-0 cursor-pointer whitespace-nowrap rounded-full border border-[#F6DDD0]/45 bg-[#221B2C]/85 px-2.5 py-1 text-[11px] font-bold text-[#FFF8F0] shadow-lg backdrop-blur-md transition-colors hover:border-[#FFE89E]/80 hover:bg-[#2B2238]/95"
          >
            {VI.worldMap.graduationPill}
          </button>

          {/* Active Island Milestone Pins */}
          {activeIslandMilestones.map((m, idx) => {
            const dotClass =
              m.status === 'Completed'
                ? 'bg-[#8EA24A]'
                : m.status === 'In Progress'
                  ? 'bg-[#FFE89E] ring-2 ring-[#F6DDD0]/50'
                  : 'bg-[#C9BFC9]/70';
            const isFocusedOnMobile = isMobile && focusedMilestone?.id === m.id;
            const showCompactMarker = isMobile && !isFocusedOnMobile;

            return (
              <button
                key={m.id}
                ref={(el) => {
                  milestonePinRefs.current[m.id] = el;
                }}
                type="button"
                onClick={() => {
                  const struct = worldHandleRef.current?.structures.get(m.id);
                  if (struct) {
                    physicsRef.current?.setAutoNavTarget(struct.frontPos);
                  }
                  if (showCompactMarker) {
                    setSelectedMobileMilestoneId(m.id);
                  } else {
                    onSelectMilestone(m);
                  }
                }}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className={`absolute left-0 top-0 cursor-pointer text-left text-[#FFF8F0] shadow-md backdrop-blur-md transition-colors ${
                  showCompactMarker
                    ? 'rounded-full border border-[#F6DDD0]/40 bg-[#221B2C]/85 px-1.5 py-0.5'
                    : isFocusedOnMobile
                      ? 'max-w-[200px] rounded-xl border border-[#FFE89E] bg-[#2B2238]/95 px-2.5 py-1'
                      : 'max-w-[190px] rounded-xl border border-[#F6DDD0]/35 bg-[#221B2C]/85 px-2.5 py-1 hover:border-[#FFE89E]/75 hover:bg-[#2B2238]/95'
                }`}
              >
                {showCompactMarker ? (
                  <div className="flex items-center gap-1">
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
                    <span className="text-[10px] font-bold text-[#FFF8F0]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                    <span className="truncate text-[11px] font-semibold text-[#FFF8F0]">
                      {m.shortLabel ?? m.title}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
          {/* Active Island Teleport Portal Pills */}
          {teleportPortals.map((portal) => {
            const targetLabel = WORLD_ISLANDS[portal.toIsland].label;
            const isNearby = effectiveNearbyPortal?.id === portal.id;
            return (
              <button
                key={portal.id}
                ref={(el) => {
                  portalPinRefs.current[portal.id] = el;
                }}
                type="button"
                onClick={() => {
                  proceduralSfx.unlock();
                  proceduralSfx.playWingSpread();
                  setNearbyPortal(null);
                  onSelectIsland(portal.toIsland);
                }}
                style={{ opacity: 0, willChange: 'transform, opacity' }}
                className={`absolute left-0 top-0 cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold shadow-md backdrop-blur-md transition-colors ${
                  isNearby
                    ? 'border-[#6EE7B7] bg-[#1D322E]/95 text-[#6EE7B7]'
                    : 'border-[#6EE7B7]/45 bg-[#1D322E]/82 text-[#EAF2E8] hover:border-[#6EE7B7] hover:bg-[#1D322E]/95'
                }`}
              >
                <span className="inline-flex items-center gap-1">
                  <Compass className="h-3 w-3 shrink-0 text-[#6EE7B7]" />
                  <span>
                    {VI.dioramaControls.portalPrefix} {targetLabel}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
