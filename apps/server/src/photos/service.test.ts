import { mkdtempSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PhotosService } from "./service.js";

const ID = "0123456789abcdef";
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

function fixture(withPhotos = true): string {
  const dir = mkdtempSync(join(tmpdir(), "photos-"));
  if (withPhotos) {
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({
      version: 1,
      items: { [ID]: { file: `${ID}.jpg`, title: "Playa", sha256: "x", synced_at: "2026-12-29T00:00:00Z" } },
    }));
    writeFileSync(join(dir, `${ID}.jpg`), JPEG);
  }
  return dir;
}

describe("PhotosService", () => {
  it("sin manifest: vacío y hasReal false (el mock queda como fallback)", () => {
    const s = new PhotosService(fixture(false));
    expect(s.hasReal()).toBe(false);
    expect(s.list()).toEqual({ items: [] });
  });

  it("lista solo entradas publicadas y ficheros existentes", () => {
    const s = new PhotosService(fixture());
    expect(s.list().items).toEqual([{ id: ID, title: "Playa" }]);
  });

  it("un fichero borrado a mano sale del listado", () => {
    const dir = fixture();
    unlinkSync(join(dir, `${ID}.jpg`));
    expect(new PhotosService(dir, 0).list().items).toEqual([]);
  });

  it("el manifest corrupto da vacío", () => {
    const dir = fixture(false);
    writeFileSync(join(dir, "manifest.json"), "{puro texto");
    expect(new PhotosService(dir).list().items).toEqual([]);
  });

  it("get sirve ruta+content-type y rechaza ids inválidos (path traversal)", () => {
    const dir = fixture();
    const s = new PhotosService(dir);
    expect(s.get(ID)).toEqual({ path: join(dir, `${ID}.jpg`), type: "image/jpeg" });
    expect(s.get("../../etc/passwd")).toBeUndefined();
    expect(s.get("noexiste1234567")).toBeUndefined();
  });

  it("una entrada con file apuntando fuera del id no se sirve", () => {
    const dir = fixture(false);
    writeFileSync(join(dir, "manifest.json"), JSON.stringify({
      version: 1,
      items: { [ID]: { file: "../../etc/passwd", title: "mal", sha256: "x", synced_at: "t" } },
    }));
    expect(new PhotosService(dir).get(ID)).toBeUndefined();
  });
});
