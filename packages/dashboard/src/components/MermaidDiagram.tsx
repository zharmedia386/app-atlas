import { useEffect, useRef, useState } from 'react';

// Module-level flag so we only call mermaid.initialize() once per page load.
let _initialized = false;

let _idCounter = 0;
function uniqueId(): string {
  return `mermaid-diagram-${++_idCounter}`;
}

interface Props {
  code: string;
}

export function MermaidDiagram({ code }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');

    async function render() {
      try {
        // Lazy-load mermaid — emitted as a separate chunk by Vite
        const mermaid = (await import('mermaid')).default;

        if (!_initialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: 'dark',
            securityLevel: 'strict',
            fontFamily: 'monospace',
          });
          _initialized = true;
        }

        const id = uniqueId();
        const { svg } = await mermaid.render(id, code);

        if (!cancelled && containerRef.current) {
          containerRef.current.innerHTML = svg;
          setStatus('ok');
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'render failed');
          setStatus('error');
        }
      }
    }

    void render();
    return () => { cancelled = true; };
  }, [code]);

  return (
    <div
      className="overflow-auto rounded-xl border border-line bg-[#06070a]"
      style={{ maxHeight: '480px' }}
    >
      {status === 'loading' && (
        <div className="p-4 font-mono text-xs text-faint">Rendering diagram…</div>
      )}
      {status === 'error' && (
        <div className="p-4 font-mono text-xs text-[#f87171]">
          Failed to render diagram{errorMsg ? `: ${errorMsg}` : '.'}
        </div>
      )}
      {/* SVG container — horizontally + vertically scrollable; max-width none so large diagrams scroll */}
      <div
        ref={containerRef}
        className={status === 'ok' ? 'overflow-auto p-2' : 'hidden'}
        style={{ minWidth: 0 }}
      >
        {/* SVG injected here via innerHTML */}
      </div>
    </div>
  );
}
