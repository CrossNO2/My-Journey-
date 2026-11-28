# Hành Trình Đến 2029 (My Journey to 2029)

> **Một hành trình. Bốn hòn đảo. Một tương lai kiến tạo.**  
> Nhật ký sự nghiệp và lộ trình học tập cá nhân cho sinh viên CNTT & Kỹ thuật Phần mềm (PTIT) từ **01/09/2026** đến **Tốt nghiệp PTIT 15/09/2029** theo định hướng:  
> **Cloud Engineer Intern → DevOps Engineer → AI Infrastructure / MLOps**

---

## Tính Năng Chính

### 1. Thế Giới Bốn Hòn Đảo (Sa Bàn 3D WebGL & Bản Đồ 2D SVG)
Ứng dụng hỗ trợ chuyển đổi mượt mà giữa **Sa Bàn 3D** và **Bản Đồ 2D**, đồng bộ vị trí nhân vật lữ khách và dữ liệu cột mốc từ một nguồn tọa độ thống nhất (`worldTopology.ts` & `structureRegistry.ts`):

- **Đảo Nền Tảng (`foundation`)**: Nền tảng đại học PTIT, thi cuối kỳ, mục tiêu GPA 3.6+, Linux, Git & GitHub, DSA & OOP, Hệ điều hành, Mạng máy tính, Kiến trúc máy tính và chuyên ngành phụ KTPM.
- **Đấu Trường Đại Ngàn (`arena`)**: Rừng nguyên sinh cổ thụ với 3 đường đua thường niên qua các mùa giải **2027 – 2028 – 2029**: **Viettel Digital Talent** (tháng 3), **ICPC PTIT** & **OLP AI PTIT** (tháng 8–9).
- **Vương Quốc Trên Mây (`cloud`)**: Địa hình 2 tầng nổi — tầng dưới **Cloud Engineering** (AWS, Terraform IaC, Cloud Engineer Intern) nối cầu mây lên tầng trên **DevOps Engineering** (Docker, Kubernetes, CI/CD, GitOps, Observability).
- **Miền Biên Giới AI (`ai-frontier`)**: Chuyên sâu GPU Compute, AI Infrastructure, MLflow, MLOps & bệ đài **Tốt nghiệp PTIT · 15/09/2029**.

### 2. Sa Bàn 3D WebGL & Nhân Vật Lữ Khách (*Sky: Children of the Light* Aesthetic)
- **Đồ họa Three.js tùy biến**: Bầu trời hoàng hôn tím–hồng–kem vàng, mặt nước phản chiếu gợn sóng đồng tâm quanh bờ đảo, texture PBR thủ tục (cỏ rêu, vỏ cây, đá tầng, đá cổ), volumetric god-rays, đàn chim sáng bay xoắn ốc, hạt sáng lơ lửng và `UnrealBloomPass` chọn lọc.
- **Nhân vật lữ khách điều khiển được (`SkyTraveler`)**:
  - Khi bấm vào một đảo, camera lướt vào đảo và thả nhân vật đáp xuống điểm xuất phát.
  - **Desktop**: `WASD` hoặc phím mũi tên để chạy, `Space` để nhảy / giữ để bung áo choàng bay lượn đa tầng, `E` để mở cột mốc khi tới gần công trình tương ứng, kéo chuột để xoay góc nhìn.
  - **Mobile (`390×844`)**: Camera tự căn khung theo tỷ lệ màn hình dọc, **Label LOD** (chấm số gọn + nhãn cho mốc đang chọn), thanh chọn nhanh 4 đảo, joystick ảo + nút `Nhảy / Bay` và thanh điều hướng `‹ Trước / Tiếp ›`.

