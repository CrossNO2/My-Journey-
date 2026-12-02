# Hành Trình Đến 2029 (My Journey to 2029) — Comprehensive Project Report

**Date:** December 2, 2026  
**Project Directory:** `D:\Github\my-journey-2029`  
**Repository:** `https://github.com/CrossNO2/My-Journey-` (`main`)  
**Target Persona:** PTIT Information Technology Student (Software Engineering Minor)  
**Journey Horizon:** September 1, 2026 – September 15, 2029 (PTIT Graduation)  
**Career Trajectory:** `Cloud Engineer Intern → DevOps Engineer → AI Infrastructure / MLOps`

---

## 1. Executive Summary

**Hành Trình Đến 2029** (*My Journey to 2029*) is a local-first, Vietnamese-localized personal career journey web application built with React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React, and Three.js WebGL.

The application combines a **3D WebGL Miniature Diorama World** (*Sky: Children of the Light* aesthetic) with a **2D/2.5D Illustrated SVG Map** backed by a single spatial topology (`worldTopology.ts` & `structureRegistry.ts`), alongside a full milestone journal, chronological Timeline, Monthly Calendar, Web Audio ambient & procedural SFX synthesizer, and a 2026–2029 Practical Companion suite (**Workload Radar & PTIT Exam Mode**, **Weekly Devlog & Memory Capsules**, and **Proof-of-Work Evidence Vault with Markdown CV Export**).

---

## 2. Technology Stack

| Layer | Technology / Package |
| :--- | :--- |
| UI Framework | React 19 (`^19.3.1`), React DOM |
| Language | TypeScript (`~5.9.3`) |
| Build & Bundler | Vite (`^8.3.6`), `@vitejs/plugin-react` |
| Styling | Tailwind CSS v4 (`^4.3.5`), `@tailwindcss/vite` |
| 3D WebGL Engine | `three`, `@types/three` (`OrbitControls`, `EffectComposer`, `UnrealBloomPass`, `OutputPass`, custom GLSL shaders, procedural `CanvasTexture` PBR) |
| 2D Map & Icons | Custom Isometric/Illustrated SVG + CSS 3D transitions, `lucide-react` (`^1.80.0`) |
| Persistence & Audio | `localStorage` (versioned + `journey_backup_v1` migration), JSON export/import, Web Audio API (`AmbientJournalSynth`, `ProceduralSfxEngine`) |
| Linting | ESLint (`^10.15.0`), `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` |

---

## 3. Architecture & File Structure

