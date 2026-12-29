import { describe, expect, it } from "vitest";
import { mapPlayback } from "./mapper.js";
import type { SpotifyDeviceRaw, SpotifyPlayerState } from "./types.js";

const device = (over: Partial<SpotifyDeviceRaw> = {}): SpotifyDeviceRaw => ({
  id: "d1",
  name: "Cocina",
  is_active: true,
  volume_percent: 30,
  ...over,
});

const player = {
  is_playing: true,
  progress_ms: 1000,
  item: {
    name: "Tres palabras",
    artists: [{ name: "Chavela" }, { name: "Trío" }],
    album: { name: "Songs", images: [{ url: "https://art/1.jpg", width: 64 }] },
    duration_ms: 200_000,
  },
} as SpotifyPlayerState;

describe("mapPlayback", () => {
  it("mapea tema, artistas, arte, volumen y dispositivos", () => {
    const snap = mapPlayback(player, [device(), device({ id: "d2", name: "Salón", is_active: false, volume_percent: null })]);
    expect(snap).toMatchObject({
      authorized: true,
      playing: true,
      title: "Tres palabras",
      artist: "Chavela, Trío",
      album: "Songs",
      artwork: "https://art/1.jpg",
      progressMs: 1000,
      durationMs: 200_000,
      volume: 30,
    });
    expect(snap.devices).toEqual([
      { id: "d1", name: "Cocina", active: true },
      { id: "d2", name: "Salón", active: false },
    ]);
  });

  it("sin dispositivo activo sale un vacío real (authorized), no el mock", () => {
    const snap = mapPlayback(null, [device({ is_active: false })]);
    expect(snap.authorized).toBe(true);
    expect(snap.playing).toBe(false);
    expect(snap.title).toBe("Nada sonando");
    expect(snap.devices).toHaveLength(1);
  });

  it("acorta los Echo de Alexa a la sala y deja el resto intacto", () => {
    const snap = mapPlayback(null, [
      device({ name: "Echo Dot Cocina H25" }),
      device({ id: "d3", name: "Echo dot Dormitorio" }),
      device({ id: "d4", name: "en todas partes" }),
      device({ id: "d5", name: "Pixel de Pedro" }),
      device({ id: "d6", name: "Pixel 9" }),
    ]);
    expect(snap.devices.map((d) => d.name)).toEqual(["Cocina", "Dormitorio", "en todas partes", "Pixel", "Pixel 9"]);
  });

  it("usa el device embebido en /me/player cuando devices viene vacío", () => {
    const snap = mapPlayback({ ...player, device: device() }, []);
    expect(snap.volume).toBe(30);
    expect(snap.devices).toEqual([]);
  });

  it("un duration_ms 0 no parte el progreso", () => {
    const snap = mapPlayback(
      { is_playing: false, item: { name: "X", duration_ms: 0 } } as SpotifyPlayerState,
      [],
    );
    expect(snap.durationMs).toBe(1);
    expect(snap.artist).toBe("");
    expect(snap.artwork).toBe("");
  });
});
