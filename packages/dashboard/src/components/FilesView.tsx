import { useMemo, useState, useCallback } from 'react';
import {
  FolderTree,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  FileCode,
  Search,
  X,
} from 'lucide-react';
import type { Graph, FileGraph, FileNode } from '../types';
import { cn } from '../lib/utils';

const TEAL = '#2dd4bf';
const RED = '#f87171';

// ---- Types ------------------------------------------------------------------

interface FilesViewProps {
  graph: Graph;
}

interface TreeFile {
  kind: 'file';
  name: string;
  path: string; // full relative path (== id)
  node: FileNode;
}

interface TreeFolder {
  kind: 'folder';
  name: string;
  path: string; // folder path prefix
  children: TreeEntry[];
}

type TreeEntry = TreeFolder | TreeFile;

// ---- Helpers ----------------------------------------------------------------

function basename(filePath: string): string {
  return filePath.split('/').pop() ?? filePath;
}

function buildCycleSet(cycles: string[][]): Set<string> {
  const s = new Set<string>();
  for (const cycle of cycles) {
    for (const id of cycle) s.add(id);
  }
  return s;
}

/** Build a nested folder/file tree from flat file nodes. */
function buildTree(nodes: FileNode[]): TreeEntry[] {
  const root: TreeFolder = { kind: 'folder', name: '', path: '', children: [] };

  for (const node of nodes) {
    const parts = node.path.split('/').filter(Boolean);
    let current = root;
    let accumulated = '';

    for (let i = 0; i < parts.length - 1; i++) {
      const segment = parts[i];
      accumulated = accumulated ? `${accumulated}/${segment}` : segment;

      let folder = current.children.find(
        (c): c is TreeFolder => c.kind === 'folder' && c.name === segment,
      );
      if (!folder) {
        folder = { kind: 'folder', name: segment, path: accumulated, children: [] };
        current.children.push(folder);
      }
      current = folder;
    }

    const fileName = parts[parts.length - 1] ?? node.path;
    current.children.push({ kind: 'file', name: fileName, path: node.path, node });
  }

  sortTree(root);
  return root.children;
}

/** Folders first, then alphabetical. */
function sortTree(folder: TreeFolder): void {
  folder.children.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const child of folder.children) {
    if (child.kind === 'folder') sortTree(child);
  }
}

/** Count total leaf files under a tree entry. */
function countFiles(entry: TreeEntry): number {
  if (entry.kind === 'file') return 1;
  return entry.children.reduce((acc, c) => acc + countFiles(c), 0);
}

/** Depth of the tree (0-indexed from entry). */
function treeDepth(entry: TreeEntry): number {
  if (entry.kind === 'file') return 0;
  if (entry.children.length === 0) return 1;
  return 1 + Math.max(...entry.children.map(treeDepth));
}

/** Collect all file paths (recursively) under an entry. */
function collectPaths(entry: TreeEntry): string[] {
  if (entry.kind === 'file') return [entry.path];
  return entry.children.flatMap(collectPaths);
}

/** Does this entry or any descendant match the search query? */
function entryMatches(entry: TreeEntry, query: string): boolean {
  const lq = query.toLowerCase();
  if (entry.kind === 'file') return entry.path.toLowerCase().includes(lq);
  return entry.children.some((c) => entryMatches(c, query));
}

// ---- Stat chip --------------------------------------------------------------

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div
      className={cn('flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono text-[11px]')}
      style={{ background: `${color}12`, border: `1px solid ${color}30`, color }}
    >
      <span className="tabular-nums font-semibold">{value}</span>
      <span className="text-[10px] opacity-70">{label}</span>
    </div>
  );
}

// ---- Cycle list panel -------------------------------------------------------

