import {
  GitBranch,
  Activity,
  FileSearch,
  ShieldCheck,
  GitCompare,
  Waypoints,
  Bot,
  Download,
} from 'lucide-react';
import Section from './Section';

const features = [
  {
    icon: GitBranch,
    title: 'Architecture graph',
    desc: 'Interactive node graph of every route, controller, service, and table — with live filtering.',
    accent: '#2dd4bf',
  },
  {
    icon: Activity,
    title: 'Code health',
    desc: 'Complexity scores, god-file detection, orphaned modules, and N+1 query warnings.',
    accent: '#f87171',
  },
  {
    icon: FileSearch,
    title: 'File deps & cycles',
    desc: 'Full file-dependency graph with circular-import detection to find tangled modules.',
    accent: '#a78bfa',
  },
  {
    icon: ShieldCheck,
    title: 'Compliance rules',
    desc: '`appatlas check` exits non-zero on violations — drop it straight into CI.',
    accent: '#34d399',
  },
  {
    icon: GitCompare,
    title: 'Diff & drift',
    desc: 'Compare your architecture against any git ref. Breaking-change detection included.',
    accent: '#fbbf24',
  },
  {
    icon: Waypoints,
    title: 'Sequence & flowcharts',
    desc: 'Auto-generated Mermaid sequence diagrams per route and method control-flow charts.',
    accent: '#38bdf8',
  },
  {
    icon: Bot,
    title: 'MCP for AI agents',
    desc: 'Plug your full graph into Claude or Cursor via MCP — explain prompts + AI-rules generation.',
    accent: '#a78bfa',
  },
  {
    icon: Download,
    title: 'Exports & VS Code',
    desc: 'Export to Mermaid, JSON, PNG, SVG. First-class VS Code extension + watch + live reload.',
    accent: '#2dd4bf',
  },
];

export default function FeatureGrid() {
  return (
    <Section id="features" className="py-28 px-6">
      <div className="max-w-6xl mx-auto">
        {/* Section heading */}
        <div className="text-center mb-16">
          <p
            className="text-xs font-mono tracking-[0.2em] uppercase mb-4"
            style={{ color: '#2dd4bf' }}
          >
            Capabilities
          </p>
          <h2
            className="font-display font-bold mb-4"
            style={{
              fontSize: 'clamp(2rem, 4vw, 3rem)',
              color: '#e7e9f0',
              letterSpacing: '-0.02em',
            }}
          >
            Everything your team needs
          </h2>
          <p className="text-base max-w-xl mx-auto" style={{ color: '#868c9e' }}>
            A complete observability toolkit for understanding, enforcing, and evolving your backend architecture.
          </p>
        </div>

        {/* Grid */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px"
          style={{ background: 'rgba(255,255,255,0.06)', borderRadius: '16px', overflow: 'hidden' }}
        >
          {features.map((feature, i) => {
            const Icon = feature.icon;
            return (
              <div
                key={i}
                className="group p-6 transition-all duration-300"
                style={{
                  background: '#07080c',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.background = '#0b0d13';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = '#07080c';
                }}
              >
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center mb-4 transition-all duration-300"
                  style={{
                    background: `color-mix(in srgb, ${feature.accent} 12%, transparent)`,
                    border: `1px solid color-mix(in srgb, ${feature.accent} 20%, transparent)`,
                  }}
                >
                  <Icon
                    size={16}
                    style={{ color: feature.accent }}
                  />
                </div>
                <h3
                  className="font-display font-semibold text-sm mb-2 tracking-tight"
                  style={{ color: '#e7e9f0' }}
                >
                  {feature.title}
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: '#565d70' }}>
                  {feature.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
