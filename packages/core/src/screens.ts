import { type Project } from 'ts-morph';
import { relative, basename, dirname } from 'node:path';

export interface Screen {
  path: string;
  file: string;
}

// App Router page basenames that indicate a screen
const APP_PAGE_BASENAMES = new Set(['page.tsx', 'page.jsx', 'page.ts', 'page.js']);

// Pages Router extensions to consider
const PAGES_EXTENSIONS = ['.tsx', '.jsx', '.ts', '.js'];

// Basenames (without extension) to exclude from Pages Router
const PAGES_EXCLUDED_BASENAMES = new Set(['_app', '_document', '_error']);

/**
 * Collects Next.js screen (page) files from App Router and Pages Router,
 * returning deduplicated, sorted Screen objects with their route paths.
 */
export function collectScreens(project: Project, root: string): Screen[] {
  const screenMap = new Map<string, Screen>();

  for (const sf of project.getSourceFiles()) {
    const abs = sf.getFilePath();
    const rel = relative(root, abs).replace(/\\/g, '/');

    try {
      const screen = extractScreen(rel);
      if (screen && !screenMap.has(screen.path)) {
        screenMap.set(screen.path, screen);
      }
    } catch {
      // Be resilient — skip broken files
    }
  }

  return [...screenMap.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function extractScreen(rel: string): Screen | null {
  // Try App Router first
  const appScreen = tryAppRouterScreen(rel);
  if (appScreen !== undefined) return appScreen;

  // Try Pages Router
  const pagesScreen = tryPagesRouterScreen(rel);
  if (pagesScreen !== undefined) return pagesScreen;

  return null;
}

// Returns undefined if not an App Router page, null if it's an app/ file but should be excluded
function tryAppRouterScreen(rel: string): Screen | null | undefined {
  const inApp = rel.startsWith('app/') || rel.includes('/app/');
  if (!inApp) return undefined;

  const base = basename(rel);
  if (!APP_PAGE_BASENAMES.has(base)) return undefined;

  // Skip files under app/api/
  if (rel.startsWith('app/api/') || rel.includes('/app/api/')) return null;

  const routePath = appRouterPagePath(rel);
  return { path: routePath, file: rel };
}

// Returns undefined if not a Pages Router file, null if it should be excluded
function tryPagesRouterScreen(rel: string): Screen | null | undefined {
  const inPages = rel.startsWith('pages/') || rel.includes('/pages/');
  if (!inPages) return undefined;

  // Must have a matching extension
  const hasExt = PAGES_EXTENSIONS.some((ext) => rel.endsWith(ext));
  if (!hasExt) return undefined;

  // Exclude pages/api/** (any nesting depth)
  if (rel.startsWith('pages/api/') || rel.includes('/pages/api/')) return null;

  const base = basename(rel);
  const baseNoExt = base.replace(/\.(tsx?|jsx?)$/, '');

  // Exclude _app, _document, _error
  if (PAGES_EXCLUDED_BASENAMES.has(baseNoExt)) return null;

  const routePath = pagesRouterPagePath(rel);
  return { path: routePath, file: rel };
}

function appRouterPagePath(rel: string): string {
  // Strip leading path up to and including /app/ or app/
  let afterApp: string;
  const appIdx = rel.indexOf('/app/');
  if (appIdx !== -1) {
    afterApp = rel.slice(appIdx + '/app/'.length);
  } else if (rel.startsWith('app/')) {
    afterApp = rel.slice('app/'.length);
  } else {
    afterApp = rel;
  }

  // afterApp is like "page.tsx", "dashboard/page.tsx", "projects/[id]/page.tsx"
  // Get the directory part (which contains the segments)
  const dir = dirname(afterApp);
  const segments = dir === '.' ? [] : dir.split('/');

  const converted = segments
    .filter((seg) => !/^\(.*\)$/.test(seg)) // drop route groups like (group)
    .map(convertDynamicSegment);

  return '/' + converted.join('/');
}

function pagesRouterPagePath(rel: string): string {
  // Strip leading path up to and including /pages/ or pages/
  let afterPages: string;
  const pagesIdx = rel.indexOf('/pages/');
  if (pagesIdx !== -1) {
    afterPages = rel.slice(pagesIdx + '/pages/'.length);
  } else if (rel.startsWith('pages/')) {
    afterPages = rel.slice('pages/'.length);
  } else {
    afterPages = rel;
  }

  // Remove extension
  const withoutExt = afterPages.replace(/\.(tsx?|jsx?)$/, '');

  // Split into segments, convert dynamic ones, handle index
  const segments = withoutExt.split('/');
  const lastSeg = segments[segments.length - 1];

  // If the last segment is "index", drop it (directory index)
  if (lastSeg === 'index') {
    segments.pop();
  } else {
    segments[segments.length - 1] = convertDynamicSegment(lastSeg);
  }

  // Convert all other segments too
  const converted = segments.map((seg, i) =>
    i === segments.length - 1 ? seg : convertDynamicSegment(seg)
  );

  if (converted.length === 0 || (converted.length === 1 && converted[0] === '')) {
    return '/';
  }

  return '/' + converted.join('/');
}

function convertDynamicSegment(seg: string): string {
  const catchAll = seg.match(/^\[\.\.\.(.+)\]$/);
  if (catchAll) return `:${catchAll[1]}*`;
  const dynamic = seg.match(/^\[(.+)\]$/);
  if (dynamic) return `:${dynamic[1]}`;
  return seg;
}
