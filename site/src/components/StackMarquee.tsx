import { Database } from 'lucide-react';

interface StackItem {
  label: string;
  slug: string | null; // null = no Simple Icons entry; render icon fallback
  color: string;
}

const frameworks: StackItem[] = [
  { label: 'NestJS',  slug: 'nestjs',    color: '#e0234e' },
  { label: 'Express', slug: 'express',   color: '#868c9e' },
  { label: 'Fastify', slug: 'fastify',   color: '#00b4d8' },
  { label: 'Hono',    slug: 'hono',      color: '#e36002' },
  { label: 'Next.js', slug: 'nextdotjs', color: '#e7e9f0' },
];

const orms: StackItem[] = [
  { label: 'Prisma',    slug: 'prisma',    color: '#5a67d8' },
  { label: 'TypeORM',   slug: null,        color: '#e07b39' }, // no Simple Icons entry
  { label: 'Sequelize', slug: 'sequelize', color: '#52b0e7' },
  { label: 'Drizzle',   slug: 'drizzle',   color: '#c5f74f' },
];

interface ChipProps {
  item: StackItem;
}

function Chip({ item }: ChipProps) {
  return (
    <span
      className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-mono font-medium tracking-wide whitespace-nowrap"
      style={{
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(255,255,255,0.08)',
        color: item.color,
      }}
    >
      {item.slug !== null ? (
        <img
          src={`/icons/${item.slug}.svg`}
          alt={item.label}
          width={16}
          height={16}
          style={{ opacity: 0.85 }}
        />
      ) : (
        <Database size={14} style={{ color: item.color, opacity: 0.75 }} />
      )}
      {item.label}
    </span>
  );
}

export default function StackMarquee() {
  // The CSS keyframe translates -50%, so each track must be two identical halves.
  // Repeat the set enough that ONE half already overflows the viewport — that way
  // the row always fills edge-to-edge (reads centered/continuous, no left gap).
  const repeat = <T,>(arr: T[], n: number): T[] =>
    Array.from({ length: n }, () => arr).flat();
  const fwHalf = repeat(frameworks, 3);
  const ormHalf = repeat(orms, 4);
  const frameworksRow = [...fwHalf, ...fwHalf];
  const ormsRow = [...ormHalf, ...ormHalf];

  return (
    <div
      className="py-10 overflow-hidden space-y-4"
      style={{
        borderTop: '1px solid rgba(255,255,255,0.06)',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}
      aria-label="Supported frameworks and ORMs"
    >
      {/* Label row */}
      <div className="text-center mb-1">
        <span
          className="text-xs font-mono tracking-widest uppercase"
          style={{ color: '#565d70' }}
        >
          Frameworks &amp; ORMs
        </span>
      </div>

      {/* Frameworks row */}
      <div
        className="marquee-track flex items-center gap-4"
        style={{ width: 'max-content' }}
      >
        {frameworksRow.map((item, i) => (
          <Chip key={i} item={item} />
        ))}
      </div>

      {/* ORMs row — reverse direction for visual depth */}
      <div
        className="marquee-track-reverse flex items-center gap-4"
        style={{ width: 'max-content' }}
      >
        {ormsRow.map((item, i) => (
          <Chip key={i} item={item} />
        ))}
      </div>
    </div>
  );
}
