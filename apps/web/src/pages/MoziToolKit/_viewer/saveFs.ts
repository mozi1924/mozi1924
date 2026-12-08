import type { SaveFileEntry } from './types';

export interface NormalizedSaveFiles {
  relPaths: string[];
  readFile: (relPath: string) => Promise<Uint8Array>;
}

export function normalizeSaveFileList(entries: SaveFileEntry[]): NormalizedSaveFiles {
  const normalized: SaveFileEntry[] = entries.map(([rawPath, readerFn]) => [
    rawPath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, ''),
    readerFn,
  ]);
  const levelEntry = normalized.find(([p]) => p === 'level.dat' || p.endsWith('/level.dat'));
  if (!levelEntry) {
    throw new Error('所选目录中未找到 level.dat');
  }
  const levelPath = levelEntry[0];
  const prefix =
    levelPath === 'level.dat' ? '' : levelPath.slice(0, levelPath.length - 'level.dat'.length);

  const fileMap = new Map<string, () => Promise<Uint8Array>>();
  const relPaths: string[] = [];
  for (const [fullPath, readerFn] of normalized) {
    if (prefix && !fullPath.startsWith(prefix)) continue;
    const rel = prefix ? fullPath.slice(prefix.length) : fullPath;
    if (!rel) continue;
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
  for await (const [name, handle] of iterable.entries()) {
    const rel = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === 'directory') {
      entries.push(
        ...(await collectFromDirectoryHandle(handle as FileSystemDirectoryHandle, rel)),
      );
    } else if (handle.kind === 'file') {
      const fileHandle = handle as FileSystemFileHandle;
      entries.push([
        rel,
        async () => new Uint8Array(await (await fileHandle.getFile()).arrayBuffer()),
      ]);
    }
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
  const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
  if (entry.isFile && entry.file) {
    const fileFn = entry.file.bind(entry);
    return [
      [
        rel,
        () =>
          new Promise<Uint8Array>((resolve, reject) => {
            fileFn(
              async (file) => resolve(new Uint8Array(await file.arrayBuffer())),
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
    while (true) {
      const chunk = await batchRead();
      if (!chunk || chunk.length === 0) break;
      for (const child of chunk) {
        entries.push(...(await collectFromWebkitEntry(child, rel)));
      }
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
    ? manifest.files.filter((x): x is string => typeof x === 'string')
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
