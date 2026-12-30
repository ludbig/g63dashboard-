import { describe, expect, it, vi } from "vitest";
import type { SpotifyPlayerState } from "./types.js";
import type { SpotifyClient } from "./client.js";
import { SpotifyApiError } from "./client.js";
import { SpotifyService, PENDING_KEY, REFRESH_KEY } from "./service.js";
import { openDb } from "../db.js";

const pair = { accessToken: "AT", expiresAtMs: Date.now() + 3_600_000, refreshToken: "RT" };
const playerState = {
  is_playing: true,
  progress_ms: 5000,
  item: { name: "Real Song", artists: [{ name: "Real Artist" }], album: { name: "A", images: [] }, duration_ms: 60_000 },
} as SpotifyPlayerState;

function fakeClient(over: Partial<Record<string, ReturnType<typeof vi.fn>>> = {}) {
  return {
    authorizationUrl: vi.fn((state: string, challenge: string) => `https://accounts.spotify.com/authorize?state=${state}&code_challenge=${challenge}`),
    exchangeCode: vi.fn(async () => pair),
    refresh: vi.fn(async () => pair),
    player: vi.fn(async () => playerState),
    devices: vi.fn(async () => [
      { id: "d1", name: "Cocina", is_active: true, volume_percent: 40 },
    ]),
    play: vi.fn(async () => null),
    pause: vi.fn(async () => null),
    next: vi.fn(async () => null),
    previous: vi.fn(async () => null),
    setVolume: vi.fn(async () => null),
    transfer: vi.fn(async () => null),
    ...over,
  } as unknown as SpotifyClient;
}

function makeService(client = fakeClient()) {
  const db = openDb(":memory:");
  return { db, service: new SpotifyService(client, db, () => {}, 60_000) };
}

function setting(db: ReturnType<typeof openDb>, key: string): string | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

describe("SpotifyService", () => {
  it("sin token guardado no autoriza y no toca la API", async () => {
    const client = fakeClient();
    const { service } = makeService(client);
    expect(service.authorized()).toBe(false);
    expect(service.snapshot().authorized).toBe(false); // el store seguirá con el mock
    await service.refresh();
    expect(client.player).not.toHaveBeenCalled();
  });

  it("authStartUrl genera PKCE pendiente en SQLite y URL con state", () => {
    const { db, service } = makeService();
    const url = new URL(service.authStartUrl());
    const pending = JSON.parse(String(setting(db, PENDING_KEY))) as { state: string; verifier: string };
    expect(url.searchParams.get("state")).toBe(pending.state);
    expect(pending.verifier).toHaveLength(43);
  });

  it("el callback valida el state y consume el pendiente", async () => {
    const { service } = makeService(fakeClient());
    const state = new URL(service.authStartUrl()).searchParams.get("state") ?? "";
    await expect(service.handleCallback("CODE", "otro-state")).rejects.toThrow(/state/);
    // el pendiente se consume: un segundo intento ya no tiene sesión OAuth
    await expect(service.handleCallback("CODE", state)).rejects.toThrow(/pendiente/);
  });

  it("callback correcto autoriza y el snapshot pasa a ser real", async () => {
    const client = fakeClient();
    const { db, service } = makeService(client);
    const state = new URL(service.authStartUrl()).searchParams.get("state") ?? "";
    await service.handleCallback("CODE", state);
    expect(service.authorized()).toBe(true);
    expect(setting(db, REFRESH_KEY)).toBe("RT");
    expect(client.exchangeCode).toHaveBeenCalledWith("CODE", expect.stringMatching(/^[A-Za-z0-9_-]{43}$/));
    expect(service.snapshot()).toMatchObject({ authorized: true, title: "Real Song", volume: 40 });
  });

  it("control llama a la API y devuelve el snapshot renovado", async () => {
    const client = fakeClient();
    const { service } = makeService(client);
    await service.handleCallback("CODE", new URL(service.authStartUrl()).searchParams.get("state")!);
    vi.mocked(client.player).mockClear();
    const snap = await service.control("pause");
    expect(client.pause).toHaveBeenCalledWith("AT");
    expect(client.player).toHaveBeenCalledTimes(1);
    expect(snap.playing).toBe(true); // el polling aún refleja el estado real cacheado
    await service.control("volume", 80);
    expect(client.setVolume).toHaveBeenCalledWith("AT", 80);
  });

  it("un 404 en control no rompe: refresca y devuelve snapshot", async () => {
    const client = fakeClient({ next: vi.fn(async () => { throw new SpotifyApiError(404, "spotify_api_404"); }) });
    const { service } = makeService(client);
    await service.handleCallback("CODE", new URL(service.authStartUrl()).searchParams.get("state")!);
    const snap = await service.control("next");
    expect(snap.authorized).toBe(true);
    expect(client.player).toHaveBeenCalled();
  });

  it("token revocado (400 en /api/token) revoca y vuelve al mock", async () => {
    // access token ya caducado: el siguiente refresh obliga a client.refresh, que revienta 400
    const client = fakeClient({
      exchangeCode: vi.fn(async () => ({ accessToken: "AT", expiresAtMs: Date.now(), refreshToken: "RT" })),
      refresh: vi.fn(async () => { throw new SpotifyApiError(400, "spotify_token_400"); }),
    });
    const { db, service } = makeService(client);
    await service.handleCallback("CODE", new URL(service.authStartUrl()).searchParams.get("state")!);
    expect(service.authorized()).toBe(false);
    expect(setting(db, REFRESH_KEY)).toBeNull();
    expect(service.snapshot().authorized).toBe(false);
  });

  it("con Spotify caído conserva el último snapshot bueno", async () => {
    const client = fakeClient();
    const { service } = makeService(client);
    await service.handleCallback("CODE", new URL(service.authStartUrl()).searchParams.get("state")!);
    expect(service.snapshot().title).toBe("Real Song");
    client.player = vi.fn(async () => { throw new SpotifyApiError(503, "spotify_api_503"); }) as never;
    await service.refresh();
    expect(service.snapshot().title).toBe("Real Song");
    expect(service.authorized()).toBe(true);
  });
});

