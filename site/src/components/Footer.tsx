import { GitFork, Package } from 'lucide-react';

export default function Footer() {
  return (
    <footer
      className="py-12 px-6"
      style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
    >
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
        {/* Left: wordmark + legal */}
        <div>
          <div
            className="flex items-center gap-2 font-display font-semibold text-base mb-2"
            style={{ color: '#e7e9f0' }}
          >
            <img src="/logo.svg" alt="AppAtlas" width={24} height={24} />
            App<span style={{ color: '#2dd4bf' }}>Atlas</span>
          </div>
          <p className="text-xs" style={{ color: '#565d70' }}>
            MIT © M Azhar Alauddin
          </p>
          <p
            className="text-xs mt-1 font-mono tracking-wide"
            style={{ color: '#565d70' }}
          >
            No AI baked in · No API keys · 100% local · BYO agent via MCP
          </p>
        </div>

        {/* Center links */}
        <nav className="flex items-center gap-6" aria-label="Footer navigation">
          <a
            href="https://github.com/zharmedia386/app-atlas"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs transition-colors duration-200"
            style={{ color: '#565d70' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#e7e9f0')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#565d70')}
          >
            <GitFork size={12} />
            GitHub
          </a>
          <a
            href="https://www.npmjs.com/package/appatlas"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs transition-colors duration-200"
            style={{ color: '#565d70' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#e7e9f0')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#565d70')}
          >
            <Package size={12} />
            npm
          </a>
          <a
            href="https://github.com/zharmedia386/app-atlas#readme"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs transition-colors duration-200"
            style={{ color: '#565d70' }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#e7e9f0')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#565d70')}
          >
            Docs / README
          </a>
        </nav>
      </div>
    </footer>
  );
}