### 3. Quản Lý Lộ Trình & Nhật Ký Cá Nhân
- **CRUD cột mốc đầy đủ**: Độ chính xác thời gian linh hoạt (`day`, `month`, `range`, `quarter`, `year`, `undated`), phân loại theo 8 danh mục, mức độ ưu tiên, mục tiêu lớn (`isMajor`), checklist từng bước, ghi chú/đúc kết cá nhân và liên kết cha–con.
- **Dòng Thời Gian & Lịch Tháng**: Lọc theo hòn đảo, danh mục, trạng thái, tìm kiếm nhanh và nhảy nhanh tới các mốc quan trọng (Thi HK1, Hệ thống & VDT, Dự án AWS, Tốt nghiệp 15/09/2029).
- **Lưu trữ Local-First & Nhạc nền**: Lưu tự động vào `localStorage` (kèm migration tự động giữ bản sao dự phòng `journey_backup_v1` cho dữ liệu cũ), xuất/nhập bản sao lưu JSON và nhạc nền piano tổng hợp bằng Web Audio API.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React
- **3D WebGL**: Three.js (`three`, `@types/three`, `OrbitControls`, `EffectComposer`, `UnrealBloomPass`, custom GLSL shaders & `CanvasTexture` PBR)
- **2D Fallback & Detail Maps**: Custom Isometric/Illustrated SVG + CSS 3D transitions
- **Persistence & Audio**: `localStorage`, JSON Export/Import, Web Audio API (`AmbientJournalSynth`)

---

## Cài Đặt & Chạy Dự Án

Yêu cầu **Node.js 20+** và **npm**.

```bash
# Cài đặt dependencies
npm install

# Chạy dev server (mặc định http://localhost:5173/)
npm run dev

# Kiểm tra lint, TypeScript và build production
npm run lint
npx tsc --noEmit
npm run build
```

---

## Cấu Trúc Thư Mục Chính

```text
src/
├── components/
│   ├── map2d/              # Biểu tượng công trình 2D (StructureIcons) & avatar lữ khách 2D
│   ├── Header.tsx          # Thanh điều hướng, nhạc nền, xuất/nhập JSON, thêm cột mốc
│   ├── WorldMap.tsx        # Bản đồ 4 hòn đảo 2D/2.5D desktop
│   ├── MobileWorldMap.tsx  # Bản đồ 4 hòn đảo dọc cho mobile
│   ├── IslandExplorer.tsx  # Khám phá lộ trình chi tiết từng đảo (2D)
│   ├── TimelineView.tsx    # Dòng thời gian & bộ lọc
│   ├── CalendarView.tsx    # Lịch tháng & mục tiêu theo quý
│   ├── MilestoneDetailPanel.tsx
│   └── MilestoneFormModal.tsx
├── diorama3d/
│   ├── palette.ts          # Bảng màu Sky golden-hour & độ tương phản nhãn
│   ├── textures.ts         # Sinh texture PBR thủ tục (moss, bark, stone, ruin)
│   ├── shaders.ts          # Sky dome, Fresnel ripple water, god-rays, light motes
│   ├── StructureFactory.ts # 9 mẫu công trình/cây/đài 3D gắn 1-1 với milestone
│   ├── sceneBuilder.ts     # Dựng thế giới 4 đảo, cầu nối, đàn chim & đường đá bước
│   ├── SkyTraveler.ts      # Nhân vật Sky low-poly, vải áo choàng động & light trail
│   ├── TravelerPhysics.ts  # Vật lý chạy/nhảy/bay đa tầng, lướt nước & proximity
│   ├── CameraDirector.ts   # Overview ↔ FlyToIsland ↔ 3rd-person follow
│   ├── MobileControls.tsx  # Joystick ảo, nút Nhảy/Bay & gợi ý mở cột mốc
│   └── DioramaWorld3D.tsx  # WebGL renderer, screen-space HTML pins & fallback 2D
├── data/
│   ├── initialData.ts      # Dữ liệu lộ trình PTIT 2026–2029
│   ├── worldTopology.ts    # Tọa độ chuẩn hóa, hàm độ cao & mặt bằng đa tầng
│   ├── structureRegistry.ts# Ánh xạ 1-1 Milestone ↔ StructureArchetype (3D & 2D)
│   └── worldGeometry.ts    # Hình học & tránh đè nhãn cho bản đồ 2D SVG
├── i18n/
│   └── vi.ts               # Bộ ngôn ngữ tiếng Việt tập trung
├── store/
│   └── travelerBridge.ts   # Đồng bộ trạng thái nhân vật 60fps giữa 3D ↔ 2D
└── utils/
    ├── ambientAudio.ts     # Nhạc nền Web Audio API
    ├── migration.ts        # Chuẩn hóa & migrate dữ liệu cũ
    └── progress.ts         # Tính tiến độ & định dạng thời gian
```