```text
D:\Github\my-journey-2029\
├── index.html                          # <html lang="vi">, Lora & Plus Jakarta Sans fonts
├── package.json
├── README.md
├── reports/
│   └── project-report.md
└── src/
    ├── App.tsx                         # Top-level state, 3D/2D view switching, Companion & Milestone modals
    ├── index.css                       # Mist Green/Sage paper journal styling & 3D transitions
    ├── i18n/
    │   └── vi.ts                       # Centralized Vietnamese dictionary & enum display mappers
    ├── types/
    │   ├── journey.ts                  # Milestone, IslandId, SubRegion, DatePrecision, CareerPhase
    │   └── companion.ts                # WeeklyLoadLog, WeeklyDevlog, MemoryCapsule, EvidenceItem
    ├── store/
    │   └── travelerBridge.ts           # 60fps mutable travelerLiveState & discrete UI pub/sub (3D ↔ 2D sync)
    ├── data/
    │   ├── initialData.ts              # 31 PTIT 2026–2029 milestones (Sep 1, 2026 → Sep 15, 2029)
    │   ├── worldTopology.ts            # Normalized (u,v,tier) island bounds, platforms, resolveGroundHeight
    │   ├── structureRegistry.ts        # 1-to-1 Milestone ↔ StructureArchetype mapping & autoPlaceMilestone
    │   └── worldGeometry.ts            # 2D SVG layout engine, collision avoidance, short labels
    ├── diorama3d/
    │   ├── palette.ts                  # Value-stepped Sky golden-hour & high-contrast pin palette
    │   ├── textures.ts                 # Seeded procedural CanvasTexture PBR maps (moss, bark, stone, ruin)
    │   ├── shaders.ts                  # Sky dome, Fresnel ripple water, god-rays, motes, rim light, stars, aurora
    │   ├── SkyAtmosphere.ts            # 4 sky presets ('sunset' | 'dawn' | 'twilight-night' | 'auto') + fog sync
    │   ├── StructureFactory.ts         # 9 low-poly 3D building/nature archetypes + proximity/call reply glow
    │   ├── sceneBuilder.ts             # 4 islands, bridges, stepping stones, flocking light-birds, clouds
    │   ├── SkyTraveler.ts              # Low-poly Sky character, vertex-animated cape, light trail, ripple pool
    │   ├── TravelerPhysics.ts          # Multi-tier gravity/glide, water skim, wind boundary, auto-navigate
    │   ├── CameraDirector.ts           # OVERVIEW ↔ FLY_TO_ISLAND ↔ THIRD_PERSON_FOLLOW
    │   ├── WorldEvolution.ts           # Awakening flora, landmark evolution, Bridges of Light, 2029 Dawn
    │   ├── MobileControls.tsx          # Virtual joystick, Jump/Glide, Sky Call, contextual interact prompt
    │   └── DioramaWorld3D.tsx          # WebGL controller, screen-space HTML pin projection, Zen Mode, 2D fallback
    ├── components/
    │   ├── Header.tsx                  # Navigation, Ambient audio, Companion, JSON Export/Import, Add Milestone
    │   ├── WorldMap.tsx                # Desktop 2.5D illustrated SVG World Map
    │   ├── MobileWorldMap.tsx          # Mobile vertical SVG World Map
    │   ├── IslandExplorer.tsx          # 2D SVG island trail view with StructureIcons & TravelerAvatar2D
    │   ├── MilestoneNode.tsx           # 3-tier milestone nodes on 2D SVG
    │   ├── IslandLandmarks.tsx         # 2D isometric landmarks
    │   ├── TimelineView.tsx            # Chronological timeline with filters & search
    │   ├── CalendarView.tsx            # Monthly calendar grid & quarter targets
    │   ├── MilestoneDetailPanel.tsx    # Slide-over/bottom-sheet details, checklists, Memory Capsules & Evidence
    │   ├── MilestoneFormModal.tsx      # Create/edit milestone with flexible date precision
    │   ├── CompanionModal.tsx          # Workload Radar & Exam Mode, Weekly Devlog, Evidence & CV .md export
    │   └── map2d/
    │       ├── StructureIcons.tsx      # 9 2D SVG archetypes matching 3D StructureFactory
    │       └── TravelerAvatar2D.tsx    # Animated 2D traveler avatar synced with travelerLiveState
    └── utils/
        ├── ambientAudio.ts             # Web Audio API ambient felt-piano synth
        ├── proceduralSfx.ts            # Dynamic flight wind + pentatonic chimes (Call, Glide, Complete, Dawn)
        ├── companionStorage.ts         # 'my-journey-2029:companion' persistence & workload conflict detection
        ├── exportPortfolioMd.ts        # Client-side Markdown CV/Portfolio generator & download
        ├── migration.ts                # Backward-compatible migration & 'journey_backup_v1' snapshotting
        ├── progress.ts                 # Progress calculation, chronological sorting, Vietnamese date formatting
        └── theme.ts                    # Island, sub-region, category, priority & status styling
```

---

## 4. Key Implemented Capabilities

### 4.1 Four-Island Career World (`Sep 1, 2026 → Sep 15, 2029`)
1. **Đảo Nền Tảng (`foundation`)**: PTIT Basecamp, Semester 1/2 exams, GPA 3.6+ target, Linux, Git & GitHub, DSA & OOP, Operating Systems, Computer Networks, Computer Architecture, SE Minor coursework, and Da Lat recharge.
2. **Đấu Trường Đại Ngàn (`arena`)**: Ancient primordial forest sanctuary hosting three annual competition tracks across **2027, 2028, and 2029** — **Viettel Digital Talent** (March), **ICPC PTIT** (Aug–Sep), and **OLP AI PTIT** (Aug–Sep).
3. **Vương Quốc Trên Mây (`cloud`)**: Two-tier floating kingdom — lower **Cloud Engineering** (AWS, CLF-C02, Terraform IaC, AWS SAA-C03, Terraform Associate, AWS Flagship Project, Cloud Engineer Internship) linked by a sky bridge to upper **DevOps Engineering** (Docker, CI/CD, Kubernetes, GitOps, Observability).
4. **Miền Biên Giới AI (`ai-frontier`)**: Sculpted mountain peaks housing GPU Compute, AI Infrastructure & MLOps Specialization (`Jan–Aug 2029`), and the fixed **PTIT Graduation — September 15, 2029** summit.

