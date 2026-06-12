import { useEffect, useState } from 'react';
import { GitFork, Package } from 'lucide-react';

export default function Nav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 transition-all duration-300"
      style={{
        background: scrolled ? 'rgba(7, 8, 12, 0.85)' : 'transparent',
        backdropFilter: scrolled ? 'blur(16px) saturate(140%)' : 'none',
        borderBottom: scrolled ? '1px solid rgba(255,255,255,0.07)' : '1px solid transparent',
      }}
    >
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo + Wordmark */}
        <a
          href="#"
          className="flex items-center gap-2 font-display font-semibold text-lg tracking-tight"
          style={{ color: '#e7e9f0' }}
        >
          <img src="/logo.svg" alt="AppAtlas" width={28} height={28} />
          App<span style={{ color: '#2dd4bf' }}>Atlas</span>
        </a>

        {/* Nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
          {['Features', 'How it works', 'MCP'].map((item) => (
            <a
              key={item}
              href={`#${item.toLowerCase().replace(/\s+/g, '-')}`}
              className="text-sm font-medium transition-colors duration-200"
              style={{ color: '#868c9e' }}
              onMouseEnter={(e) => (e.currentTarget.style.color = '#e7e9f0')}
              onMouseLeave={(e) => (e.currentTarget.style.color = '#868c9e')}
            >
              {item}
            </a>
          ))}
        </nav>

        {/* CTAs */}
        <div className="flex items-center gap-3">
          {/* npm shield */}
          <a
            href="https://www.npmjs.com/package/appatlas"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono transition-all duration-200"
            style={{
              background: 'rgba(251, 191, 36, 0.08)',
              border: '1px solid rgba(251, 191, 36, 0.2)',
              color: '#fbbf24',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(251, 191, 36, 0.14)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(251, 191, 36, 0.08)';
            }}
          >
            <Package size={11} />
            npm
          </a>

          <a
            href="https://github.com/zharmedia386/app-atlas"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#e7e9f0',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.1)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.06)';
            }}
          >
            <GitFork size={12} />
            GitHub
          </a>
        </div>
      </div>
    </header>
  );
}
