import type {
  EvidenceDomain,
  EvidenceItem,
  EvidenceType,
  MemoryCapsule,
} from '../types/companion';
import type { IslandId, Milestone } from '../types/journey';
import { formatDateRange, resolveMilestoneIsland } from './progress';

export interface PortfolioExportOptions {
  pinnedOnly?: boolean;
}

const DOMAIN_SECTIONS: Array<{
  domain: EvidenceDomain;
  islandId: IslandId;
  heading: string;
  subtitle: string;
}> = [
  {
    domain: 'foundations_ptit',
    islandId: 'foundation',
    heading: 'Nền tảng PTIT',
    subtitle: 'Học thuật CNTT & KTPM, GPA, DSA, Hệ điều hành, Mạng & Linux',
  },
  {
    domain: 'competitive_ai_icpc',
    islandId: 'arena',
    heading: 'Thành tích & Cuộc thi',
    subtitle: 'ICPC PTIT, OLP AI PTIT & Viettel Digital Talent',
  },
  {
    domain: 'cloud_devops',
    islandId: 'cloud',
    heading: 'Cloud & DevOps',
    subtitle: 'AWS, Terraform IaC, Docker, Kubernetes, CI/CD & GitOps',
  },
  {
    domain: 'ai_infra_mlops',
    islandId: 'ai-frontier',
    heading: 'AI Infrastructure & MLOps',
    subtitle: 'MLOps Pipeline, Model Serving, GPU Infra & Tốt nghiệp 2029',
  },
];

const EVIDENCE_TYPE_LABELS: Record<EvidenceType, string> = {
  github_repo: 'GitHub Repo',
  certificate: 'Chứng chỉ',
  contest_result: 'Thành tích thi đấu',
  project_demo: 'Demo / Sản phẩm',
  writeup: 'Bài viết kỹ thuật',
};

export function generatePortfolioMarkdown(
  milestones: Milestone[],
  evidence: EvidenceItem[],
  memories: MemoryCapsule[],
  options: PortfolioExportOptions = {},
): string {
  const { pinnedOnly = false } = options;
  const filteredEvidence = pinnedOnly
    ? evidence.filter((item) => item.pinnedForCv)
    : evidence;

  const completedMilestones = milestones.filter((m) => m.status === 'Completed');
  const today = new Date().toISOString().slice(0, 10);

  const lines: string[] = [
    '# Hồ Sơ Năng Lực & Thành Tựu · PTIT 2026–2029',
    '',
    '> Lộ trình: **PTIT CNTT & KTPM** → **Cloud Engineer Intern** → **DevOps Engineer** → **AI Infrastructure / MLOps**',
    `> Ngày xuất: ${today} · Cột mốc hoàn thành: ${completedMilestones.length}/${milestones.length} · Bằng chứng: ${filteredEvidence.length}${pinnedOnly ? ' (chỉ mục ghim CV)' : ''}`,
    '',
  ];

  for (const section of DOMAIN_SECTIONS) {
    const domainMilestones = completedMilestones.filter(
      (m) => resolveMilestoneIsland(m) === section.islandId,
    );
    const domainEvidence = filteredEvidence.filter((e) => e.domain === section.domain);
    const domainMilestoneIds = new Set(
      milestones
        .filter((m) => resolveMilestoneIsland(m) === section.islandId)
        .map((m) => m.id),
    );
    const domainMemories = memories.filter((mem) => domainMilestoneIds.has(mem.milestoneId));

    lines.push(`## ${section.heading}`);
    lines.push(`*${section.subtitle}*`);
    lines.push('');

    if (domainEvidence.length > 0) {
      lines.push('### Bằng chứng & Sản phẩm nổi bật');
      for (const item of domainEvidence) {
        const typeLabel = EVIDENCE_TYPE_LABELS[item.type] ?? item.type;
        const pinTag = !pinnedOnly && item.pinnedForCv ? ' · ★ Ghim CV' : '';
        const titlePart = item.url ? `[${item.title}](${item.url})` : `**${item.title}**`;
        lines.push(`- ${titlePart} — *${typeLabel}* (${item.dateAchieved}${pinTag})`);
        if (item.impactSummary) {
          lines.push(`  - Tác động: ${item.impactSummary}`);
        }
      }
      lines.push('');
    }

    if (domainMilestones.length > 0) {
      lines.push('### Cột mốc đã hoàn thành');
      for (const milestone of domainMilestones) {
        const dateLabel =
          milestone.dateDisplay?.trim() ||
          formatDateRange(
            milestone.date,
            milestone.endDate,
            milestone.datePrecision,
            milestone.endDatePrecision,
          );
        lines.push(`- **${milestone.title}** (${dateLabel})`);
        if (milestone.description) {
          lines.push(`  - ${milestone.description}`);
        }
      }
      lines.push('');
    }

    if (domainMemories.length > 0) {
      lines.push('### Ký ức & Ghi nhận');
      for (const memory of domainMemories.slice(0, 3)) {
        lines.push(`- **${memory.title}** (${memory.dateStr}): ${memory.story}`);
      }
      lines.push('');
    }

    if (
      domainEvidence.length === 0 &&
      domainMilestones.length === 0 &&
      domainMemories.length === 0
    ) {
      lines.push('_Chưa có mục hoàn thành hoặc bằng chứng nào được ghi nhận trong lĩnh vực này._');
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.md') ? filename : `${filename}.md`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
