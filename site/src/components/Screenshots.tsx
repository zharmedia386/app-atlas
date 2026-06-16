import Section from './Section';

const shots = [
  {
    src: './system-design.png',
    alt: 'AppAtlas System Design — tech-stack interaction diagram (frontend, API, database, cache, storage)',
    caption: 'System Design',
    desc: 'How your tech stack actually talks — frontend, API, DB, cache, storage',
    accent: '#2dd4bf',
  },
  {
    src: './sequence.png',
    alt: 'AppAtlas sequence diagram rendered as Mermaid — request call chain from route to service to table',
    caption: 'Sequence Diagram',
    desc: 'Per-route call chains, rendered as Mermaid',
    accent: '#a78bfa',
  },
  {
    src: './detail-panel.png',
    alt: 'AppAtlas detail panel showing route metadata, sequence diagram, and API test workbench',
    caption: 'Detail Panel',
    desc: 'Route metadata, source, sequence, and an API-test workbench in one pane',
    accent: '#38bdf8',
  },
  {
    src: './files.png',
    alt: 'AppAtlas Files view — vertical directory tree with imports and importers',
    caption: 'Files',
    desc: 'Readable directory tree with imports / imported-by and cycle detection',
    accent: '#fbbf24',
  },
  {
    src: './command-palette.png',
    alt: 'AppAtlas command palette — ⌘K search across all routes and nodes',
    caption: '⌘K Command Palette',
    desc: 'Jump to any route, service, or node instantly',
    accent: '#2dd4bf',
  },
  {
    src: './dashboard.png',
    alt: 'AppAtlas architecture graph — interactive React Flow dashboard',
    caption: 'Architecture Graph',
    desc: 'The full interactive graph — search, focus, layouts, light/dark',
    accent: '#a78bfa',
  },
];

export default function Screenshots() {
  return (
    <Section className="py-28 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <p
            className="text-xs font-mono tracking-[0.2em] uppercase mb-4"
            style={{ color: '#38bdf8' }}
          >
            Interface
          </p>
          <h2
            className="font-display font-bold mb-4"
            style={{
              fontSize: 'clamp(2rem, 4vw, 3rem)',
              color: '#e7e9f0',
              letterSpacing: '-0.02em',
            }}
          >
            Thoughtfully crafted
          </h2>
          <p className="text-base max-w-xl mx-auto" style={{ color: '#868c9e' }}>
            Every interaction is designed for speed. No clutter, no configuration fog.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {shots.map((shot, i) => (
            <div key={i} className="group">
              <div
                className="rounded-xl overflow-hidden mb-4 relative"
                style={{
                  border: `1px solid rgba(255,255,255,0.07)`,
                  boxShadow: `0 24px 48px rgba(0,0,0,0.5), 0 0 60px ${shot.accent}0d`,
                  transition: 'box-shadow 0.3s ease',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.boxShadow = `0 32px 64px rgba(0,0,0,0.6), 0 0 80px ${shot.accent}18`;
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.boxShadow = `0 24px 48px rgba(0,0,0,0.5), 0 0 60px ${shot.accent}0d`;
                }}
              >
                <img
                  src={shot.src}
                  alt={shot.alt}
                  className="w-full block"
                  style={{ display: 'block' }}
                  loading="lazy"
                />
              </div>
              <div>
                <p
                  className="font-display font-semibold text-sm mb-1"
                  style={{ color: shot.accent }}
                >
                  {shot.caption}
                </p>
                <p className="text-sm" style={{ color: '#565d70' }}>
                  {shot.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
