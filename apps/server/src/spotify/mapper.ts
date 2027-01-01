import type { SpotifyDevice, SpotifySnapshot } from "@home/shared";
import type { SpotifyDeviceRaw, SpotifyPlayerState } from "./types.js";

// Spotify/alexa exponen los Echo como «Echo Dot X H25»; en el marco deben leerse como
// la sala. Los alias recortan nombres de móvil ("Pixel de Pedro" → "Pixel").
// Lo demás (grupos tipo «en todas partes») pasa tal cual.
const DEVICE_ALIASES: Record<string, string> = {
  "pixel de pedro": "Pixel",
};

export function shortDeviceName(name: string): string {
  const alias = DEVICE_ALIASES[name.trim().toLowerCase()];
  if (alias) return alias;
  const m = /^echo\s?dot\s+(.+?)(\s+h25)?$/i.exec(name.trim());
  return m?.[1] ?? name;
}

// /me/player + /me/player/devices → la forma que consume el widget (SpotifySnapshot).
// Sin dispositivo activo NO se vuelve al mock: sale un vacío real (authorized: true)
// para que el marco no muestre una canción ficticia cuando Spotify está apagado.
export function mapPlayback(player: SpotifyPlayerState | null, devicesRaw: SpotifyDeviceRaw[]): SpotifySnapshot {
  const devices: SpotifyDevice[] = devicesRaw.map((device) => ({
    id: device.id ?? "",
    name: shortDeviceName(device.name),
    active: device.is_active,
  }));
  const active = devicesRaw.find((device) => device.is_active) ?? player?.device;
  const volume = Math.round(active?.volume_percent ?? 0);
  const item = player?.item ?? null;
  if (!player || !item) {
    return {
      authorized: true,
      playing: false,
      title: "Nada sonando",
      artist: "",
      album: "",
      progressMs: 0,
      durationMs: 1,
      volume,
      artwork: "",
      devices,
    };
  }
  return {
    authorized: true,
    playing: Boolean(player.is_playing),
    title: item.name,
    artist: (item.artists ?? []).map((artist) => artist.name).join(", "),
    album: item.album?.name ?? "",
    progressMs: player.progress_ms ?? 0,
    durationMs: item.duration_ms || 1,
    volume,
    artwork: item.album?.images?.[0]?.url ?? "",
    devices,
  };
}

// Estado inicial cuando ya hay grant pero aún no se ha podido leer el reproductor
// (p. ej. Spotify devuelve 429 al arrancar): autorizado y vacío, nunca la canción ficticia del mock.
export function emptyReal(): SpotifySnapshot {
  return mapPlayback(null, []);
}
