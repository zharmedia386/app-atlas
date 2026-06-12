import { GitFork, Package, Terminal } from 'lucide-react';
import Section from './Section';
import CopyButton from './CopyButton';

const commands = [
  {
    label: 'Install globally',
    command: 'npm i -g appatlas',
    accent: '#fbbf24',
  },
  {
    label: 'Scan your project',
    command: 'npx appatlas scan .',
    accent: '#2dd4bf',
  },
  {
    label: 'Open the dashboard',
    command: 'npx appatlas serve .',
    accent: '#38bdf8',
  },
  {
    label: 'Run CI checks',
    command: 'npx appatlas check .',
    accent: '#34d399',
  },
];

export default function Install() {
  return (
    <Section id="install" className="py-28 px-6">
      <div className="max-w-3xl mx-auto text-center">
        <p
          className="text-xs font-mono tracking-[0.2em] uppercase mb-4"
          style={{ color: '#fbbf24' }}
        >
          Get started
        </p>
        <h2
          className="font-display font-bold mb-4"
          style={{
            fontSize: 'clamp(2rem, 4vw, 3rem)',
            color: '#e7e9f0',
            letterSpacing: '-0.02em',
          }}
        >
          Up in 30 seconds
        </h2>
        <p className="text-base mb-12" style={{ color: '#868c9e' }}>
          Zero configuration. No account. No telemetry. Just install and scan.
        </p>

        {/* Commands block */}
        <div
          className="rounded-2xl overflow-hidden mb-10 text-left"
          style={{
            background: 'rgba(0,0,0,0.4)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div
            className="flex items-center gap-2 px-5 py-4"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
          >
            <Terminal size={13} style={{ color: '#565d70' }} />
            <span className="text-xs font-mono" style={{ color: '#565d70' }}>
              Terminal
            </span>
          </div>

          <div className="p-5 space-y-4">
            {commands.map((cmd, i) => (
              <div key={i}>
                <p className="text-xs mb-2 font-mono" style={{ color: '#565d70' }}>
                  # {cmd.label}
                </p>
                <div
                  className="flex items-center gap-3 px-4 py-3 rounded-xl"
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <span
                    className="font-mono text-sm flex-1"
                    style={{ color: cmd.accent }}
                  >
                    {cmd.command}
                  </span>
                  <CopyButton text={cmd.command} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <a
            href="https://github.com/zharmedia386/app-atlas"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-7 py-3.5 rounded-xl font-semibold text-sm transition-all duration-200"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#e7e9f0',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.1)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.06)';
            }}
          >
            <GitFork size={15} />
            View on GitHub
          </a>

          <a
            href="https://www.npmjs.com/package/appatlas"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-7 py-3.5 rounded-xl font-semibold text-sm transition-all duration-200"
            style={{
              background: 'rgba(251,191,36,0.08)',
              border: '1px solid rgba(251,191,36,0.2)',
              color: '#fbbf24',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(251,191,36,0.14)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(251,191,36,0.08)';
            }}
          >
            <Package size={15} />
            View on npm
          </a>
        </div>
      </div>
    </Section>
  );
}
