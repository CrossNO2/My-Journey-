# My Journey to 2029 — Final Project Report

**Date:** November 26, 2026  
**Project Directory:** `D:\Github\my-journey-2029`  
**Target Persona:** PTIT Information Technology Student (Software Engineering Minor)  
**Journey Horizon:** September 1, 2026 – September 15, 2029 (Graduation)

---

## 1. Executive Summary

**My Journey to 2029** is a responsive single-page personal career journey journal built with React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, and custom SVG illustrations. Rather than feeling like a generic task tracker or corporate dashboard, the homepage opens onto a calm blue-green illustrated landscape with the epigraph *"My journey is moving forward, one milestone at a time."*

A winding road links four major career destinations—**PTIT Basecamp**, **Cloud Valley**, **DevOps Highlands**, and **AI Infrastructure Summit**—ending at a dedicated **September 15, 2029 Graduation Gate**. Completed road segments turn dark forest green based on actual milestone completions (not the calendar date), upcoming segments remain light sage green, and a pulsing `"You are here"` beacon marks real progress along the journey.

All milestone data, checklists, notes, parent-child goal links, and audio preferences persist locally in `localStorage`, supported by JSON backup export/import, secondary Chronological Timeline and Monthly Calendar views, and a self-contained Web Audio API ambient felt-piano synthesizer (off by default).

---

## 2. Technology Stack & Dependencies

Verified from `package.json`:

| Layer | Technology / Package | Version |
| :--- | :--- | :--- |
| UI Framework | `react`, `react-dom` | `^19.3.1` |
| Language | `typescript` | `~5.9.3` |
| Build Tool | `vite`, `@vitejs/plugin-react` | `^8.3.6`, `^6.1.2` |
| Styling | `tailwindcss`, `@tailwindcss/vite` | `^4.3.5` |
| Icons | `lucide-react` | `^1.80.0` |
| Linting | `eslint`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` | `^10.15.0`, `^8.74.0`, `^7.1.1`, `^0.5.8` |

Typography pairs **Lora** (serif headings and journal titles) with **Plus Jakarta Sans** (body text and UI controls).

---

## 3. Visual System

Defined in `src/index.css` and `src/utils/theme.ts`:

| Token Role | Hex | Usage |
| :--- | :--- | :--- |
| Mist Green | `#EAF2E8` | Page background, misty sky backdrop, soft journal surfaces |
| Paper Surface | `#F6FAF5` / `#FFFFFF` | Compact summary ribbon, modal panels, label pills |
| Sage | `#B8D4C3` | Rolling hills, soft borders, upcoming road segments |
| River Teal | `#729F91` | Winding valley rivers, active/in-progress markers and accents |
| Forest Green | `#426B62` | Completed road segments, `"You are here"` beacon, primary CTAs, serif headings |
| Ink / Muted Text | `#233834` / `#516B64` | High-contrast body copy and secondary labels |

---

## 4. Architecture & Modular Separation

```text
D:\Github\my-journey-2029\
├── index.html
├── vite.config.ts
├── eslint.config.js
├── package.json
├── public/
│   └── favicon.svg
├── reports/
│   └── project-report.md
└── src/
    ├── index.css
    ├── main.tsx
    ├── App.tsx
    ├── types/
    │   └── journey.ts
    ├── data/
    │   └── initialData.ts
    ├── utils/
    │   ├── ambientAudio.ts
    │   ├── mapGeometry.ts
    │   ├── progress.ts
    │   └── theme.ts
    └── components/
        ├── Header.tsx
        ├── ProgressSummary.tsx
        ├── JourneyMap.tsx
        ├── TimelineView.tsx
        ├── MilestoneModal.tsx
        ├── MilestoneFormModal.tsx
        └── map/
            └── MapLandmarks.tsx
```

