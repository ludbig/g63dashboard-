import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { PhotosSnapshot } from "@home/shared";

interface ManifestEntry {
  file: string;
  title: string;
  sha256: string;
  synced_at: string;
}
interface Manifest {
  version: number;
  items?: Record<string, ManifestEntry>;
}

const EXT_TYPE: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};
const ID_RE = /^[a-f0-9]{16}$/;

/**
 * Fotos publicadas por scripts/gphotos_sync.py: manifiesto JSON + ficheros
 * <id>.<ext> en el directorio gestionado. Cachea el manifiesto ttlMs porque
 * el snapshot se regenera cada segundo para el SSE.
 */
export class PhotosService {
  private cached: { at: number; items: Record<string, ManifestEntry> } | null = null;

  constructor(
    private readonly dir: string,
    private readonly ttlMs = 30_000,
  ) {}

  private entries(): Record<string, ManifestEntry> {
    const now = Date.now();
    if (this.cached && now - this.cached.at < this.ttlMs) return this.cached.items;
    let items: Record<string, ManifestEntry> = {};
    try {
      const raw = JSON.parse(readFileSync(join(this.dir, "manifest.json"), "utf8")) as Manifest;
      if (raw.version === 1 && raw.items) items = raw.items;
    } catch {
      items = {};
    }
    this.cached = { at: now, items };
    return items;
  }

  hasReal(): boolean {
    return this.list().items.length > 0;
  }

  list(): PhotosSnapshot {
    return {
      items: Object.entries(this.entries())
        .filter(([id, e]) => ID_RE.test(id) && this.resolve(id, e) !== undefined)
        .map(([id, e]) => ({ id, title: e.title })),
    };
  }

  get(id: string): { path: string; type: string } | undefined {
    if (!ID_RE.test(id)) return undefined;
    const entry = this.entries()[id];
    return entry ? this.resolve(id, entry) : undefined;
  }

  private resolve(id: string, entry: ManifestEntry): { path: string; type: string } | undefined {
    const file = basename(entry.file);
    if (!file.startsWith(`${id}.`)) return undefined; // nada fuera del directorio gestionado
    const type = EXT_TYPE[file.split(".").pop()?.toLowerCase() ?? ""];
    const path = join(this.dir, file);
    return type && existsSync(path) ? { path, type } : undefined;
  }
}
