import Section from './Section';
import CopyButton from './CopyButton';

const steps = [
  {
    number: '01',
    title: 'Scan',
    desc: 'Point AppAtlas at your project. It statically analyzes routes, services, controllers, and DB queries — no runtime needed.',
    command: 'npx appatlas scan .',
    accent: '#2dd4bf',
  },
  {
    number: '02',
    title: 'Graph',
    desc: 'An interactive architecture graph is built locally. Filter by layer, search any node, visualize dependencies at a glance.',
    command: 'npx appatlas serve .',
    accent: '#a78bfa',
  },
  {
    number: '03',
    title: 'Explore',
    desc: 'Drill into any route for a sequence diagram. Run compliance checks. Export to Mermaid or PNG. Integrate with Claude via MCP.',
    command: 'npx appatlas check .',
    accent: '#38bdf8',
  },
];

export default function HowItWorks() {
  return (
    <Section id="how-it-works" className="py-28 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <p
            className="text-xs font-mono tracking-[0.2em] uppercase mb-4"
            style={{ color: '#a78bfa' }}
          >
            Workflow
          </p>
          <h2
            className="font-display font-bold mb-4"
            style={{
              fontSize: 'clamp(2rem, 4vw, 3rem)',
              color: '#e7e9f0',
              letterSpacing: '-0.02em',
            }}
          >
            Three commands to clarity
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((step, i) => (
            <div
              key={i}
              className="relative p-8 rounded-2xl"
              style={{
                background: 'rgba(255,255,255,0.025)',
                border: '1px solid rgba(255,255,255,0.07)',
              }}
            >
              {/* Step number */}
              <div
                className="font-display font-bold text-5xl mb-6 leading-none"
                style={{
                  color: step.accent,
                  opacity: 0.15,
                  letterSpacing: '-0.04em',
                }}
              >
                {step.number}
              </div>

              {/* Connector line */}
              {i < steps.length - 1 && (
                <div
                  aria-hidden="true"
                  className="hidden md:block absolute top-12 -right-3 w-6 h-px"
                  style={{ background: 'rgba(255,255,255,0.1)' }}
                />
              )}

              <h3
                className="font-display font-semibold text-xl mb-3"
                style={{ color: '#e7e9f0' }}
              >
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed mb-6" style={{ color: '#565d70' }}>
                {step.desc}
              </p>

              {/* Command chip */}
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-lg"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <span
                  className="font-mono text-xs flex-1 truncate"
                  style={{ color: step.accent }}
                >
                  {step.command}
                </span>
                <CopyButton text={step.command} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