### 4.1 Data Model & Four Career Destinations (`src/types/journey.ts`, `src/data/initialData.ts`)
- **Preserved Schema & IDs:** Retains all `8` categories (`University`, `Exams`, `GPA`, `Certifications`, `Career`, `Projects`, `Competitions`, `Personal`), `4` `CAREER_PHASES`, `3` statuses (`Upcoming`, `In Progress`, `Completed`), `3` priorities (`Low`, `Medium`, `High`), `parentId`, `isMajor`, and all `20` `INITIAL_MILESTONES` IDs for full `localStorage` backward compatibility.
- **Four Named Career Destinations (`CAREER_DESTINATIONS`):**
  1. **PTIT Basecamp** (`2026 – 2027`, `mapProgress: 0.05`, `landmarkType: 'campus'`): Starting village cottages and university archway surrounded by trees; focuses on coursework, GPA `3.6+`, Linux, Computer Networks, Operating Systems, Computer Architecture, and ICPC/OlpAI competitions.
  2. **Cloud Valley** (`2027 – 2028`, `Career Goal: Cloud Engineer Intern`, `mapProgress: 0.36`, `landmarkType: 'cloud'`): Small observatory with cloud-shaped valley silhouettes; focuses on AWS, Linux, networking, Cloud Architecture, AWS certification prep, cloud projects, and internship applications.
  3. **DevOps Highlands** (`2028 – 2029`, `Career Goal: DevOps Engineer`, `mapProgress: 0.64`, `landmarkType: 'devops'`): Green highland ridge with connected infrastructure buildings and a pipeline arch; focuses on Docker, Terraform, Kubernetes, CI/CD, GitOps, monitoring, observability, and automation.
  4. **AI Infrastructure Summit** (`2029 & Beyond`, `Career Goal: AI Infrastructure / MLOps Engineer`, `mapProgress: 0.86`, `landmarkType: 'summit'`): Mountain summit peaks with a research station connecting toward the final graduation gate; focuses on GPU infrastructure, AI model serving, MLflow, model deployment, ML pipelines, and monitoring.

### 4.2 Progress & Milestone-Driven Road Position (`src/utils/progress.ts`)
- **`calculateMilestoneProgress`**: Returns `100` when `Completed`, or combines checklist item completion with recursive `parentId` child milestone progress (guarded by a `visited` set).
- **`calculateJourneySummary`**: Computes overall journey percentage, `completedCount`, `totalCount`, `currentStage`, clickable `nextMilestone`, and `daysRemaining` until `2029-09-15`.
- **`computeCurrentRoadProgress`**: Determines the traveler's normalized position (`[0.06, 0.97]`) strictly from actual milestone completions rather than the calendar date:
  - Returns `0.06` near PTIT Basecamp if no milestone is completed.
  - Returns `0.97` if `ptit-graduation-2029` is completed (with no later completed milestones).
  - Otherwise takes the latest completed milestone's position (`latestCompletedPos`) and advances `45%` toward the earliest `In Progress` milestone on or after `latestCompleted.date` within the same or immediately next career phase—advancing when milestones are completed and moving back when reopened.

### 4.3 Road Geometry, Branching Milestones & Landmarks (`src/utils/mapGeometry.ts`, `src/components/map/MapLandmarks.tsx`, `src/components/JourneyMap.tsx`)
- **Desktop (`hidden md:block`, `viewBox="0 0 1200 640"`) & Mobile (`md:hidden`, `viewBox="0 0 420 1400"`)**: Separate winding S-curve roads (`DESKTOP_PATH_D`, `MOBILE_PATH_D`) with layered sage hills, forests (`PineTree`, `LeafyTree`), a river-teal stream with an aligned `TimberBridge`, year region labels (`2027`, `2028`, `2029`), completed Forest Green road segments, and upcoming Sage segments.
- **Off-Road Branching & Parent-Child Links**: `computeDesktopLayout` and `computeMobileLayout` place milestones along dotted side branches off the main road (larger `isMajor` markers and smaller pins for exams, GPA, competitions, and deadlines) and compute quadratic Bezier `parentChildLinks` between connected child and parent milestones.
- **Collision Avoidance**: `resolveBeaconLabelPos` and marker/label solvers enforce clearance against destination circles/pills, the Graduation Gate, `"You are here"` beacon, year labels, and previously placed markers and labels (including self-clearance and cross-milestone label checks on mobile).
- **Special Graduation Destination (`GraduationLandmark`)**: Positioned at `GRADUATION_MAP_PROGRESS = 0.97` (`"Sept 15, 2029 · PTIT Graduation"`), rendered as a hilltop university gate with a waving flag and sunlit horizon. Clicking it opens `ptit-graduation-2029`, and completing it activates a calm `"Class of 2029"` badge and journal celebration banner.

