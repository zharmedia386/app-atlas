import { Star, AlertCircle, Puzzle, GitFork, BookOpen } from 'lucide-react';
import Section from './Section';

const REPO = 'https://github.com/zharmedia386/app-atlas';

interface ContributeCard {
  icon: typeof Star;
  title: string;
  description: string;
  href: string;
  label: string;
  accent: string;
  accentBg: string;
  accentBorder: string;
}

const cards: ContributeCard[] = [
  {
    icon: Star,
    title: 'Star on GitHub',
    description: 'Show your support and help others discover AppAtlas.',
    href: REPO,
    label: 'Star the repo',
    accent: '#fbbf24',
    accentBg: 'rgba(251,191,36,0.08)',
    accentBorder: 'rgba(251,191,36,0.2)',
  },
  {
    icon: AlertCircle,
    title: 'Open an issue',
    description: 'Found a bug or have a feature request? We welcome every report.',
    href: `${REPO}/issues`,
    label: 'Open an issue',
    accent: '#f87171',
    accentBg: 'rgba(248,113,113,0.08)',
    accentBorder: 'rgba(248,113,113,0.2)',
  },
  {
    icon: Puzzle,
    title: 'Add an adapter',
    description: 'Wire up a new framework or ORM — it\'s a great first PR.',
    href: `${REPO}/blob/main/CONTRIBUTING.md`,
    label: 'Read the guide',
    accent: '#2dd4bf',
    accentBg: 'rgba(45,212,191,0.08)',
    accentBorder: 'rgba(45,212,191,0.2)',
  },
];

export default function Contribute() {
  return (
    <Section id="contribute" className="py-28 px-6">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-14">
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono mb-6"
            style={{
              background: 'rgba(45,212,191,0.1)',
              border: '1px solid rgba(45,212,191,0.22)',
              color: '#2dd4bf',
            }}
          >
            <GitFork size={11} />
            Open source · MIT
          </div>

          <h2
            className="font-display font-bold mb-4 leading-tight"
            style={{
              fontSize: 'clamp(1.8rem, 3.5vw, 2.8rem)',
              color: '#e7e9f0',
              letterSpacing: '-0.02em',
            }}
          >
            Open source — built with
            <br />
            <span style={{ color: '#2dd4bf' }}>the community</span>
          </h2>

          <p
            className="text-base leading-relaxed max-w-xl mx-auto"
            style={{ color: '#868c9e' }}
          >
            AppAtlas is MIT-licensed and open to everyone. Star it, file an
            issue, or add a framework/ORM adapter — a great first PR.
          </p>
        </div>

        {/* Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <a
                key={card.title}
                href={card.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col gap-4 p-6 rounded-2xl transition-all duration-300"
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.055)';
                  (e.currentTarget as HTMLElement).style.borderColor = card.accentBorder;
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)';
                  (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.08)';
                }}
              >
                {/* Icon */}
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{
                    background: card.accentBg,
                    border: `1px solid ${card.accentBorder}`,
                  }}
                >
                  <Icon size={18} style={{ color: card.accent }} />
                </div>

                {/* Copy */}
                <div className="flex-1">
                  <p
                    className="font-display font-semibold text-base mb-1"
                    style={{ color: '#e7e9f0' }}
                  >
                    {card.title}
                  </p>
                  <p className="text-sm leading-relaxed" style={{ color: '#565d70' }}>
                    {card.description}
                  </p>
                </div>

                {/* Link label */}
                <span
                  className="text-xs font-mono font-medium flex items-center gap-1 transition-colors duration-200"
                  style={{ color: card.accent }}
                >
                  {card.label} →
                </span>
              </a>
            );
          })}
        </div>

        {/* CTA row */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href={REPO}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold transition-all duration-200"
            style={{
              background: 'rgba(45,212,191,0.12)',
              border: '1px solid rgba(45,212,191,0.3)',
              color: '#2dd4bf',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(45,212,191,0.2)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(45,212,191,0.12)';
            }}
          >
            <GitFork size={15} />
            Contribute on GitHub
          </a>

          <a
            href={`${REPO}/blob/main/CONTRIBUTING.md`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-6 py-3 rounded-full text-sm font-medium transition-all duration-200"
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#868c9e',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.color = '#e7e9f0';
              (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.18)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.color = '#868c9e';
              (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.1)';
            }}
          >
            <BookOpen size={15} />
            Read the contributing guide
          </a>
        </div>
      </div>
    </Section>
  );
}
