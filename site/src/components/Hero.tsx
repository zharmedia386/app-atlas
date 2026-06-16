import { useEffect, useRef, useState } from 'react';
import { ArrowRight, GitFork, Volume2, VolumeX } from 'lucide-react';
import CopyButton from './CopyButton';

export default function Hero() {
  const heroRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);

  // Try to start with sound; browsers that block unmuted autoplay keep it
  // muted until the first click on the toggle.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = false;
    v.play().then(() => setMuted(false)).catch(() => {
      v.muted = true;
      setMuted(true);
    });
  }, []);

  const toggleSound = () => {
    const v = videoRef.current;
    if (!v) return;
    const next = !muted;
    v.muted = next;
    if (!next) v.play().catch(() => {});
    setMuted(next);
  };

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    // Staggered entrance
    const children = el.querySelectorAll('[data-hero-item]');
    children.forEach((child, i) => {
      const item = child as HTMLElement;
      item.style.opacity = '0';
      item.style.transform = 'translateY(20px)';
      setTimeout(() => {
        item.style.transition = 'opacity 0.7s ease, transform 0.7s ease';
        item.style.opacity = '1';
        item.style.transform = 'translateY(0)';
      }, 150 + i * 120);
    });
  }, []);

  return (
    <div
      ref={heroRef}
      className="relative min-h-screen flex flex-col items-center justify-center px-6 pt-24 pb-16"
    >
      {/* Centered glow orb behind hero */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '20%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '600px',
          height: '400px',
          borderRadius: '50%',
          background: 'radial-gradient(ellipse, rgba(45,212,191,0.07) 0%, transparent 70%)',
          pointerEvents: 'none',
          animation: 'glow-pulse 4s ease-in-out infinite',
        }}
      />

      <div className="relative max-w-4xl mx-auto text-center">
        {/* Kicker badge */}
        <div data-hero-item className="inline-flex items-center gap-2 mb-8">
          <span
            className="px-3 py-1 rounded-full text-xs font-mono tracking-wide"
            style={{
              background: 'rgba(45, 212, 191, 0.1)',
              border: '1px solid rgba(45, 212, 191, 0.2)',
              color: '#2dd4bf',
            }}
          >
            Architecture Observability for JS/TS
          </span>
        </div>

        {/* Main headline */}
        <h1
          data-hero-item
          className="font-display font-bold leading-[1.05] tracking-tight mb-6"
          style={{
            fontSize: 'clamp(2.8rem, 7vw, 5.5rem)',
            color: '#e7e9f0',
            letterSpacing: '-0.02em',
          }}
        >
          Understand your{' '}
          <span
            style={{
              background: 'linear-gradient(135deg, #2dd4bf 0%, #38bdf8 50%, #a78bfa 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            application
          </span>
          <br />
          instantly.
        </h1>

        {/* Subhead */}
        <p
          data-hero-item
          className="text-lg leading-relaxed max-w-2xl mx-auto mb-4"
          style={{ color: '#868c9e' }}
        >
          AppAtlas scans your NestJS, Express, Fastify, Hono, or Next.js codebase into an
          interactive architecture graph — routes, dependencies, health scores, and more.
          No AI baked in. No API keys. 100% local — bring your own coding agent over MCP
          for optional AI narration.
        </p>

        {/* Kicker line */}
        <p
          data-hero-item
          className="text-sm mb-10 font-medium"
          style={{ color: '#565d70' }}
        >
          Swagger answers{' '}
          <em className="not-italic" style={{ color: '#868c9e' }}>what APIs exist</em>
          {' '}—{' '}
          AppAtlas answers{' '}
          <em className="not-italic" style={{ color: '#2dd4bf' }}>how your app actually works.</em>
        </p>

        {/* CTA buttons */}
        <div
          data-hero-item
          className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-8"
        >
          <a
            href="#install"
            className="group flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm transition-all duration-200"
            style={{
              background: 'linear-gradient(135deg, #2dd4bf, #38bdf8)',
              color: '#07080c',
              boxShadow: '0 0 24px rgba(45, 212, 191, 0.25)',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.boxShadow = '0 0 36px rgba(45, 212, 191, 0.40)';
              (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.boxShadow = '0 0 24px rgba(45, 212, 191, 0.25)';
              (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
            }}
          >
            Get started
            <ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-0.5" />
          </a>

          <a
            href="https://github.com/zharmedia386/app-atlas"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm transition-all duration-200"
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#e7e9f0',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.08)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.05)';
            }}
          >
            <GitFork size={15} />
            View on GitHub
          </a>
        </div>

        {/* Quick-start code chip */}
        <div data-hero-item className="flex justify-center mb-16">
          <div className="code-chip text-sm" style={{ color: '#e7e9f0' }}>
            <span style={{ color: '#565d70', userSelect: 'none' }}>$</span>
            <span style={{ color: '#2dd4bf' }}>npx</span>
            <span> appatlas scan .</span>
            <CopyButton text="npx appatlas scan ." />
          </div>
        </div>

        {/* Dashboard screenshot in browser frame */}
        <div data-hero-item className="relative max-w-5xl mx-auto">
          {/* Glow behind screenshot */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: '-40px',
              background: 'radial-gradient(ellipse at 50% 50%, rgba(45,212,191,0.08), rgba(167,139,250,0.06), transparent 70%)',
              filter: 'blur(20px)',
              pointerEvents: 'none',
            }}
          />
          <div className="browser-frame relative">
            {/* Browser chrome */}
            <div className="browser-chrome">
              <div className="browser-dot" style={{ background: '#ff5f57' }} />
              <div className="browser-dot" style={{ background: '#ffbd2e' }} />
              <div className="browser-dot" style={{ background: '#28c840' }} />
              <div
                className="ml-4 flex-1 rounded-md px-3 py-1 text-xs font-mono"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  color: '#565d70',
                  maxWidth: '280px',
                }}
              >
                localhost:3000 — AppAtlas
              </div>
            </div>
            <video
              ref={videoRef}
              src="./demo.mp4"
              poster="./demo-poster.jpg"
              autoPlay
              muted={muted}
              loop
              playsInline
              className="w-full block"
              style={{ maxHeight: '520px', objectFit: 'cover', objectPosition: 'top' }}
            />
            <button
              onClick={toggleSound}
              aria-label={muted ? 'Unmute demo' : 'Mute demo'}
              className="absolute flex items-center gap-2 rounded-full text-xs font-mono font-medium transition-colors"
              style={{
                bottom: '16px',
                right: '16px',
                padding: '8px 14px',
                color: muted ? '#07080c' : '#e7e9f0',
                background: muted ? '#2dd4bf' : 'rgba(7,8,12,0.7)',
                border: '1px solid rgba(255,255,255,0.14)',
                backdropFilter: 'blur(8px)',
              }}
            >
              {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              {muted ? 'Sound off' : 'Sound on'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
