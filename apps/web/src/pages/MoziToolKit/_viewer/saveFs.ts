import type { SaveFileEntry } from './types';

export interface NormalizedSaveFiles {
  relPaths: string[];
  readFile: (relPath: string) => Promise<Uint8Array>;
}

const IGNORED_EXACT_NAMES = new Set([
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',
  '.Spotlight-V100',
  '.Trashes',
  '.fseventsd',
  '.TemporaryItems',
  '__MACOSX',
  '.git',
  'session.lock',
]);

export function isIgnoredSaveSegment(name: string): boolean {
  if (!name) return false;
  if (name.startsWith('._')) return true;
  if (IGNORED_EXACT_NAMES.has(name)) return true;
  const lower = name.toLowerCase();
  return lower === '.ds_store' || lower === 'thumbs.db' || lower === 'desktop.ini';
}

export function isIgnoredSavePath(rawPath: string): boolean {
  const normalized = rawPath.replace(/\\/g, '/');
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (seg && isIgnoredSaveSegment(seg)) {
      return true;
    }
  }
  return false;
}

export function normalizeSaveFileList(entries: SaveFileEntry[]): NormalizedSaveFiles {
  const normalized: SaveFileEntry[] = [];
  for (const [rawPath, readerFn] of entries) {
    const cleanPath = rawPath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
    if (!cleanPath || isIgnoredSavePath(cleanPath)) continue;
    normalized.push([cleanPath, readerFn]);
  }

  const levelEntry = normalized.find(([p]) => p === 'level.dat' || p.endsWith('/level.dat'));
  if (!levelEntry) {
    throw new Error('所选目录中未找到 level.dat（请确认选择了包含 level.dat 的单个世界存档目录）');
  }
  const levelPath = levelEntry[0];
  const prefix =
    levelPath === 'level.dat' ? '' : levelPath.slice(0, levelPath.length - 'level.dat'.length);

  const fileMap = new Map<string, () => Promise<Uint8Array>>();
  const relPaths: string[] = [];
  for (const [fullPath, readerFn] of normalized) {
    if (prefix && !fullPath.startsWith(prefix)) continue;
    const rel = prefix ? fullPath.slice(prefix.length) : fullPath;
    if (!rel || isIgnoredSavePath(rel)) continue;
    fileMap.set(rel, readerFn);
    relPaths.push(rel);
  }
  return {
    relPaths,
    readFile: (relPath: string) => {
      const fn = fileMap.get(relPath);
      if (!fn) throw new Error(`Missing save file: ${relPath}`);
      return fn();
    },
  };
}

export async function collectFromDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  prefix = '',
): Promise<SaveFileEntry[]> {
  const entries: SaveFileEntry[] = [];
  const iterable = dirHandle as unknown as {
    entries(): AsyncIterableIterator<[string, FileSystemHandle]>;
  };
  try {
    for await (const [name, handle] of iterable.entries()) {
      if (isIgnoredSaveSegment(name)) continue;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (handle.kind === 'directory') {
        try {
          entries.push(
            ...(await collectFromDirectoryHandle(handle as FileSystemDirectoryHandle, rel)),
          );
        } catch (err) {
          console.warn(`Skipping unreadable save subdirectory "${rel}":`, err);
        }
      } else if (handle.kind === 'file') {
        const fileHandle = handle as FileSystemFileHandle;
        entries.push([
          rel,
          async () => new Uint8Array(await (await fileHandle.getFile()).arrayBuffer()),
        ]);
      }
    }
  } catch (err) {
    if (!prefix) throw err;
    console.warn(`Skipping unreadable save directory "${prefix}":`, err);
  }
  return entries;
}

export interface WebkitEntryLike {
  name: string;
  isFile: boolean;
  isDirectory: boolean;
  file?: (
    success: (file: File) => void,
    error?: (err: unknown) => void,
  ) => void;
  createReader?: () => {
    readEntries: (
      success: (entries: WebkitEntryLike[]) => void,
      error?: (err: unknown) => void,
    ) => void;
  };
}

export async function collectFromWebkitEntry(
  entry: WebkitEntryLike,
  prefix = '',
): Promise<SaveFileEntry[]> {
  if (isIgnoredSaveSegment(entry.name)) {
    return [];
  }
  const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
  if (entry.isFile && entry.file) {
    const fileFn = entry.file.bind(entry);
    return [
      [
        rel,
        () =>
          new Promise<Uint8Array>((resolve, reject) => {
            fileFn(
              async (file) => {
                try {
                  resolve(new Uint8Array(await file.arrayBuffer()));
                } catch (err) {
                  reject(err);
                }
              },
              reject,
            );
          }),
      ],
    ];
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const batchRead = () =>
      new Promise<WebkitEntryLike[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
    const entries: SaveFileEntry[] = [];
    try {
      while (true) {
        const chunk = await batchRead();
        if (!chunk || chunk.length === 0) break;
        for (const child of chunk) {
          if (isIgnoredSaveSegment(child.name)) continue;
          try {
            entries.push(...(await collectFromWebkitEntry(child, rel)));
          } catch (err) {
            console.warn(`Skipping unreadable entry "${rel}/${child.name}":`, err);
          }
        }
      }
    } catch (err) {
      if (!prefix) throw err;
      console.warn(`Skipping unreadable dropped directory "${rel}":`, err);
    }
    return entries;
  }
  return [];
}

export async function fetchRemoteSaveEntries(
  indexUrl: string,
): Promise<{ name: string; entries: SaveFileEntry[] }> {
  const absIndexUrl = new URL(indexUrl, window.location.href);
  const resp = await fetch(absIndexUrl);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${indexUrl}`);
  const manifest = (await resp.json()) as { name?: string; files?: unknown };
  const baseUrl = new URL('./', absIndexUrl);
  const relFiles = Array.isArray(manifest.files)
    ? manifest.files.filter((x): x is string => typeof x === 'string' && !isIgnoredSavePath(x))
    : [];
  const entries: SaveFileEntry[] = relFiles.map((relPath) => [
    relPath,
    async () => {
      const fileUrl = new URL(relPath, baseUrl);
      const r = await fetch(fileUrl);
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${relPath}`);
      return new Uint8Array(await r.arrayBuffer());
    },
  ]);
  return { name: manifest.name || 'remote-save', entries };
}
