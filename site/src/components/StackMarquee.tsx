export default function StackMarquee() {
  const frameworks = [
    { label: 'NestJS', color: '#e0234e' },
    { label: 'Express', color: '#868c9e' },
    { label: 'Fastify', color: '#00b4d8' },
    { label: 'Hono', color: '#e36002' },
    { label: 'Next.js', color: '#e7e9f0' },
    { label: 'Prisma', color: '#5a67d8' },
    { label: 'TypeORM', color: '#e07b39' },
    { label: 'Sequelize', color: '#52b0e7' },
    { label: 'Drizzle', color: '#c5f74f' },
  ];

  // Duplicate for seamless loop
  const items = [...frameworks, ...frameworks];

  return (
    <div
      className="py-10 overflow-hidden"
      style={{ borderTop: '1px solid rgba(255,255,255,0.06)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}
      aria-label="Supported frameworks and ORMs"
    >
      <div
        className="marquee-track flex items-center gap-4"
        style={{ width: 'max-content' }}
      >
        {items.map((item, i) => (
          <span
            key={i}
            className="inline-flex items-center px-4 py-2 rounded-full text-xs font-mono font-medium tracking-wide whitespace-nowrap"
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
              color: item.color,
            }}
          >
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
