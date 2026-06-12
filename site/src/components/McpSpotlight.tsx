import { Bot, Zap, FileText } from 'lucide-react';
import Section from './Section';
import CopyButton from './CopyButton';

const mcpConfig = `{
  "mcpServers": {
    "appatlas": {
      "command": "npx",
      "args": ["appatlas", "mcp", "."]
    }
  }
}`;

export default function McpSpotlight() {
  return (
    <Section id="mcp" className="py-28 px-6">
      <div
        className="max-w-6xl mx-auto rounded-3xl overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, rgba(167,139,250,0.06) 0%, rgba(45,212,191,0.04) 100%)',
          border: '1px solid rgba(167,139,250,0.15)',
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-0">
          {/* Left: copy */}
          <div className="p-10 lg:p-14">
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono mb-8"
              style={{
                background: 'rgba(167,139,250,0.12)',
                border: '1px solid rgba(167,139,250,0.25)',
                color: '#a78bfa',
              }}
            >
              <Bot size={11} />
              MCP Server
            </div>

            <h2
              className="font-display font-bold mb-4 leading-tight"
              style={{
                fontSize: 'clamp(1.8rem, 3.5vw, 2.6rem)',
                color: '#e7e9f0',
                letterSpacing: '-0.02em',
              }}
            >
              Plug your architecture
              <br />
              into Claude &amp; Cursor
            </h2>

            <p className="text-base leading-relaxed mb-8" style={{ color: '#868c9e' }}>
              AppAtlas ships a built-in MCP server that exposes your full architecture graph to
              AI agents. Ask Claude to explain any subsystem, trace request flows, or generate
              AI rules for your project.
            </p>

            <div className="space-y-4">
              {[
                { icon: Zap, label: '`explain_subsystem` prompt', desc: 'Ask about any module or route in natural language' },
                { icon: FileText, label: '`appatlas rules` generation', desc: 'Write architecture context into CLAUDE.md, .cursorrules, AGENTS.md' },
              ].map((item, i) => {
                const Icon = item.icon;
                return (
                  <div key={i} className="flex items-start gap-3">
                    <div
                      className="w-7 h-7 rounded-lg flex items-center justify-center mt-0.5 flex-shrink-0"
                      style={{
                        background: 'rgba(167,139,250,0.1)',
                        border: '1px solid rgba(167,139,250,0.2)',
                      }}
                    >
                      <Icon size={13} style={{ color: '#a78bfa' }} />
                    </div>
                    <div>
                      <p className="text-sm font-mono font-medium" style={{ color: '#e7e9f0' }}>
                        {item.label}
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: '#565d70' }}>
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: code block */}
          <div className="p-10 lg:p-14 lg:border-l" style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
            <p className="text-xs font-mono mb-4" style={{ color: '#565d70' }}>
              claude_desktop_config.json
            </p>
            <div
              className="rounded-xl overflow-hidden"
              style={{
                background: 'rgba(0,0,0,0.4)',
                border: '1px solid rgba(255,255,255,0.07)',
              }}
            >
              <div
                className="flex items-center justify-between px-4 py-3"
                style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
              >
                <span className="text-xs font-mono" style={{ color: '#565d70' }}>
                  Add to your MCP config
                </span>
                <CopyButton text={mcpConfig} />
              </div>
              <pre
                className="p-4 text-xs leading-relaxed overflow-x-auto"
                style={{ fontFamily: 'var(--font-mono)', color: '#e7e9f0' }}
              >
                <code>
                  <span style={{ color: '#565d70' }}>{'{'}</span>{'\n'}
                  {'  '}<span style={{ color: '#a78bfa' }}>"mcpServers"</span>
                  <span style={{ color: '#565d70' }}>: {'{'}</span>{'\n'}
                  {'    '}<span style={{ color: '#2dd4bf' }}>"appatlas"</span>
                  <span style={{ color: '#565d70' }}>: {'{'}</span>{'\n'}
                  {'      '}<span style={{ color: '#38bdf8' }}>"command"</span>
                  <span style={{ color: '#565d70' }}>: </span>
                  <span style={{ color: '#fbbf24' }}>"npx"</span>
                  <span style={{ color: '#565d70' }}>,</span>{'\n'}
                  {'      '}<span style={{ color: '#38bdf8' }}>"args"</span>
                  <span style={{ color: '#565d70' }}>: [</span>
                  <span style={{ color: '#fbbf24' }}>"appatlas"</span>
                  <span style={{ color: '#565d70' }}>, </span>
                  <span style={{ color: '#fbbf24' }}>"mcp"</span>
                  <span style={{ color: '#565d70' }}>, </span>
                  <span style={{ color: '#fbbf24' }}>"."</span>
                  <span style={{ color: '#565d70' }}>]</span>{'\n'}
                  {'    '}<span style={{ color: '#565d70' }}>{'}'}</span>{'\n'}
                  {'  '}<span style={{ color: '#565d70' }}>{'}'}</span>{'\n'}
                  <span style={{ color: '#565d70' }}>{'}'}</span>
                </code>
              </pre>
            </div>

            <p
              className="text-xs mt-4 font-mono"
              style={{ color: '#565d70' }}
            >
              Works with Claude Desktop · Cursor · any MCP-compatible client
            </p>
          </div>
        </div>
      </div>
    </Section>
  );
}