function CyclePanel({ cycles }: { cycles: string[][] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-t border-line">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-white/[0.03] transition-colors"
      >
        <AlertTriangle size={12} style={{ color: RED }} />
        <span className="font-mono text-[11px]" style={{ color: RED }}>
          {cycles.length} circular dep{cycles.length !== 1 ? 's' : ''}
        </span>
        <span className="ml-auto">
          {open ? (
            <ChevronDown size={12} className="text-faint" />
          ) : (
            <ChevronRight size={12} className="text-faint" />
          )}
        </span>
      </button>

      {open && (
        <div className="max-h-40 overflow-y-auto border-t border-line px-4 pb-3 pt-2">
          {cycles.map((cycle, i) => (
            <div key={i} className="mb-1.5 last:mb-0">
              <p className="font-mono text-[10px] text-faint">
                {[...cycle, cycle[0]].map(basename).join(' → ')}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- Tree node components ---------------------------------------------------

interface FolderRowProps {
  entry: TreeFolder;
  depth: number;
  cycleSet: Set<string>;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  selectedPath: string | null;
  onSelect: (path: string) => void;
  searchQuery: string;
}

function FolderRow({
  entry,
  depth,
  cycleSet,
  expanded,
  onToggle,
  selectedPath,
  onSelect,
  searchQuery,
}: FolderRowProps) {
  const isOpen = expanded.has(entry.path);
  const fileCount = countFiles(entry);
  const hasCycleChild = collectPaths(entry).some((p) => cycleSet.has(p));

  const visibleChildren = searchQuery
    ? entry.children.filter((c) => entryMatches(c, searchQuery))
    : entry.children;

  if (searchQuery && visibleChildren.length === 0) return null;

  return (
    <div>
      <button
        onClick={() => onToggle(entry.path)}
        className={cn(
          'flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left transition-colors',
          'hover:bg-white/[0.05] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/20',
        )}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        <span className="shrink-0 text-faint" style={{ width: 14 }}>
          {isOpen ? (
            <ChevronDown size={12} />
          ) : (
            <ChevronRight size={12} />
          )}
        </span>
        <span className="shrink-0" style={{ color: isOpen ? TEAL : '#94a3b8' }}>
          {isOpen ? <FolderOpen size={13} /> : <Folder size={13} />}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-fg/80">
          {entry.name}
        </span>
        {hasCycleChild && (
          <span
            className="ml-1 h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: RED, boxShadow: `0 0 4px ${RED}88` }}
            title="Contains files in a circular dependency"
          />
        )}
        <span
          className="ml-1.5 shrink-0 rounded px-1 font-mono text-[9px] tabular-nums"
          style={{ background: '#ffffff0a', color: '#565d70' }}
        >
          {fileCount}
        </span>
      </button>

      {isOpen && (
        <div>
          {visibleChildren.map((child) =>
            child.kind === 'folder' ? (
              <FolderRow
                key={child.path}
                entry={child}
                depth={depth + 1}
                cycleSet={cycleSet}
                expanded={expanded}
                onToggle={onToggle}
                selectedPath={selectedPath}
                onSelect={onSelect}
                searchQuery={searchQuery}
              />
            ) : (
              <FileRow
                key={child.path}
                entry={child}
                depth={depth + 1}
                cycleSet={cycleSet}
                isSelected={selectedPath === child.path}
                onSelect={onSelect}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}

interface FileRowProps {
  entry: TreeFile;
  depth: number;
  cycleSet: Set<string>;
  isSelected: boolean;
  onSelect: (path: string) => void;
}

function FileRow({ entry, depth, cycleSet, isSelected, onSelect }: FileRowProps) {
  const isCycle = cycleSet.has(entry.path);

  return (
    <button
      onClick={() => onSelect(entry.path)}
      title={entry.path}
      className={cn(
        'flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left transition-colors',
        'focus:outline-none focus-visible:ring-1 focus-visible:ring-white/20',
        isSelected
          ? 'bg-white/[0.08] ring-1 ring-white/10'
          : 'hover:bg-white/[0.04]',
      )}
      style={{ paddingLeft: `${depth * 14 + 8}px` }}
    >
      <span className="shrink-0" style={{ width: 14 }} />
      <span className="shrink-0" style={{ color: isCycle ? RED : '#64748b' }}>
        <FileCode size={12} />
      </span>
      <span
        className="min-w-0 flex-1 truncate font-mono text-[11px]"
        style={{ color: isCycle ? RED : isSelected ? '#e6e8f0' : '#94a3b8' }}
      >
        {entry.name}
      </span>
      {isCycle && (
        <span
          className="ml-1 h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: RED, boxShadow: `0 0 4px ${RED}88` }}
          title="Part of a circular dependency"
        />
      )}
    </button>
  );
}

// ---- Directory tree pane ----------------------------------------------------

interface TreePaneProps {
  fileGraph: FileGraph;
  tree: TreeEntry[];
  cycleSet: Set<string>;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}

function TreePane({ fileGraph, tree, cycleSet, selectedPath, onSelect }: TreePaneProps) {
  const [searchQuery, setSearchQuery] = useState('');

  // Default expand: top 2 levels
  const defaultExpanded = useMemo(() => {
    const s = new Set<string>();
    function walk(entries: TreeEntry[], depth: number) {
      for (const e of entries) {
        if (e.kind === 'folder' && depth < 2) {
          s.add(e.path);
          walk(e.children, depth + 1);
        }
      }
    }
    walk(tree, 1);
    return s;
  }, [tree]);

  const [expanded, setExpanded] = useState<Set<string>>(defaultExpanded);

  // When searching, auto-expand folders that match
  const expandedWithSearch = useMemo(() => {
    if (!searchQuery) return expanded;
    const s = new Set(expanded);
    function walk(entries: TreeEntry[]) {
      for (const e of entries) {
        if (e.kind === 'folder') {
          if (entryMatches(e, searchQuery)) s.add(e.path);
          walk(e.children);
        }
      }
    }
    walk(tree);
    return s;
  }, [expanded, searchQuery, tree]);

  const toggle = useCallback((path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const filteredTree = searchQuery
    ? tree.filter((e) => entryMatches(e, searchQuery))
    : tree;

  return (
    <div className="flex h-full flex-col overflow-hidden border-r border-line">
      {/* Search box */}
      <div className="border-b border-line px-3 py-2">
        <div className="relative">
          <Search
            size={12}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter files…"
            className={cn(
              'w-full rounded-lg bg-white/[0.04] border border-line pl-7 pr-7 py-1.5',
              'font-mono text-[11px] text-fg placeholder:text-faint',
              'focus:outline-none focus:ring-1 focus:ring-white/20 focus:bg-white/[0.06]',
              'transition-colors',
            )}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-faint hover:text-fg transition-colors"
            >
              <X size={11} />
            </button>
          )}
        </div>
      </div>

      {/* Tree */}
      <div className="flex-1 overflow-y-auto py-1.5 px-1">
        {filteredTree.length === 0 ? (
          <p className="px-3 py-4 font-mono text-[11px] text-faint text-center">
            {searchQuery ? 'No files match.' : 'No files.'}
          </p>
        ) : (
          filteredTree.map((entry) =>
            entry.kind === 'folder' ? (
              <FolderRow
                key={entry.path}
                entry={entry}
                depth={1}
                cycleSet={cycleSet}
                expanded={expandedWithSearch}
                onToggle={toggle}
                selectedPath={selectedPath}
                onSelect={onSelect}
                searchQuery={searchQuery}
              />
            ) : (
              <FileRow
                key={entry.path}
                entry={entry}
                depth={1}
                cycleSet={cycleSet}
                isSelected={selectedPath === entry.path}
                onSelect={onSelect}
              />
            ),
          )
        )}
      </div>

      {/* Cycle list at the bottom */}
      {fileGraph.cycles.length > 0 && <CyclePanel cycles={fileGraph.cycles} />}
    </div>
  );
}

// ---- Selected-file detail panel ---------------------------------------------

interface DetailPaneProps {
  fileGraph: FileGraph;
  selectedPath: string | null;
  onSelect: (path: string) => void;
  cycleSet: Set<string>;
}

function DetailPane({ fileGraph, selectedPath, onSelect, cycleSet }: DetailPaneProps) {
  if (!selectedPath) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <FileCode size={28} className="text-faint" />
          <p className="font-mono text-xs text-faint max-w-[180px]">
            Select a file to see its imports and importers.
          </p>
        </div>
      </div>
    );
  }

  const selectedNode = fileGraph.nodes.find((n) => n.path === selectedPath);
  const isCycle = cycleSet.has(selectedPath);

  // Files this file imports (source === selectedPath → target)
  const imports = fileGraph.edges
    .filter((e) => e.source === selectedPath)
    .map((e) => e.target);

  // Files that import this file (target === selectedPath → source)
  const importedBy = fileGraph.edges
    .filter((e) => e.target === selectedPath)
    .map((e) => e.source);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* File header */}
      <div className="border-b border-line px-4 py-3">
        <div className="flex items-start gap-2.5">
          <span
            className="mt-0.5 shrink-0"
            style={{ color: isCycle ? RED : TEAL }}
          >
            <FileCode size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="break-all font-mono text-[12px] font-semibold leading-snug"
              style={{ color: isCycle ? RED : '#e6e8f0' }}
            >
              {selectedPath}
            </p>
            {selectedNode && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <MetaChip label={`${selectedNode.loc} LOC`} color={TEAL} />
                <MetaChip label={`${selectedNode.imports} imports`} color="#94a3b8" />
                <MetaChip label={`${selectedNode.exports} exports`} color="#94a3b8" />
                {isCycle && <MetaChip label="circular dep" color={RED} />}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Imports + Imported By */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        <DepSection
          title="Imports"
          count={imports.length}
          paths={imports}
          cycleSet={cycleSet}
          onSelect={onSelect}
          color={TEAL}
          emptyText="No outgoing imports."
          directionLabel="this file imports"
        />
        <DepSection
          title="Imported by"
          count={importedBy.length}
          paths={importedBy}
          cycleSet={cycleSet}
          onSelect={onSelect}
          color="#94a3b8"
          emptyText="Nothing imports this file."
          directionLabel="imports this file"
        />
      </div>
    </div>
  );
}

function MetaChip({ label, color }: { label: string; color: string }) {
  return (
    <span
      className="rounded-md px-1.5 py-0.5 font-mono text-[9px] tabular-nums"
      style={{ background: `${color}18`, color, border: `1px solid ${color}30` }}
    >
      {label}
    </span>
  );
}

interface DepSectionProps {
  title: string;
  count: number;
  paths: string[];
  cycleSet: Set<string>;
  onSelect: (path: string) => void;
  color: string;
  emptyText: string;
  directionLabel: string;
}

function DepSection({
  title,
  count,
  paths,
  cycleSet,
  onSelect,
  color,
  emptyText,
}: DepSectionProps) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <span className="font-display text-[12px] font-semibold text-fg">{title}</span>
        <span
          className="rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums"
          style={{ background: `${color}18`, color, border: `1px solid ${color}30` }}
        >
          {count}
        </span>
      </div>

      {paths.length === 0 ? (
        <p className="font-mono text-[10px] text-faint">{emptyText}</p>
      ) : (
        <div className="flex flex-col gap-1">
          {paths.map((p) => {
            const isCycle = cycleSet.has(p);
            return (
              <button
                key={p}
                onClick={() => onSelect(p)}
                title={p}
                className={cn(
                  'glass flex items-center gap-2 rounded-lg px-3 py-2 text-left',
                  'transition-colors hover:bg-white/[0.07] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/20',
                  'w-full',
                )}
              >
                <FileCode
                  size={11}
                  className="shrink-0"
                  style={{ color: isCycle ? RED : '#64748b' }}
                />
                <span
                  className="min-w-0 flex-1 truncate font-mono text-[10px]"
                  style={{ color: isCycle ? RED : '#94a3b8' }}
                >
                  {p}
                </span>
                {isCycle && (
                  <span
                    className="ml-1 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ background: RED, boxShadow: `0 0 4px ${RED}88` }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---- Main component ---------------------------------------------------------

export function FilesView({ graph }: FilesViewProps) {
  const fileGraph = graph.files;
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  const header = (
    <div className="flex items-center gap-3 border-b border-line px-5 py-4">
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
        style={{ background: `${TEAL}1a`, color: TEAL }}
      >
        <FolderTree size={17} strokeWidth={2} />
      </span>
      <div>
        <h2 className="font-display text-base font-semibold leading-none text-fg">Files</h2>
        <p className="mt-0.5 font-mono text-[10px] text-faint">File-dependency graph</p>
      </div>

      {fileGraph && fileGraph.nodes.length > 0 && (
        <div className="ml-auto flex items-center gap-3">
          <Stat label="files" value={fileGraph.nodes.length} color={TEAL} />
          <Stat label="imports" value={fileGraph.edges.length} color="#94a3b8" />
          {fileGraph.cycles.length > 0 && (
            <Stat label="cycles" value={fileGraph.cycles.length} color={RED} />
          )}
        </div>
      )}
    </div>
  );

  if (!fileGraph || fileGraph.nodes.length === 0) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        {header}
        <div className="flex flex-1 items-center justify-center">
          <div className="glass flex flex-col items-center gap-3 rounded-2xl px-10 py-8 text-center">
            <FolderTree size={28} className="text-faint" />
            <div>
              <div className="font-display text-sm font-medium text-fg">No file graph data</div>
              <div className="mt-1 font-mono text-xs text-faint">
                Run{' '}
                <span style={{ color: TEAL }}>appatlas scan --files</span> to generate the
                file-dependency graph.
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {header}

      <FileBody
        fileGraph={fileGraph}
        selectedPath={selectedPath}
        onSelect={setSelectedPath}
      />
    </div>
  );
}

// ---- Two-pane body ----------------------------------------------------------

interface FileBodyProps {
  fileGraph: FileGraph;
  selectedPath: string | null;
  onSelect: (path: string) => void;
}

function FileBody({ fileGraph, selectedPath, onSelect }: FileBodyProps) {
  const tree = useMemo(() => buildTree(fileGraph.nodes), [fileGraph.nodes]);
  const cycleSet = useMemo(() => buildCycleSet(fileGraph.cycles), [fileGraph.cycles]);

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Left — directory tree (40% width) */}
      <div className="w-[40%] min-w-[220px] max-w-[360px]">
        <TreePane
          fileGraph={fileGraph}
          tree={tree}
          cycleSet={cycleSet}
          selectedPath={selectedPath}
          onSelect={onSelect}
        />
      </div>

      {/* Right — detail pane */}
      <div className="flex-1 overflow-hidden">
        <DetailPane
          fileGraph={fileGraph}
          selectedPath={selectedPath}
          onSelect={onSelect}
          cycleSet={cycleSet}
        />
      </div>
    </div>
  );
}