### 4.4 Compact Summary, Secondary Views, Modals & Ambient Audio
- **`ProgressSummary.tsx`**: Single compact ribbon above the map separating **Milestones Completed** (`completedCount / totalCount`) from **Journey Progress** (`overallProgress%` + progress bar + accessible `Info` tooltip explaining checklist and linked child-milestone averaging), alongside `Stage`, clickable `Next` milestone, and graduation countdown.
- **`TimelineView.tsx`**: Secondary Chronological Timeline and Monthly Calendar views with search, category/status filters, quick-jump presets, and horizontal scroll support on narrow screens.
- **`MilestoneModal.tsx` & `MilestoneFormModal.tsx`**: Flex-column modals with pinned headers/footers, `Escape` and `X` close handling, checklists, parent/child links, status toggles, and inline delete confirmation.
- **`AmbientJournalSynth` (`src/utils/ambientAudio.ts`, `Header.tsx`, `App.tsx`)**: Web Audio API felt-piano synthesizer, off by default, with mute and volume controls; `localStorage` persistence (`my-journey-2029:milestones`, `my-journey-2029:music-volume`) with `isValidMilestone` validation and JSON export/import.

---

## 5. Verification Summary

All automated checks and browser verifications were executed after the final edit in `D:\Github\my-journey-2029`:

### 5.1 Static & Build Checks
- `npm run lint` (`eslint .`): **Passed** (exit code `0`, 0 errors/warnings).
- `npx tsc --noEmit`: **Passed** (exit code `0`).
- `npm run build` (`tsc -b && vite build`): **Passed** (exit code `0`; `dist/index.html` `0.82 kB`, CSS `31.99 kB`, JS `343.11 kB`, built in `427ms`).

### 5.2 Desktop (`1280x800`) Verification (`http://localhost:5173/`)
- `0` console errors and `0` uncaught page errors.
- Verified epigraph, separated `Milestones Completed` (`1 / 20`) vs `Journey Progress` (`14%`) with tooltip, all 4 destinations + Graduation Gate, branching off-road markers, parent-child links, and ambient audio off by default.
- Verified `"You are here"` moved forward on completing `Semester 1 Final Exams` (`(204.50, 360.06)` → `(249.42, 305.51)`) and reverted when reopened; verified Graduation celebration state and `"You are here"` clearance (`17.1px` below, `32.2px` above, zero overlap).
- Verified create, edit, `localStorage` reload persistence, delete, JSON export download trigger, and JSON import file-chooser trigger (automated blob-download readback was not supported by the browser sandbox).

### 5.3 Mobile (`390x844`) Headless Chrome CDP Verification (`http://localhost:5173/`)
- `0` console errors.
- Zero horizontal overflow (`scrollWidth = 390`, `clientWidth = 390`, `window.innerWidth = 390`, `0` overflowing elements).
- Verified vertical S-curve SVG map with `0` overlaps and `0` out-of-bounds labels across all `20` milestones, `4` destinations, Graduation Gate, `"You are here"` beacon, and `3` year labels (including `+10` SVG units / `+8.48px` CSS self-clearance on `AWS Cloud Engineer Foundation`).

---

## 6. Running Locally

```powershell
cd D:\Github\my-journey-2029
npm install
npm run dev
```

Production build:

```powershell
npm run build
```
