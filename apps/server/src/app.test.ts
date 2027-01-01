import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { DashboardConfig, SpotifySnapshot } from "@home/shared";
import { DashboardStore } from "./store.js";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { PhotosService } from "./photos/service.js";
import { SpotifyClient } from "./spotify/client.js";
import { SpotifyService } from "./spotify/service.js";

const config = {
  skin: "nothing-os",
  locale: "es-ES",
  timezone: "Europe/Berlin",
  night: { start: "23:00", end: "07:00", dim: 0.4 },
  idleReturnSeconds: 180,
  cities: [],
  stops: [],
  transit: { refreshSeconds: 30, presets: [] },
  homeAssistant: { shoppingList: "todo.x", valves: [], historyRooms: [], echoes: [], temperatureRefreshSeconds: 60, temperatureSensors: [] },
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

describe("spotify OAuth real en la app", () => {
  function spotifyFetch(calls: string[]) {
    return ((url: string | URL, init?: RequestInit) => {
      const u = String(url);
      calls.push(`${init?.method ?? "GET"} ${new URL(u).pathname}`);
      if (u.includes("accounts.spotify.com/api/token")) {
        return Promise.resolve(Response.json({ access_token: "AT", expires_in: 3600, refresh_token: "RT" }));
      }
      if (u.includes("/v1/me/player/devices")) {
        return Promise.resolve(Response.json({ devices: [{ id: "d1", name: "Cocina", is_active: true, volume_percent: 55 }] }));
      }
      if (u.includes("/v1/me/player")) {
        if (init?.method === "POST" || init?.method === "PUT") return Promise.resolve(new Response(null, { status: 204 }));
        return Promise.resolve(Response.json({
          is_playing: true,
          progress_ms: 1000,
          item: { name: "Blitz", artists: [{ name: "Banda" }], album: { name: "Al", images: [{ url: "https://art" }] }, duration_ms: 60_000 },
        }));
      }
      return Promise.resolve(new Response("?", { status: 500 }));
    }) as typeof fetch;
  }

  function make() {
    const calls: string[] = [];
    const db = openDb(":memory:");
    const client = new SpotifyClient("cid", "secret", "https://dash.ludbig.com/api/spotify/auth/callback", spotifyFetch(calls));
    const service = new SpotifyService(client, db, () => {}, 60_000);
    const store = new DashboardStore(db, config, undefined, undefined, undefined, undefined, undefined, () => service.snapshot());
    const app = createApp(store, config, undefined, undefined, undefined, service);
    return { app, calls, service };
  }

  it("auth/start sin configurar devuelve 503", async () => {
    const store = new DashboardStore(openDb(":memory:"), config);
    const app = createApp(store, config);
    expect((await app.request("/api/spotify/auth/start")).status).toBe(503);
    // mientras no hay login, el widget sigue viendo el mock (authorized:false)
    const snap = (await (await app.request("/api/spotify/now-playing")).json()) as SpotifySnapshot;
    expect(snap.authorized).toBe(false);
  });

  it("flujo completo: start 302 con PKCE, callback 302, y now-playing real", async () => {
    const { app } = make();
    const start = await app.request("/api/spotify/auth/start");
    expect(start.status).toBe(302);
    const authorize = new URL(start.headers.get("location") ?? "");
    expect(authorize.origin).toBe("https://accounts.spotify.com");
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");

    expect((await app.request(`/api/spotify/auth/callback?code=CODE&state=WRONG`)).status).toBe(400);

    const { app: app2, service: service2 } = make(); // el state se consume: re-empezar
    const state2 = new URL((await app2.request("/api/spotify/auth/start")).headers.get("location") ?? "").searchParams.get("state") ?? "";
    const done = await app2.request(`/api/spotify/auth/callback?code=CODE&state=${state2}`);
    expect(done.status).toBe(302);
    expect(done.headers.get("location")).toBe("/");
    expect(service2.authorized()).toBe(true);

    const snap = (await (await app2.request("/api/spotify/now-playing")).json()) as SpotifySnapshot;
    expect(snap).toMatchObject({ authorized: true, title: "Blitz", artist: "Banda", volume: 55 });
  });

  it("control y transfer usan el servicio cuando está autorizado", async () => {
    const { app, calls } = make();
    const state = new URL((await app.request("/api/spotify/auth/start")).headers.get("location") ?? "").searchParams.get("state") ?? "";
    await app.request(`/api/spotify/auth/callback?code=CODE&state=${state}`);
    calls.length = 0;
    const control = await app.request("/api/spotify/control", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "pause" }),
    });
    expect(control.status).toBe(200);
    expect((await control.json() as SpotifySnapshot).authorized).toBe(true);
    expect(calls).toContain("POST /v1/me/player/pause");
    const transfer = await app.request("/api/spotify/transfer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ deviceId: "d1" }),
    });
    expect(transfer.status).toBe(200);
    expect(calls).toContain("PUT /v1/me/player");
  });
});

describe("POST /api/calls/:who (localizador)", () => {
  const appFor = (calls?: { url: string; token: string }) =>
    createApp(new DashboardStore(openDb(":memory:"), config), config, undefined, undefined, undefined, undefined, calls);

  it("rechaza destinos desconocidos y sin configurar", async () => {
    const app = appFor({ url: "https://loc.test", token: "t" });
    expect((await app.request("/api/calls/mama", { method: "POST" })).status).toBe(400);
    const bare = appFor();
    expect((await bare.request("/api/calls/pedro", { method: "POST" })).status).toBe(503);
  });

  it("reenvía con Bearer y traduce el cooldown", async () => {
    const original = globalThis.fetch;
    const seen: { url: string; auth: string; body: string }[] = [];
    let mode = "ok";
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: String(input), auth: String((init?.headers as Record<string, string>)?.authorization), body: String(init?.body) });
      if (mode === "ok") return new Response(JSON.stringify({ ok: true, callSid: "CAx" }), { status: 200 });
      return new Response(JSON.stringify({ ok: false, error: "cooldown" }), { status: 429 });
    }) as typeof fetch;
    try {
      const app = appFor({ url: "https://loc.test", token: "sekreto" });
      const res = await app.request("/api/calls/giulia", { method: "POST" });
      expect(res.status).toBe(200);
      expect((await res.json() as { ok: boolean }).ok).toBe(true);
      expect(seen[0]!.url).toBe("https://loc.test/call");
      expect(seen[0]!.auth).toBe("Bearer sekreto");
      expect(seen[0]!.body).toContain("giulia");
      mode = "busy";
      const busy = await app.request("/api/calls/pedro", { method: "POST" });
      expect(busy.status).toBe(429);
    } finally {
      globalThis.fetch = original;
    }
  });
});
