import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

export default defineConfig({
  site: process.env.ASTRO_SITE || 'https://erdcpatel.github.io',
  base: process.env.ASTRO_BASE || '/',
  integrations: [
    starlight({
      title: 'Spring AI MCP Batch PoC',
      description: 'Split-Starter architecture guide, MCP contract, and interactive Archify diagrams.',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/erdcpatel/spring-ai-mcp' },
      ],
      sidebar: [
        {
          label: '1. Start Here (Newcomers)',
          items: [
            { label: 'Overview', slug: 'index' },
            { label: 'Core Concepts (MCP, Spring AI, Qwen)', slug: 'getting-started/concepts-for-beginners' },
            { label: 'Planning & Use-Case Fit Guide', slug: 'getting-started/planning-and-use-case-fit' },
            { label: 'Every Component & Tool Explained', slug: 'architecture/components-and-roles' },
          ],
        },
        {
          label: '2. Architecture & Design',
          items: [
            { label: 'Why Split-Starter (common-batch-ai-starter)', slug: 'architecture/split-starter-rationale' },
            { label: 'Dual-Gate & Read/Write Flags', slug: 'architecture/dual-gate-and-flags' },
            { label: 'End-to-End Request Flow', slug: 'architecture/end-to-end-flow' },
            { label: 'Interactive Diagrams & Snapshots', slug: 'architecture/interactive-diagrams' },
          ],
        },
        {
          label: '3. Hands-On & Verification',
          items: [
            { label: '5-Minute Quickstart', slug: 'getting-started/quickstart' },
            { label: 'Verification Guide (curl & Inspector)', slug: 'guides/verification-guide' },
          ],
        },
        {
          label: '4. Reference & Onboarding',
          items: [
            { label: 'MCP Tools, Resources & Prompts Spec', slug: 'reference/mcp-tools-spec' },
            { label: 'Onboarding a New Product Service', slug: 'guides/onboarding-new-product' },
          ],
        },
      ],
    }),
  ],
});