describe("SpotifyService 429 y arranque con grant", () => {
  it("429 con Retry-After silencia el sondeo durante el backoff", async () => {
    const db = openDb(":memory:");
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(REFRESH_KEY, "RT-existing");
    const client = fakeClient({
      player: vi.fn(async () => {
        throw new SpotifyApiError(429, "spotify_api_429", 120_000);
      }),
    });
    const service = new SpotifyService(client, db, () => {}, 60_000);
    await service.refresh();
    expect(client.player).toHaveBeenCalledTimes(1);
    await service.refresh(); // dentro del backoff: no debe volver a llamar
    expect(client.player).toHaveBeenCalledTimes(1);
  });

  it("al arrancar con grant guardado muestra vacío real, no la canción del mock", () => {
    const db = openDb(":memory:");
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(REFRESH_KEY, "RT-existing");
    const service = new SpotifyService(fakeClient(), db, () => {}, 60_000);
    const snap = service.snapshot();
    expect(snap.authorized).toBe(true);
    expect(snap.playing).toBe(false);
    expect(snap.title).toBe("Nada sonando");
  });

  it("el backoff por 429 sobrevive al reinicio del servicio (SQLite)", async () => {
    const db = openDb(":memory:");
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(REFRESH_KEY, "RT-existing");
    const client = fakeClient({
      player: vi.fn(async () => {
        throw new SpotifyApiError(429, "spotify_api_429", 600_000);
      }),
    });
    const first = new SpotifyService(client, db, () => {}, 60_000);
    await first.refresh();
    expect(client.player).toHaveBeenCalledTimes(1);
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get("spotify_backoff_until") as { value: string } | undefined;
    expect(Number(row?.value)).toBeGreaterThan(Date.now());
    // Simula un deploy: instancia nueva sobre la misma DB → no vuelve a tocar la API.
    const second = new SpotifyService(client, db, () => {}, 60_000);
    await second.refresh();
    expect(client.player).toHaveBeenCalledTimes(1);
  });

  it("un refresh exitoso limpia el backoff persistido", async () => {
    const db = openDb(":memory:");
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(REFRESH_KEY, "RT-existing");
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run("spotify_backoff_until", String(Date.now() - 1000));
    const client = fakeClient();
    const service = new SpotifyService(client, db, () => {}, 60_000);
    await service.refresh();
    expect(service.snapshot().title).toBe("Real Song");
    expect(db.prepare("SELECT value FROM settings WHERE key = ?").get("spotify_backoff_until")).toBeUndefined();
  });

});
