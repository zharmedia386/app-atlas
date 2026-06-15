import { useEffect, useRef, useState, type RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Image, FileImage, FileCode, Bot } from 'lucide-react';
import { fetchExport } from '../api';
import type { NodeType } from '../types';
import { cn } from '../lib/utils';

type View = 'graph' | 'health' | 'files' | 'compliance' | 'system' | 'features' | 'api' | 'flows' | 'flow' | NodeType;

interface ExportMenuProps {
  containerRef: RefObject<HTMLDivElement | null>;
  view: View;
}

export function ExportMenu({ containerRef, view }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle');
  const [contextCopyState, setContextCopyState] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle');
  const menuRef = useRef<HTMLDivElement>(null);
  const isGraphView = view === 'graph';

  // Close on outside click or Esc
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onPointer = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  async function copyText(text: string) {
    // navigator.clipboard needs a secure context + focus and can reject; fall
    // back to a hidden textarea + execCommand so copy works everywhere.
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        /* fall through to legacy path */
      }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (!ok) throw new Error('copy failed');
  }

  function triggerDownload(dataUrl: string, filename: string) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
  }

  async function downloadPng() {
    if (!containerRef.current) return;
    setOpen(false);
    const { toPng } = await import('html-to-image'); // deferred — keeps it out of the initial bundle
    const dataUrl = await toPng(containerRef.current, { backgroundColor: '#07080c' });
    triggerDownload(dataUrl, 'appatlas-graph.png');
  }

  async function downloadSvg() {
    if (!containerRef.current) return;
    setOpen(false);
    const { toSvg } = await import('html-to-image');
    const dataUrl = await toSvg(containerRef.current, { backgroundColor: '#07080c' });
    triggerDownload(dataUrl, 'appatlas-graph.svg');
  }

  async function copyMermaid() {
    setCopyState('copying');
    try {
      const text = await fetchExport('mermaid');
      await copyText(text);
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 1500);
    } catch {
      setCopyState('error');
      setTimeout(() => setCopyState('idle'), 2000);
    }
    // keep the menu open so the Copied!/failed feedback is visible
  }

  async function copyContext() {
    setContextCopyState('copying');
    try {
      const text = await fetchExport('context');
      await copyText(text);
      setContextCopyState('copied');
      setTimeout(() => setContextCopyState('idle'), 1500);
    } catch {
      setContextCopyState('error');
      setTimeout(() => setContextCopyState('idle'), 2000);
    }
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'glass flex items-center gap-2 rounded-xl px-3 py-2',
          'text-sm font-medium text-muted transition-colors hover:text-fg',
        )}
      >
        <Download size={14} strokeWidth={2} />
        <span className="hidden sm:inline">Export</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            key="export-menu"
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="glass absolute right-0 top-full z-40 mt-2 w-52 overflow-hidden rounded-xl shadow-xl"
          >
            <div className="py-1">
              <MenuItem
                icon={<Image size={14} strokeWidth={2} />}
                label="Download PNG"
                disabled={!isGraphView}
                title={!isGraphView ? 'Switch to Graph view' : undefined}
                onClick={downloadPng}
              />
              <MenuItem
                icon={<FileImage size={14} strokeWidth={2} />}
                label="Download SVG"
                disabled={!isGraphView}
                title={!isGraphView ? 'Switch to Graph view' : undefined}
                onClick={downloadSvg}
              />
              <div className="mx-2 my-1 border-t border-line" />
              <MenuItem
                icon={<FileCode size={14} strokeWidth={2} />}
                label={
                  copyState === 'copied'
                    ? 'Copied!'
                    : copyState === 'error'
                      ? 'Copy failed'
                      : copyState === 'copying'
                        ? 'Copying…'
                        : 'Copy Mermaid'
                }
                disabled={copyState === 'copying'}
                onClick={copyMermaid}
              />
              <MenuItem
                icon={<Bot size={14} strokeWidth={2} />}
                label={
                  contextCopyState === 'copied'
                    ? 'Copied!'
                    : contextCopyState === 'error'
                      ? 'Copy failed'
                      : contextCopyState === 'copying'
                        ? 'Copying…'
                        : 'Copy LLM context'
                }
                disabled={contextCopyState === 'copying'}
                onClick={copyContext}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface MenuItemProps {
  icon: React.ReactNode;
  label: string;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
}

function MenuItem({ icon, label, disabled, title, onClick }: MenuItemProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'flex w-full items-center gap-2.5 px-3.5 py-2 text-left',
        'font-sans text-[13px] transition-colors duration-75',
        disabled
          ? 'cursor-not-allowed text-faint'
          : 'text-muted hover:bg-white/[0.05] hover:text-fg',
      )}
    >
      <span className="shrink-0">{icon}</span>
      {label}
    </button>
  );
}
