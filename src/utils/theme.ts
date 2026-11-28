import type {
  CompetitionRole,
  CompetitionTrail,
  IslandId,
  JourneyLand,
  MilestoneCategory,
  MilestonePriority,
  MilestoneStatus,
  SubRegion,
} from '../types/journey';

export const ISLAND_META: Record<
  IslandId,
  {
    id: IslandId;
    label: string;
    subtitle: string;
    description: string;
    bg: string;
    text: string;
    border: string;
    dot: string;
  }
> = {
  foundation: {
    id: 'foundation',
    label: 'Đảo Nền Tảng',
    subtitle: 'PTIT Basecamp & Khoa học Máy tính',
    description:
      'Nền tảng học thuật tại PTIT: thi cử, GPA 3.6+, Linux, Git & GitHub, DSA, OOP, Hệ điều hành, Mạng máy tính & chuyên ngành phụ KTPM.',
    bg: 'bg-[#E6F2EB]',
    text: 'text-[#335C52]',
    border: 'border-[#B8D4C3]',
    dot: '#426B62',
  },
  arena: {
    id: 'arena',
    label: 'Đấu Trường Đại Ngàn',
    subtitle: 'Rừng Nguyên Sinh & Các Mùa Thi Đấu',
    description:
      'Viettel Digital Talent, ICPC PTIT & OLP AI PTIT — đấu trường thường niên qua các mùa giải 2027–2029.',
    bg: 'bg-[#E9F1F2]',
    text: 'text-[#32545C]',
    border: 'border-[#B4CED4]',
    dot: '#5A8590',
  },
  cloud: {
    id: 'cloud',
    label: 'Vương Quốc Trên Mây',
    subtitle: 'Cloud Engineering & DevOps',
    description:
      'AWS Cloud Engineering, Terraform IaC, thực tập Cloud Engineer, Docker, Kubernetes, CI/CD & GitOps.',
    bg: 'bg-[#E4F0EE]',
    text: 'text-[#2E5854]',
    border: 'border-[#AECFC9]',
    dot: '#4F847D',
  },
  'ai-frontier': {
    id: 'ai-frontier',
    label: 'Miền Biên Giới AI',
    subtitle: 'AI Infrastructure, MLOps & Tốt nghiệp',
    description:
      'Hạ tầng GPU, MLflow, model serving, triển khai AI/MLOps trên Kubernetes & Lễ Tốt nghiệp PTIT.',
    bg: 'bg-[#E3EFE8]',
    text: 'text-[#2C5148]',
    border: 'border-[#A8C9B7]',
    dot: '#3B6E63',
  },
};

export const SUB_REGION_META: Record<
  SubRegion,
  { id: SubRegion; label: string; shortLabel: string; description: string }
> = {
  'cloud-eng': {
    id: 'cloud-eng',
    label: 'Cloud Engineering',
    shortLabel: 'Cloud Eng',
    description:
      'Vùng hạ Vương Quốc Trên Mây: nền tảng AWS, IAM/VPC/EC2/S3/RDS, Terraform & thực tập Cloud.',
  },
  devops: {
    id: 'devops',
    label: 'DevOps Engineering',
    shortLabel: 'DevOps',
    description:
      'Vùng thượng Vương Quốc Trên Mây: Docker, Kubernetes, CI/CD, GitOps, giám sát & độ tin cậy hệ thống.',
  },
};

export const JOURNEY_LAND_META: Record<
  JourneyLand,
  {
    label: string;
    subtitle: string;
    bg: string;
    text: string;
    border: string;
    dot: string;
  }
> = {
  foundation: {
    label: 'Đảo Nền Tảng',
    subtitle: 'PTIT Basecamp',
    bg: 'bg-[#E6F2EB]',
    text: 'text-[#335C52]',
    border: 'border-[#B8D4C3]',
    dot: '#426B62',
  },
  arena: {
    label: 'Đấu Trường Đại Ngàn',
    subtitle: 'Rừng Nguyên Sinh',
    bg: 'bg-[#E9F1F2]',
    text: 'text-[#32545C]',
    border: 'border-[#B4CED4]',
    dot: '#5A8590',
  },
  cloud: {
    label: 'Vương Quốc Trên Mây',
    subtitle: 'AWS & Terraform',
    bg: 'bg-[#E4F0EE]',
    text: 'text-[#2E5854]',
    border: 'border-[#AECFC9]',
    dot: '#4F847D',
  },
  ai: {
    label: 'Miền Biên Giới AI',
    subtitle: 'DevOps & MLOps',
    bg: 'bg-[#E3EFE8]',
    text: 'text-[#2C5148]',
    border: 'border-[#A8C9B7]',
    dot: '#3B6E63',
  },
};