### 4.2 3D *Sky: Children of the Light* Diorama & Playable Traveler
- **Atmosphere & Lighting**: `SkyAtmosphere` with 4 presets (`Hoàng hôn`, `Bình minh`, `Đêm sao` with twinkling stars & aurora ribbon, `Tự động`), Fresnel Rim Light on terrain/buildings/cape, `InstancedMesh` drifting clouds, selective `UnrealBloomPass`, and **Zen Mode (`H` / `Esc`)** to hide all HUD/labels.
- **Playable `SkyTraveler`**: Drops onto the selected island on click; controlled via `WASD`/Arrows + `Space` (jump & hold-to-glide across multi-tier islands) on desktop, or virtual joystick + `Nhảy / Bay` + tap-to-auto-navigate on mobile.
- **Sky Call (`C`) & World Feedback**: Expanding additive light sphere triggering glowing replies on nearby milestone structures, 5–7 wing-companion light-birds attracting toward the cape while gliding, landing squash & pooled ground/water ripple rings, plus Web Audio dynamic flight wind & pentatonic chimes.
- **World Evolution (`WorldEvolution.ts`)**: Awakening meadow flora (`InstancedMesh`), completion shockwave rings, 33%/66%/100% landmark evolutions across all 4 islands, Bridges of Light crystallizing at `>= 50%` island progress, and **Bình Minh 15/09/2029** (with `"Xem thử Bình Minh 2029"` preview) featuring golden swirling birds and a milestone sky constellation.
- **Bidirectional 3D ↔ 2D Sync & Fallback**: Seamless toggle between **Sa Bàn 3D** and **Bản Đồ 2D** with `travelerBridge.ts` keeping character coordinates synchronized, plus automatic 2D SVG fallback if WebGL is unavailable.

### 4.3 Practical 2026–2029 Companion Tools
- **Workload Radar & PTIT Exam Mode**: Weekly hour sliders (`PTIT`, `ICPC/OLP AI`, `Cloud/AI Lab`), sleep/energy ratings (`1–5`), `0–100` load index gauge, automatic detection of overlapping PTIT exam & competition/cloud windows, and a **Chế độ Mùa Thi PTIT** toggle.
- **Weekly Devlog & Memory Capsules**: 3-line weekly check-ins (`wins`, `blockers`, `nextFocus`, mood, milestone links) and per-milestone **Hộp Ký Ức** inside `MilestoneDetailPanel`.
- **Proof-of-Work Evidence Vault & CV Export**: Store GitHub repos, certificates, contest results, demos, and writeups, pin items for CV, preview live Markdown, copy to clipboard, or download `.md`.

---

## 5. Verification Summary

All static checks and live browser checks were executed against the final codebase:

- **Lint (`npm run lint`)**: Passed (exit code `0`)
- **TypeScript (`npx tsc --noEmit`)**: Passed (exit code `0`)
- **Production Build (`npm run build`)**: Passed (exit code `0`, `2203` modules transformed)
- **Headless Chrome WebGL E2E (`verify_e2e_3d_webgl.mjs` on `http://localhost:5173/`)**:
  - `errorsCount: 0`
  - **Desktop (`1440×900`)**: WebGL canvas rendered (`1214×628`), `hasOverflow: false`, all 4 islands interactive, `CompanionModal` all 3 tabs verified, `Đêm sao` & `Xem thử Bình Minh 2029` verified, `WASD`/`Space`/`C` controls & `MilestoneDetailPanel` verified, `Bản Đồ 2D` switch verified.
  - **Mobile (`390×844`)**: Responsive bounding-fit overview camera, Quick Island Bar, numbered Label LOD + bottom milestone stepper, virtual joystick + `Nhảy / Bay` button, `scrollWidth: 390 === clientWidth: 390` (`hasOverflow: false`).
