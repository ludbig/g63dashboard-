import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { DashboardConfig } from "@home/shared";
import { DashboardStore } from "./store.js";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { PhotosService } from "./photos/service.js";

const config = {
  skin: "nothing-os",
  locale: "es-ES",
  timezone: "Europe/Berlin",
  night: { start: "23:00", end: "07:00", dim: 0.4 },
  idleReturnSeconds: 180,
  cities: [],
  stops: [],
  transit: { refreshSeconds: 30, presets: [] },
  homeAssistant: { shoppingList: "todo.x", climates: [], temperatureRefreshSeconds: 60, temperatureSensors: [] },
  calendars: { agenda: "", countdowns: "" },
  wedding: { title: "X", date: "2027-06-25" },
  photosDir: "./data/photos",
} as unknown as DashboardConfig;

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "webroot-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>t</title>");
  writeFileSync(join(dir, "assets", "index-abc123.js"), "//");
  return dir;
}

describe("fotos reales desde manifest", () => {
  const ID = "0123456789abcdef";
  const dir = mkdtempSync(join(tmpdir(), "photos-app-"));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({
    version: 1,
    items: { [ID]: { file: `${ID}.jpg`, title: "Playa", sha256: "x", synced_at: "2026-12-29T00:00:00Z" } },
  }));
  writeFileSync(join(dir, `${ID}.jpg`), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
  const photos = new PhotosService(dir);
  const store = new DashboardStore(openDb(":memory:"), config, undefined, undefined, undefined, undefined, () => photos.list());
  const app = createApp(store, config, undefined, undefined, photos);

  it("GET /api/photos usa el manifest y no el mock", async () => {
    const body = (await (await app.request("/api/photos")).json()) as { items: { id: string }[] };
    expect(body.items).toEqual([{ id: ID, title: "Playa" }]);
  });

  it("GET /api/photos/:id sirve el binario con content-type e immutable", async () => {
    const r = await app.request(`/api/photos/${ID}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("image/jpeg");
    expect(r.headers.get("cache-control")).toContain("immutable");
    expect((await r.arrayBuffer()).byteLength).toBe(4);
  });

  it("GET /api/photos/:id desconocido devuelve 404", async () => {
    expect((await app.request("/api/photos/ffffffffffffffff")).status).toBe(404);
  });
});

describe("cache-control del frontal", () => {
  const store = new DashboardStore(openDb(":memory:"), config);
  const app = createApp(store, config, fixture());

  it("index.html sin caché: el marco/túnel siempre ven la última versión", async () => {
    const response = await app.request("/");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-cache");
  });

  it("assets con hash, cacheables un año", async () => {
    const response = await app.request("/assets/index-abc123.js");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("immutable");
  });
});
