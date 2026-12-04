import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Film,
  Hand,
  Heart,
  Maximize2,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SkyPresetSwitcher } from '../components/SkyPresetSwitcher';
import { INITIAL_STRUCTURE_ANCHORS } from '../data/structureRegistry';
import { WORLD_ISLANDS } from '../data/worldGeometry';
import { VI } from '../i18n/vi';
import { useSkyPreset, type SkyTimePreset } from '../store/skyPresetStore';
import type { IslandId, Milestone } from '../types/journey';
import {
  calculateIslandProgress,
  compareMilestonesChronologically,
  formatDateRange,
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
import { SkyAtmosphere } from './SkyAtmosphere';
import {
  CameraDirector,
  computeOverviewCamera,
  type TimeLapseStop,
  WORLD_OVERVIEW_TARGET,
} from './CameraDirector';
import { MobileControls } from './MobileControls';
import { SkyTraveler, type TravelerEmote } from './SkyTraveler';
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
const REGISTRY_ORDER_IDS = Object.keys(INITIAL_STRUCTURE_ANCHORS);
const REGISTRY_ORDER_INDEX = new Map<string, number>(
  REGISTRY_ORDER_IDS.map((id, idx) => [id, idx]),
);

interface TimeLapseCaptionStop {
  id: string;
  title: string;
  dateLabel: string;
  isPreview: boolean;
}

function formatTimeLapseCompletionDate(milestone: Milestone): string {
  if (milestone.completedAt) {
    const parsed = new Date(milestone.completedAt);
    if (!Number.isNaN(parsed.getTime())) {
      const dd = String(parsed.getDate()).padStart(2, '0');
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const yyyy = parsed.getFullYear();
      return `${VI.worldMap.timeLapseCompletedPrefix} ${dd}/${mm}/${yyyy}`;
    }
  }
  const fallback =
    milestone.dateDisplay?.trim() ||
    formatDateRange(
      milestone.date,
      milestone.endDate,
      milestone.datePrecision,
      milestone.endDatePrecision,
    );
  return `${VI.worldMap.timeLapseCompletedPrefix} ${fallback}`;
}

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
  const [skyPreset] = useSkyPreset();
  const [dawnPreview, setDawnPreview] = useState(false);
  const [timeLapseTour, setTimeLapseTour] = useState<{
    active: boolean;
    stopIndex: number;
    stops: TimeLapseCaptionStop[];
  }>({ active: false, stopIndex: 0, stops: [] });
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
  const [sceneMenuState, setSceneMenuState] = useState<{ key: string; open: boolean }>({
    key: 'world',
    open: false,
  });
  const sceneContextKey = activeIslandId ?? 'world';
  const sceneMenuOpen = sceneMenuState.open && sceneMenuState.key === sceneContextKey;
  const setSceneMenuOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setSceneMenuState((prev) => {
        const currentOpen = prev.open && prev.key === sceneContextKey;
        const resolved = typeof next === 'function' ? next(currentOpen) : next;
        return { key: sceneContextKey, open: resolved };
      });
    },
    [sceneContextKey],
  );
  const [starCountState, setStarCountState] = useState<{
    islandId: IslandId | null;
    collected: number;
    total: number;
  }>({
    islandId: null,
    collected: 0,
    total: 4,
  });
  const starCount =
    activeIslandId !== null && starCountState.islandId === activeIslandId
      ? starCountState
      : { collected: 0, total: 4 };
  const [activeEmoteState, setActiveEmoteState] = useState<{
    islandId: IslandId | null;
    emote: TravelerEmote | null;
  }>({
    islandId: null,
    emote: null,
  });
  const activeEmote =
    activeIslandId !== null && activeEmoteState.islandId === activeIslandId
      ? activeEmoteState.emote
      : null;
  const [photoToastVisible, setPhotoToastVisible] = useState(false);
  const emoteTimerRef = useRef<number | null>(null);
  const photoToastTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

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
  const portalFlashRef = useRef<HTMLDivElement | null>(null);

  // Preallocated portal teleport cinematic state (zero per-frame GC)
  const teleportStateRef = useRef({
    active: false,
    phase: 'ENTERING' as 'ENTERING' | 'EMERGING',
    elapsed: 0,
    fromIsland: 'foundation' as IslandId,
    toIsland: 'cloud' as IslandId,
    sourcePortal: null as TeleportPortal | null,
    destPortal: null as TeleportPortal | null,
    startPos: new THREE.Vector3(),
    destSpawnPos: new THREE.Vector3(),
    destYaw: 0,
    tmpPos: new THREE.Vector3(),
    flashTriggered: false,
  });
  const skipNextIslandEnterRef = useRef<IslandId | null>(null);
  const startPortalTeleportRef = useRef<(toIsland: IslandId) => void>(() => {});
  const stopTimeLapseRef = useRef<() => void>(() => {});
  const toggleTimeLapseRef = useRef<() => void>(() => {});
  const timeLapseActiveRef = useRef<boolean>(false);

  // Latest props in refs for event listeners & RAF loop
  const activeIslandRef = useRef<IslandId | null>(activeIslandId);
  const prevActiveIslandRef = useRef<IslandId | null>(activeIslandId);
  const detailOpenRef = useRef<boolean>(detailOpen);
  const showLabelsRef = useRef<boolean>(showLabels);
  const milestonesRef = useRef<Milestone[]>(milestones);
  const callbacksRef = useRef({ onSelectIsland, onSelectMilestone });
  const worldHandleRef = useRef<DioramaWorldHandle | null>(null);
  const worldEvolutionRef = useRef<WorldEvolutionController | null>(null);
  const skyAtmosphereRef = useRef<SkyAtmosphere | null>(null);
  const skyPresetRef = useRef<SkyTimePreset>(skyPreset);
  const dawnPreviewRef = useRef<boolean>(dawnPreview);
  const zenModeRef = useRef<boolean>(zenMode);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const skyTravelerRef = useRef<SkyTraveler | null>(null);
  const physicsRef = useRef<TravelerPhysics | null>(null);
  const cameraDirectorRef = useRef<CameraDirector | null>(null);
  const triggerSkyCallRef = useRef<() => void>(() => {});
  const triggerEmoteRef = useRef<(emote: TravelerEmote) => void>(() => {});
  const focusedMilestoneIdRef = useRef<string | null>(null);
  const baseFovRef = useRef<number>(42);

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

  useEffect(() => {
    timeLapseActiveRef.current = timeLapseTour.active;
  }, [timeLapseTour.active]);

  const handleTriggerEmote = useCallback((emote: TravelerEmote) => {
    const islandId = activeIslandRef.current;
    if (islandId === null) return;
    const traveler = skyTravelerRef.current;
    if (!traveler) return;
    if (emoteTimerRef.current !== null) {
      window.clearTimeout(emoteTimerRef.current);
      emoteTimerRef.current = null;
    }
    const result = traveler.triggerEmote(emote);
    setActiveEmoteState({ islandId, emote: result });
    if (result !== null) {
      proceduralSfx.unlock();
      const idx = emote === 'wave' ? 0 : emote === 'sit' ? 1 : emote === 'spin' ? 2 : 3;
      proceduralSfx.playEmoteChime(idx);
      if (result !== 'sit') {
        const dur = result === 'wave' ? 1700 : result === 'spin' ? 1400 : 1800;
        emoteTimerRef.current = window.setTimeout(() => {
          setActiveEmoteState((prev) =>
            prev.islandId === islandId && prev.emote === result
              ? { islandId, emote: null }
              : prev,
          );
        }, dur);
      }
    }
  }, []);

  useEffect(() => {
    triggerEmoteRef.current = handleTriggerEmote;
  }, [handleTriggerEmote]);

  const capturePhotoSnapshot = useCallback(() => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const composer = composerRef.current;
    if (!renderer || !scene || !camera) return;

    // Render synchronously right before reading backbuffer so pixels are fresh
    if (composer) {
      try {
        composer.render();
      } catch {
        renderer.render(scene, camera);
      }
    } else {
      renderer.render(scene, camera);
    }

    const srcCanvas = renderer.domElement;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = srcCanvas.width;
    tempCanvas.height = srcCanvas.height;
    const ctx = tempCanvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(srcCanvas, 0, 0);

      const currentIsland = activeIslandRef.current;
      const locationLabel = currentIsland
        ? WORLD_ISLANDS[currentIsland].label
        : VI.worldMap.worldOverviewName;
      const resolvedPreset = skyAtmosphereRef.current?.getResolvedPreset() ?? 'sunset';
      const timeLabel = VI.worldMap.skyPresets[resolvedPreset];
      const caption = `${VI.brand.title} · ${locationLabel} · ${timeLabel}`;

      const fontSize = Math.max(14, Math.round(tempCanvas.width * 0.013));
      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
      const textWidth = ctx.measureText(caption).width;
      const padX = Math.round(fontSize * 0.9);
      const padY = Math.round(fontSize * 0.55);
      const margin = Math.round(fontSize * 1.15);
      const boxW = textWidth + padX * 2;
      const boxH = fontSize + padY * 1.8;
      const boxX = tempCanvas.width - boxW - margin;
      const boxY = tempCanvas.height - boxH - margin;

      ctx.fillStyle = 'rgba(24, 18, 32, 0.62)';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, Math.round(boxH * 0.45));
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 232, 158, 0.45)';
      ctx.lineWidth = Math.max(1, Math.round(fontSize * 0.08));
      ctx.stroke();

      ctx.fillStyle = '#FFF8E7';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption, boxX + padX, boxY + boxH * 0.52);
    }

    const dataUrl = tempCanvas.toDataURL('image/png');
    tempCanvas.width = 0;
    tempCanvas.height = 0;

    const slug = activeIslandRef.current ?? 'toan-canh';
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `hanh-trinh-2029-${slug}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();

    proceduralSfx.unlock();
    proceduralSfx.playPhotoShutter();

    if (portalFlashRef.current) {
      portalFlashRef.current.style.opacity = '0.62';
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        if (portalFlashRef.current) {
          portalFlashRef.current.style.opacity = '0';
        }
      }, 150);
    }

    if (!zenModeRef.current) {
      setPhotoToastVisible(true);
      if (photoToastTimerRef.current !== null) {
        window.clearTimeout(photoToastTimerRef.current);
      }
      photoToastTimerRef.current = window.setTimeout(() => {
        setPhotoToastVisible(false);
      }, 2200);
    }
  }, []);

  // Keyboard shortcuts: 'H' toggles Zen Mode, 'P' captures Photo Snapshot, 'Esc' exits Time-Lapse or Zen Mode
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
        setSceneMenuOpen(false);
        const nextZen = !zenModeRef.current;
        if (onZenModeChange) {
          onZenModeChange(nextZen);
        } else {
          setInternalZenMode(nextZen);
        }
      } else if (e.code === 'KeyP' && !e.repeat) {
        if (detailOpenRef.current) return;
        e.preventDefault();
        capturePhotoSnapshot();
      } else if (e.key === 'Escape') {
        if (timeLapseActiveRef.current && !detailOpenRef.current) {
          e.preventDefault();
          stopTimeLapseRef.current();
          return;
        }
        if (zenModeRef.current) {
          e.preventDefault();
          if (onZenModeChange) {
            onZenModeChange(false);
          } else {
            setInternalZenMode(false);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onZenModeChange, setSceneMenuOpen, capturePhotoSnapshot]);

  useEffect(() => {
    milestonesRef.current = milestones;
  }, [milestones]);

  useEffect(() => {
    callbacksRef.current = { onSelectIsland, onSelectMilestone };
  }, [onSelectIsland, onSelectMilestone]);

  useEffect(() => {
    return () => {
      if (emoteTimerRef.current !== null) window.clearTimeout(emoteTimerRef.current);
      if (photoToastTimerRef.current !== null) window.clearTimeout(photoToastTimerRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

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

  useEffect(() => {
    focusedMilestoneIdRef.current = focusedMilestone?.id ?? null;
  }, [focusedMilestone]);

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

    if (timeLapseActiveRef.current) {
      stopTimeLapseRef.current();
    }
    traveler.cancelEmote();

    if (activeIslandId === null) {
      teleportStateRef.current.active = false;
      traveler.rootGroup.scale.setScalar(1);
      physics.setInputPaused(false);
      if (portalFlashRef.current) {
        portalFlashRef.current.style.opacity = '0';
      }
      traveler.rootGroup.visible = false;
      emitNearbyMilestone(null);
      const w = containerRef.current?.clientWidth ?? window.innerWidth;
      const h = containerRef.current?.clientHeight ?? window.innerHeight;
      const aspect = w / Math.max(h, 1);
      const overview = computeOverviewCamera(aspect);
      baseFovRef.current = overview.fov;
      director.enterOverview(aspect, false);
    } else if (skipNextIslandEnterRef.current === activeIslandId) {
      skipNextIslandEnterRef.current = null;
      traveler.rootGroup.visible = true;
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
      traveler.rootGroup.scale.setScalar(1);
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
    const teleportState = teleportStateRef.current;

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
    rendererRef.current = renderer;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(DIORAMA_PALETTE.skyHorizon);
    scene.fog = new THREE.FogExp2(DIORAMA_PALETTE.fog, 0.0038);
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
      0.85,
    );
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(DIORAMA_PALETTE.sunLight, 2.45);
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

    const rimLight = new THREE.DirectionalLight(DIORAMA_PALETTE.rimLight, 1.05);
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
      const fromIsland = activeIslandRef.current;
      const handle = worldHandleRef.current;
      const ts = teleportStateRef.current;
      if (
        !handle ||
        fromIsland === null ||
        fromIsland === toIsland ||
        ts.active ||
        timeLapseActiveRef.current
      ) {
        return;
      }

      const sourcePortal =
        handle.teleportPortals.find(
          (p) => p.fromIsland === fromIsland && p.toIsland === toIsland,
        ) ??
        handle.teleportPortals.find((p) => p.fromIsland === fromIsland) ??
        null;

      if (!sourcePortal) {
        proceduralSfx.unlock();
        proceduralSfx.playPortalTeleport();
        setNearbyPortal(null);
        callbacksRef.current.onSelectIsland(toIsland);
        return;
      }

      const destPortal =
        handle.teleportPortals.find(
          (p) => p.fromIsland === toIsland && p.toIsland === fromIsland,
        ) ??
        handle.teleportPortals.find((p) => p.fromIsland === toIsland) ??
        null;

      proceduralSfx.unlock();
      proceduralSfx.playPortalTeleport();
      setNearbyPortal(null);
      emitNearbyMilestone(null);
      physics.setInputPaused(true);

      ts.active = true;
      ts.phase = 'ENTERING';
      ts.elapsed = 0;
      ts.fromIsland = fromIsland;
      ts.toIsland = toIsland;
      ts.sourcePortal = sourcePortal;
      ts.destPortal = destPortal;
      ts.startPos.copy(physics.position);
      ts.flashTriggered = false;

      if (destPortal) {
        ts.destSpawnPos.copy(destPortal.frontPos);
        ts.destYaw = Math.atan2(
          destPortal.frontPos.x - destPortal.worldPos.x,
          destPortal.frontPos.z - destPortal.worldPos.z,
        );
      } else {
        const destTopo = ISLAND_TOPOLOGY[toIsland];
        ts.destSpawnPos.set(
          destTopo.center3D.x + destTopo.spawnUV.u * destTopo.radius3D,
          destTopo.center3D.y + 1.5,
          destTopo.center3D.z + destTopo.spawnUV.v * destTopo.radius3D,
        );
        ts.destYaw = 0;
      }

      skyTraveler.emitPortalRing(
        sourcePortal.worldPos.x,
        sourcePortal.worldPos.y + 0.05,
        sourcePortal.worldPos.z,
      );
    };
    startPortalTeleportRef.current = handleTeleportToIsland;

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
      onEmote: (emote) => {
        triggerEmoteRef.current(emote);
      },
      onEmoteCancel: () => {
        setActiveEmoteState({ islandId: activeIslandRef.current, emote: null });
      },
      onStarCountChange: (collected, total) => {
        setStarCountState({ islandId: activeIslandRef.current, collected, total });
      },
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
        0.34,
        0.55,
        0.80,
      );
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
    } catch {
      composer = null;
      bloomPass = null;
    }
    composerRef.current = composer;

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
      const ts = teleportStateRef.current;
      const isTimeLapse = timeLapseActiveRef.current;

      skyTraveler.rootGroup.visible = isIslandMode || ts.active;

      if (ts.active) {
        ts.elapsed += delta;
        if (ts.phase === 'ENTERING') {
          const p = Math.min(1, ts.elapsed / 0.35);
          const ease = p * p;
          const targetX = ts.sourcePortal ? ts.sourcePortal.worldPos.x : ts.startPos.x;
          const targetY = ts.sourcePortal ? ts.sourcePortal.worldPos.y + 0.55 : ts.startPos.y + 0.55;
          const targetZ = ts.sourcePortal ? ts.sourcePortal.worldPos.z : ts.startPos.z;
          ts.tmpPos.set(
            THREE.MathUtils.lerp(ts.startPos.x, targetX, ease),
            THREE.MathUtils.lerp(ts.startPos.y, targetY, ease),
            THREE.MathUtils.lerp(ts.startPos.z, targetZ, ease),
          );
          const scale = Math.max(0.02, 1 - ease * 0.96);
          skyTraveler.setTransform(
            ts.tmpPos.x,
            ts.tmpPos.y,
            ts.tmpPos.z,
            physics.yaw + ease * Math.PI * 1.35,
          );
          skyTraveler.rootGroup.scale.setScalar(scale);
          ts.sourcePortal?.setGlow(1.0 + Math.sin(p * Math.PI) * 1.2);
          skyTraveler.update(delta, elapsed, 0, false);

          if (p >= 0.72 && !ts.flashTriggered) {
            ts.flashTriggered = true;
            if (portalFlashRef.current) {
              portalFlashRef.current.style.opacity = '0.72';
            }
          }

          if (ts.elapsed >= 0.35) {
            ts.sourcePortal?.setGlow(0);
            ts.phase = 'EMERGING';
            ts.elapsed = 0;

            physics.spawnAtWorld(
              ts.toIsland,
              ts.destSpawnPos.x,
              ts.destSpawnPos.y,
              ts.destSpawnPos.z,
              ts.destYaw,
            );
            skipNextIslandEnterRef.current = ts.toIsland;
            callbacksRef.current.onSelectIsland(ts.toIsland);
            cameraDirector.enterIsland(physics.position, ts.destYaw, false);
            skyTraveler.rootGroup.scale.setScalar(0.02);
            skyTraveler.emitPortalRing(
              physics.position.x,
              physics.position.y + 0.04,
              physics.position.z,
            );
          }
        } else {
          const p = Math.min(1, ts.elapsed / 0.35);
          if (ts.elapsed >= 0.08 && portalFlashRef.current) {
            portalFlashRef.current.style.opacity = '0';
          }
          const easeOut = 1 - Math.pow(1 - p, 2.4);
          const startX = ts.destPortal ? ts.destPortal.worldPos.x : physics.position.x;
          const startY = ts.destPortal ? ts.destPortal.worldPos.y + 0.45 : physics.position.y + 0.45;
          const startZ = ts.destPortal ? ts.destPortal.worldPos.z : physics.position.z;
          ts.tmpPos.set(
            THREE.MathUtils.lerp(startX, physics.position.x, easeOut),
            THREE.MathUtils.lerp(startY, physics.position.y, easeOut),
            THREE.MathUtils.lerp(startZ, physics.position.z, easeOut),
          );
          skyTraveler.setTransform(ts.tmpPos.x, ts.tmpPos.y, ts.tmpPos.z, ts.destYaw);
          skyTraveler.rootGroup.scale.setScalar(0.02 + easeOut * 0.98);
          ts.destPortal?.setGlow(Math.max(0, (1 - p) * 2.0));
          skyTraveler.update(delta, elapsed, 0, false);

          if (p >= 1) {
            skyTraveler.rootGroup.scale.setScalar(1);
            ts.destPortal?.setGlow(0);
            ts.active = false;
            physics.setInputPaused(false);
            if (portalFlashRef.current) {
              portalFlashRef.current.style.opacity = '0';
            }
          }
        }
      } else if (handle && isIslandMode) {
        physics.update(
          delta,
          elapsed,
          camera,
          skyTraveler,
          handle.structures,
          currentIsland,
          handle.teleportPortals,
          handle.updrafts,
          handle.starlightMotes,
          handle.collectStarlightMote,
        );
      }

      cameraDirector.update(delta, {
        travelerPos: physics.position,
        travelerVel: physics.velocity,
        travelerYaw: physics.yaw,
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
          if (currentIsland !== null || isTimeLapse) {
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
          if (currentIsland !== null || isTimeLapse) {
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
            !isTimeLapse &&
            (currentIsland === null ||
              (currentIsland === 'ai-frontier' && showLabelsRef.current));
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

        // Active island milestone pins with lightweight screen-space de-overlap & distance dimming pass
        const placedBoxes: Array<{ x: number; y: number }> = [];
        const isMobileFrame = currentWidth < 640;
        const minPinY = isMobileFrame ? 64 : 68;
        const maxPinY = Math.max(minPinY, currentHeight - (isMobileFrame ? 76 : 36));
        const overlapX = isMobileFrame ? 44 : 152;
        const overlapY = isMobileFrame ? 24 : 30;
        const overlapsPlaced = (cx: number, cy: number) =>
          placedBoxes.some((box) => Math.abs(cx - box.x) < overlapX && Math.abs(cy - box.y) < overlapY);
        const distantThresholdSq = 11.5 * 11.5;

        handle.milestonePins.forEach((pin) => {
          const el = milestonePinRefs.current[pin.id];
          if (!el) return;
          if (isTimeLapse || currentIsland !== pin.islandId || !showLabelsRef.current) {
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
            const dx = pin.worldPos.x - physics.position.x;
            const dy = pin.worldPos.y - physics.position.y;
            const dz = pin.worldPos.z - physics.position.z;
            const isDistant = dx * dx + dy * dy + dz * dz > distantThresholdSq;
            const isFocusedPin = focusedMilestoneIdRef.current === pin.id;
            el.style.opacity = isDistant && !isFocusedPin ? '0.68' : '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${proj.x.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
          }
        });

        // Active island teleport portal pills
        handle.teleportPortals.forEach((portal) => {
          const el = portalPinRefs.current[portal.id];
          if (!el) return;
          if (isTimeLapse || currentIsland !== portal.fromIsland || !showLabelsRef.current) {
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
      timeLapseActiveRef.current = false;
      teleportState.active = false;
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
      composerRef.current = null;
      rendererRef.current = null;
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
    if (timeLapseActiveRef.current) {
      stopTimeLapseRef.current();
    }
    if (teleportStateRef.current.active) {
      teleportStateRef.current.active = false;
      skyTravelerRef.current?.rootGroup.scale.setScalar(1);
      physicsRef.current?.setInputPaused(false);
    }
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

  // Register Time-Lapse camera handlers after scene/director ref effects
  useEffect(() => {
    const stopTimeLapse = () => {
      if (!timeLapseActiveRef.current) return;
      timeLapseActiveRef.current = false;
      const w = containerRef.current?.clientWidth ?? window.innerWidth;
      const h = containerRef.current?.clientHeight ?? window.innerHeight;
      cameraDirectorRef.current?.exitTimeLapse({
        travelerPos: physicsRef.current?.position,
        travelerYaw: physicsRef.current?.yaw,
        aspect: w / Math.max(1, h),
      });
      physicsRef.current?.setInputPaused(false);
      setTimeLapseTour({ active: false, stopIndex: 0, stops: [] });
    };

    const toggleTimeLapse = () => {
      if (teleportStateRef.current.active) return;
      if (timeLapseActiveRef.current) {
        stopTimeLapse();
        return;
      }

      const handle = worldHandleRef.current;
      const director = cameraDirectorRef.current;
      const physics = physicsRef.current;
      if (!handle || !director || !physics) return;

      const currentMilestones = milestonesRef.current;
      const completed = currentMilestones.filter(
        (m) => m.status === 'Completed' && handle.structures.has(m.id),
      );

      const directorStops: TimeLapseStop[] = [];
      const captionStops: TimeLapseCaptionStop[] = [];

      if (completed.length > 0) {
        const sorted = [...completed].sort((a, b) => {
          const aTime = a.completedAt ? Date.parse(a.completedAt) : NaN;
          const bTime = b.completedAt ? Date.parse(b.completedAt) : NaN;
          const aHas = Number.isFinite(aTime);
          const bHas = Number.isFinite(bTime);
          if (aHas && bHas) {
            if (aTime !== bTime) return aTime - bTime;
          } else if (aHas !== bHas) {
            return aHas ? 1 : -1;
          }
          const regA = REGISTRY_ORDER_INDEX.get(a.id);
          const regB = REGISTRY_ORDER_INDEX.get(b.id);
          if (regA !== undefined && regB !== undefined) return regA - regB;
          if (regA !== undefined) return -1;
          if (regB !== undefined) return 1;
          return compareMilestonesChronologically(a, b);
        });

        for (const m of sorted) {
          const struct = handle.structures.get(m.id);
          if (!struct) continue;
          directorStops.push({
            id: m.id,
            targetPos: struct.worldPos.clone(),
            facingYaw: struct.group.rotation.y,
            distance: m.id === 'ptit-graduation-2029' ? 8.4 : 6.8,
          });
          captionStops.push({
            id: m.id,
            title: m.title,
            dateLabel: formatTimeLapseCompletionDate(m),
            isPreview: false,
          });
        }
      } else {
        const candidateIds = REGISTRY_ORDER_IDS.slice(0, 3);
        for (const id of candidateIds) {
          const struct = handle.structures.get(id);
          if (!struct) continue;
          const m = currentMilestones.find((item) => item.id === id);
          directorStops.push({
            id,
            targetPos: struct.worldPos.clone(),
            facingYaw: struct.group.rotation.y,
            distance: 6.8,
          });
          captionStops.push({
            id,
            title: m?.title ?? id,
            dateLabel: VI.worldMap.timeLapsePreviewCaption,
            isPreview: true,
          });
        }
        if (directorStops.length === 0) {
          for (const [id, struct] of handle.structures) {
            if (directorStops.length >= 3) break;
            const m = currentMilestones.find((item) => item.id === id);
            directorStops.push({
              id,
              targetPos: struct.worldPos.clone(),
              facingYaw: struct.group.rotation.y,
              distance: 6.8,
            });
            captionStops.push({
              id,
              title: m?.title ?? id,
              dateLabel: VI.worldMap.timeLapsePreviewCaption,
              isPreview: true,
            });
          }
        }
      }

      if (directorStops.length === 0) return;

      physics.setInputPaused(true);
      setNearbyPortal(null);
      emitNearbyMilestone(null);
      proceduralSfx.unlock();
      timeLapseActiveRef.current = true;

      const started = director.startTimeLapse(
        directorStops,
        (stopIndex) => {
          setTimeLapseTour({ active: true, stopIndex, stops: captionStops });
          proceduralSfx.playTimeLapseNote(stopIndex);
        },
        () => {
          timeLapseActiveRef.current = false;
          physicsRef.current?.setInputPaused(false);
          setTimeLapseTour({ active: false, stopIndex: 0, stops: [] });
        },
      );

      if (!started) {
        timeLapseActiveRef.current = false;
        physics.setInputPaused(false);
      }
    };

    stopTimeLapseRef.current = stopTimeLapse;
    toggleTimeLapseRef.current = toggleTimeLapse;
  }, []);

  if (webglUnavailable) {
    return <>{fallbackContent}</>;
  }

  const activeIslandInfo = activeIslandId ? WORLD_ISLANDS[activeIslandId] : null;
  const activeSummary = activeIslandId ? islandSummaries[activeIslandId] : null;
  const zenOverlayClass = zenMode
    ? 'opacity-0 pointer-events-none [&_*]:pointer-events-none transition-opacity duration-300'
    : 'opacity-100 transition-opacity duration-300';

  const skyPresetSwitcher = <SkyPresetSwitcher />;

  const timeLapseButton = (
    <button
      type="button"
      onClick={() => toggleTimeLapseRef.current()}
      aria-pressed={timeLapseTour.active}
      title={
        timeLapseTour.active
          ? VI.worldMap.timeLapseExit
          : VI.worldMap.timeLapse
      }
      aria-label={
        timeLapseTour.active
          ? VI.worldMap.timeLapseExit
          : VI.worldMap.timeLapse
      }
      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-md transition-colors ${
        timeLapseTour.active
          ? 'border-[#FFE89E] bg-[#FFF4D2] text-[#5C4418] hover:bg-[#FFEEC0]'
          : 'border-[#B8D4C3] bg-[#F6FAF5]/95 text-[#233834] hover:bg-white'
      }`}
    >
      <Film
        className={`h-3.5 w-3.5 shrink-0 ${
          timeLapseTour.active ? 'text-[#B57C1E]' : 'text-[#426B62]'
        }`}
      />
      <span className="hidden xl:inline">{VI.worldMap.timeLapseShort}</span>
    </button>
  );

  const currentTimeLapseStop =
    timeLapseTour.active && timeLapseTour.stops[timeLapseTour.stopIndex]
      ? timeLapseTour.stops[timeLapseTour.stopIndex]
      : null;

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
      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-md transition-colors ${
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
      onClick={() => {
        setSceneMenuOpen(false);
        setZenMode((prev) => !prev);
      }}
      title={zenMode ? VI.worldMap.exitZenMode : VI.worldMap.zenMode}
      aria-label={zenMode ? VI.worldMap.exitZenMode : VI.worldMap.zenMode}
      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/95 px-2.5 py-1.5 text-xs font-semibold text-[#233834] shadow-sm backdrop-blur-md transition-colors hover:bg-white"
    >
      <Maximize2 className="h-3.5 w-3.5 text-[#426B62]" />
      <span className="hidden lg:inline">{VI.worldMap.zenMode}</span>
    </button>
  );

  const photoButton = (
    <button
      type="button"
      onClick={() => {
        setSceneMenuOpen(false);
        capturePhotoSnapshot();
      }}
      title={VI.worldMap.photoMode}
      aria-label={VI.worldMap.photoMode}
      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/95 px-2.5 py-1.5 text-xs font-semibold text-[#233834] shadow-sm backdrop-blur-md transition-colors hover:bg-white"
    >
      <Camera className="h-3.5 w-3.5 text-[#426B62]" />
      <span className="hidden xl:inline">{VI.worldMap.photoModeShort}</span>
    </button>
  );

  const emoteOptions: Array<{
    id: TravelerEmote;
    keyNum: string;
    label: string;
    Icon: typeof Hand;
  }> = [
    { id: 'wave', keyNum: '1', label: VI.dioramaControls.emotes.wave, Icon: Hand },
    { id: 'sit', keyNum: '2', label: VI.dioramaControls.emotes.sit, Icon: User },
    { id: 'spin', keyNum: '3', label: VI.dioramaControls.emotes.spin, Icon: RotateCw },
    { id: 'bow', keyNum: '4', label: VI.dioramaControls.emotes.bow, Icon: Heart },
  ];

  const renderEmoteBar = (compact = false) => (
    <div
      role="group"
      aria-label={VI.dioramaControls.emoteBarAria}
      className="inline-flex items-center gap-1 rounded-xl border border-[#F6DDD0]/35 bg-[#221B2C]/82 p-1 shadow-md backdrop-blur-md"
    >
      {emoteOptions.map(({ id, keyNum, label, Icon }) => {
        const isActive = activeEmote === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => handleTriggerEmote(id)}
            aria-pressed={isActive}
            title={`${label} (${keyNum})`}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
              isActive
                ? 'bg-[#FFE89E] text-[#221B2C]'
                : 'text-[#FFF8F0] hover:bg-[#3A2E4D]'
            }`}
          >
            <Icon className="h-3 w-3 shrink-0" />
            {!compact && <span className="hidden lg:inline">{label}</span>}
            <span className="text-[10px] opacity-75">{keyNum}</span>
          </button>
        );
      })}
    </div>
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

        {/* Reused Soft White-Gold Portal Flash Overlay (no per-frame React state) */}
        <div
          ref={portalFlashRef}
          aria-hidden="true"
          className="portal-flash-overlay pointer-events-none absolute inset-0 z-30 opacity-0 transition-opacity duration-300 ease-out"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(255, 252, 238, 0.94) 0%, rgba(255, 232, 158, 0.65) 45%, rgba(255, 248, 231, 0.16) 100%)',
          }}
        />

        {/* Subtle Zen Mode & Time-Lapse Cinematic Letterbox */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 z-30 bg-[#181220]/75 transition-all duration-500 ease-out ${
            timeLapseTour.active && !zenMode
              ? 'h-9 translate-y-0 sm:h-11'
              : zenMode
                ? 'h-6 translate-y-0'
                : 'h-6 -translate-y-full'
          }`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-30 bg-[#181220]/75 transition-all duration-500 ease-out ${
            timeLapseTour.active && !zenMode
              ? 'h-9 translate-y-0 sm:h-11'
              : zenMode
                ? 'h-6 translate-y-0'
                : 'h-6 translate-y-full'
          }`}
        />

        {/* Journey Time-Lapse Minimal Caption Card (updates only at stop boundaries) */}
        {currentTimeLapseStop && (
          <div
            className={`pointer-events-none absolute inset-x-3 bottom-11 z-40 flex justify-center sm:bottom-14 ${zenOverlayClass}`}
          >
            <div
              key={`${currentTimeLapseStop.id}-${timeLapseTour.stopIndex}`}
              className="time-lapse-caption pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-2xl border border-[#FFE89E]/55 bg-[#221B2C]/88 px-4 py-2.5 text-[#FFF8F0] shadow-xl backdrop-blur-md"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#FFE89E]">
                  <Film className="h-3 w-3 shrink-0" />
                  <span>{VI.worldMap.timeLapse}</span>
                  <span className="rounded-full bg-[#FFE89E]/18 px-1.5 py-0.5 text-[10px] text-[#FFF4C8]">
                    {String(timeLapseTour.stopIndex + 1).padStart(2, '0')}/
                    {String(timeLapseTour.stops.length).padStart(2, '0')}
                  </span>
                </div>
                <p className="font-serif-journal mt-0.5 truncate text-sm font-semibold text-[#FFF8F0]">
                  {currentTimeLapseStop.title}
                </p>
                <p className="truncate text-[11px] font-medium text-[#F6DDD0]">
                  {currentTimeLapseStop.dateLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => stopTimeLapseRef.current()}
                title={VI.worldMap.timeLapseExit}
                aria-label={VI.worldMap.timeLapseExit}
                className="shrink-0 cursor-pointer rounded-xl border border-[#F6DDD0]/30 bg-[#2B2238] p-1.5 text-[#FFF8F0] transition-colors hover:border-[#FFE89E] hover:text-[#FFE89E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Photo Snapshot Saved Toast (hidden in Zen Mode) */}
        {photoToastVisible && !zenMode && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute left-1/2 top-16 z-40 -translate-x-1/2 rounded-full border border-[#FFE89E]/70 bg-[#221B2C]/90 px-4 py-1.5 text-xs font-semibold text-[#FFF8E7] shadow-lg backdrop-blur-md"
          >
            {VI.worldMap.photoSavedToast}
          </div>
        )}

        {/* Mobile (<640px) "Cảnh" Scene Tools Popover */}
        {sceneMenuOpen && !zenMode && (
          <div className="pointer-events-auto absolute right-3 top-14 z-30 flex w-[calc(100%-1.5rem)] max-w-[310px] flex-col gap-2.5 rounded-2xl border border-[#B8D4C3] bg-[#F6FAF5]/96 p-3 shadow-xl backdrop-blur-md sm:hidden">
            <div className="flex items-center justify-between gap-2">
              {modeToggle && <div className="shrink-0">{modeToggle}</div>}
              <button
                type="button"
                onClick={() => setSceneMenuOpen(false)}
                aria-label={VI.header.closeMenuAria}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#B8D4C3] bg-white text-[#516B64]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {skyPresetSwitcher}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dawnPreviewButton}
              <button
                type="button"
                onClick={() => {
                  setSceneMenuOpen(false);
                  toggleTimeLapseRef.current();
                }}
                aria-pressed={timeLapseTour.active}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold shadow-sm transition-colors ${
                  timeLapseTour.active
                    ? 'border-[#FFE89E] bg-[#FFF4D2] text-[#5C4418]'
                    : 'border-[#B8D4C3] bg-white text-[#233834]'
                }`}
              >
                <Film className="h-3.5 w-3.5 shrink-0 text-[#426B62]" />
                <span>{VI.worldMap.timeLapseShort}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSceneMenuOpen(false);
                  setZenMode((prev) => !prev);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#233834] shadow-sm"
              >
                <Maximize2 className="h-3.5 w-3.5 text-[#426B62]" />
                <span>{VI.worldMap.zenMode}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSceneMenuOpen(false);
                  capturePhotoSnapshot();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#233834] shadow-sm"
              >
                <Camera className="h-3.5 w-3.5 text-[#426B62]" />
                <span>{VI.worldMap.photoModeShort}</span>
              </button>
            </div>

            {activeIslandId !== null && (
              <>
                <div className="h-px bg-[#B8D4C3]/70" />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLabels((prev) => !prev)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#233834] shadow-sm"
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
                    onClick={() => {
                      setSceneMenuOpen(false);
                      onAddMilestone(activeIslandId);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#426B62] px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{VI.islandExplorer.addMilestone}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {renderEmoteBar(true)}
                </div>
              </>
            )}
          </div>
        )}

        {/* World Mode Top Bar */}
        {activeIslandId === null && (
          <>
            <div
              className={`pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-end gap-2 sm:inset-x-4 sm:top-4 sm:justify-between ${zenOverlayClass}`}
            >
              <div className="pointer-events-auto hidden items-center gap-2 rounded-full border border-[#B8D4C3]/90 bg-[#F6FAF5]/90 px-3.5 py-1.5 text-xs font-medium text-[#426B62] shadow-sm backdrop-blur-md xl:inline-flex">
                <Compass className="h-3.5 w-3.5 shrink-0 text-[#729F91]" />
                <span>{VI.worldMap.dioramaHint}</span>
              </div>

              {/* Desktop (sm+) Top-Right Compact Controls */}
              <div className="pointer-events-auto hidden items-center justify-end gap-2 sm:flex">
                {zenModeButton}
                {photoButton}
                {modeToggle && <div className="shrink-0">{modeToggle}</div>}
              </div>

              {/* Mobile (<640px) Single-Row Scene Tools Toggle */}
              <div className="pointer-events-auto flex items-center sm:hidden">
                <button
                  type="button"
                  onClick={() => setSceneMenuOpen((prev) => !prev)}
                  aria-expanded={sceneMenuOpen}
                  aria-label={VI.worldMap.sceneToolsAria}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/95 px-3 text-xs font-semibold text-[#233834] shadow-sm backdrop-blur-md"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#426B62]" />
                  <span>{VI.worldMap.sceneTools}</span>
                </button>
              </div>
            </div>

            {/* Desktop (sm+) World Mode Bottom-Center Floating Glass Dock */}
            {!timeLapseTour.active && (
              <div
                className={`pointer-events-none absolute bottom-3 left-1/2 z-20 hidden w-max max-w-[calc(100%-2rem)] -translate-x-1/2 sm:flex ${zenOverlayClass}`}
              >
                <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#B8D4C3]/90 bg-[#F6FAF5]/88 p-1.5 shadow-lg backdrop-blur-md sm:flex-nowrap sm:gap-2">
                  {dawnPreviewButton}
                  {skyPresetSwitcher}
                  {timeLapseButton}
                </div>
              </div>
            )}

            {/* Mobile Quick Island Bar */}
            {!timeLapseTour.active && (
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
            )}
          </>
        )}

        {/* Island Mode Top HUD & Desktop Bottom-Right Dock */}
        {activeIslandId !== null && activeIslandInfo && activeSummary && (
          <>
            <div
              className={`pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-nowrap items-center justify-between gap-2 sm:inset-x-4 sm:top-4 ${zenOverlayClass}`}
            >
              <div className="pointer-events-auto flex min-w-0 items-center gap-1.5 rounded-2xl border border-[#B8D4C3] bg-[#F6FAF5]/92 px-2 py-1.5 shadow-md backdrop-blur-md sm:gap-2 sm:px-3 sm:py-2">
                <button
                  type="button"
                  onClick={() => onSelectIsland(null)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[#B8D4C3] bg-white px-2 py-1 text-xs font-semibold text-[#233834] transition-colors hover:bg-[#EAF2E8] sm:gap-1.5 sm:px-2.5 sm:py-1.5"
                >
                  <ArrowLeft className="h-3.5 w-3.5 text-[#426B62]" />
                  <span className="hidden sm:inline">{VI.islandExplorer.returnToMap}</span>
                  <span className="sm:hidden">Quay lại</span>
                </button>

                <div className="hidden h-4 w-px bg-[#B8D4C3] sm:block" />

                <div className="flex min-w-0 items-center gap-1.5 px-0.5 sm:gap-2 sm:px-1">
                  <h2
                    data-testid="diorama-active-island-title"
                    className="font-serif-journal truncate text-xs font-bold text-[#233834] sm:text-sm"
                  >
                    {activeIslandInfo.label}
                  </h2>
                  <span className="shrink-0 rounded-full bg-[#DCE9DD] px-1.5 py-0.5 text-[10px] font-semibold text-[#426B62] sm:px-2 sm:text-[11px]">
                    {activeSummary.completedCount}/{activeSummary.totalCount}
                    <span className="hidden sm:inline"> {VI.islandExplorer.doneSuffix}</span>
                  </span>
                  {starCount.collected > 0 && (
                    <span
                      aria-label={VI.dioramaControls.starlightAria(
                        starCount.collected,
                        starCount.total,
                      )}
                      className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#FFE89E]/75 bg-[#FFF4D2] px-1.5 py-0.5 text-[10px] font-bold text-[#7A5612] sm:px-2 sm:text-[11px]"
                    >
                      ✦ {starCount.collected}/{starCount.total}
                    </span>
                  )}
                </div>
              </div>

              {/* Desktop (sm+) Top-Right Controls */}
              <div className="pointer-events-auto hidden flex-wrap items-center justify-end gap-2 sm:flex">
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

                {zenModeButton}
                {photoButton}
                {modeToggle}
              </div>

              {/* Mobile (<640px) Single-Row Scene Tools Toggle */}
              <div className="pointer-events-auto flex shrink-0 items-center sm:hidden">
                <button
                  type="button"
                  onClick={() => setSceneMenuOpen((prev) => !prev)}
                  aria-expanded={sceneMenuOpen}
                  aria-label={VI.worldMap.sceneToolsAria}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#B8D4C3] bg-[#F6FAF5]/95 px-2.5 text-xs font-semibold text-[#233834] shadow-sm backdrop-blur-md"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#426B62]" />
                  <span>{VI.worldMap.sceneTools}</span>
                </button>
              </div>
            </div>

            {/* Desktop (sm+) Bottom-Right Emote Bar + Scene Dock */}
            {!timeLapseTour.active && (
              <div
                className={`pointer-events-none absolute bottom-3 right-4 z-20 hidden flex-col items-end gap-1.5 sm:flex ${zenOverlayClass}`}
              >
                <div className="pointer-events-auto">{renderEmoteBar(false)}</div>
                <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 whitespace-nowrap rounded-2xl border border-[#B8D4C3]/90 bg-[#F6FAF5]/88 p-1.5 shadow-lg backdrop-blur-md sm:flex-nowrap sm:gap-2">
                  {dawnPreviewButton}
                  {skyPresetSwitcher}
                  {timeLapseButton}
                </div>
              </div>
            )}
          </>
        )}

        {/* Island Mode Traveler Controls (Mobile Joystick/Jump + Desktop Keyboard Hint & [E] Prompt) */}
        {activeIslandId !== null && !timeLapseTour.active && (
          <div className={zenOverlayClass}>
            <MobileControls
              nearbyMilestone={nearbyMilestone}
              nearbyPortal={effectiveNearbyPortal}
              onInteract={(milestone) => {
                setSelectedMobileMilestoneId(milestone.id);
                onSelectMilestone(milestone);
              }}
              onTeleport={(toIsland) => {
                startPortalTeleportRef.current(toIsland);
              }}
              onCall={() => triggerSkyCallRef.current()}
            />
          </div>
        )}

        {/* Mobile Island Milestone Stepper Bar */}
        {activeIslandId !== null && !timeLapseTour.active && focusedMilestone && activeIslandMilestones.length > 0 && (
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
                  startPortalTeleportRef.current(portal.toIsland);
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