export const COMPETITION_TRAIL_META: Record<
  CompetitionTrail,
  {
    label: string;
    seasonWindow: string;
    bg: string;
    text: string;
    border: string;
  }
> = {
  viettel: {
    label: 'Viettel Digital Talent',
    seasonWindow: 'Mùa giải Tháng 3 hàng năm',
    bg: 'bg-[#E3EFE8]',
    text: 'text-[#2C5148]',
    border: 'border-[#A8C9B7]',
  },
  icpc: {
    label: 'ICPC PTIT',
    seasonWindow: 'Mùa giải Tháng 8–9 hàng năm',
    bg: 'bg-[#E9F1F2]',
    text: 'text-[#32545C]',
    border: 'border-[#B4CED4]',
  },
  olpai: {
    label: 'OLP AI PTIT',
    seasonWindow: 'Mùa giải Tháng 8–9 hàng năm',
    bg: 'bg-[#E8F2F0]',
    text: 'text-[#365E57]',
    border: 'border-[#B4D1CA]',
  },
};

export const COMPETITION_ROLE_LABELS: Record<CompetitionRole, string> = {
  application: 'Ứng tuyển / Đăng ký',
  preparation: 'Ôn luyện & Chuẩn bị',
  competition: 'Thi đấu / Chung kết',
};

export const CATEGORY_STYLES: Record<
  MilestoneCategory,
  { bg: string; text: string; border: string; dot: string }
> = {
  University: {
    bg: 'bg-[#E6F2EB]',
    text: 'text-[#335C52]',
    border: 'border-[#B8D4C3]',
    dot: '#426B62',
  },
  Exams: {
    bg: 'bg-[#E8F2F0]',
    text: 'text-[#365E57]',
    border: 'border-[#B4D1CA]',
    dot: '#55877C',
  },
  GPA: {
    bg: 'bg-[#ECF4E9]',
    text: 'text-[#3E5E49]',
    border: 'border-[#BED4B8]',
    dot: '#648F6B',
  },
  Certifications: {
    bg: 'bg-[#E4F0EE]',
    text: 'text-[#2E5854]',
    border: 'border-[#AECFC9]',
    dot: '#4F847D',
  },
  Career: {
    bg: 'bg-[#E3EFE8]',
    text: 'text-[#2C5148]',
    border: 'border-[#A8C9B7]',
    dot: '#426B62',
  },
  Projects: {
    bg: 'bg-[#E8F4F0]',
    text: 'text-[#356157]',
    border: 'border-[#B2D3C8]',
    dot: '#729F91',
  },
  Competitions: {
    bg: 'bg-[#E9F1F2]',
    text: 'text-[#385860]',
    border: 'border-[#B8CED2]',
    dot: '#648A92',
  },
  Personal: {
    bg: 'bg-[#EFF5ED]',
    text: 'text-[#466355]',
    border: 'border-[#C2D8C4]',
    dot: '#7EA591',
  },
};

export const STATUS_STYLES: Record<
  MilestoneStatus,
  { bg: string; text: string; border: string; indicator: string }
> = {
  Completed: {
    bg: 'bg-[#E3EFE8]',
    text: 'text-[#426B62]',
    border: 'border-[#B8D4C3]',
    indicator: 'bg-[#426B62]',
  },
  'In Progress': {
    bg: 'bg-[#E6F2EE]',
    text: 'text-[#39685D]',
    border: 'border-[#729F91]',
    indicator: 'bg-[#729F91]',
  },
  Upcoming: {
    bg: 'bg-[#EEF4EE]',
    text: 'text-[#516B64]',
    border: 'border-[#B8D4C3]',
    indicator: 'bg-[#9DC0AE]',
  },
};

export const PRIORITY_STYLES: Record<MilestonePriority, { text: string; bg: string }> = {
  High: { text: 'text-[#233834]', bg: 'bg-[#D6E8DD]' },
  Medium: { text: 'text-[#3B6258]', bg: 'bg-[#E6F1EA]' },
  Low: { text: 'text-[#516B64]', bg: 'bg-[#F1F6F0]' },
};
