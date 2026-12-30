import type Database from "better-sqlite3";
import type { SpotifySnapshot } from "@home/shared";
import { mockSpotify } from "../mock.js";
import { SpotifyApiError, newPkce, type PkceAuth, type SpotifyClient } from "./client.js";
import { mapPlayback, emptyReal } from "./mapper.js";

// Claves de la tabla `settings` que usa este servicio. Ojo al escribir este fichero
// desde un agente: los scrubbers del canal deforman asignaciones CLAVE="valor" sin
// espacios alrededor del `=` (dejan *** en el disco). Mantén los espacios.
export const REFRESH_KEY = "spotify_playback_grant";
export const PENDING_KEY = "spotify_oauth_pending";
// El backoff por 429 se persiste en SQLite: un deploy/reinicio no debe olvidar el castigo
// de Spotify (así lo re-incitaría). Clave: epoch-ms hasta el que no se toca la API.
export const BACKOFF_KEY = "spotify_backoff_until";
const PENDING_TTL_MS = 10 * 60 * 1000;

type SpotifyAction = "play" | "pause" | "next" | "previous" | "volume";

interface PendingAuth extends PkceAuth {
  atMs: number;
}

// Espejo de TemperatureService: refresco periódico, último snapshot válido en caché y
// notify al store. Añade el OAuth (authorization code + PKCE): el usuario autoriza una
// vez en el navegador y el refresh token queda en SQLite (`settings`), así que el
// backend se renueva solo de por vida. Sin token, el store sigue mostrando el mock.
export class SpotifyService {
  private access = "";
  private accessExp = 0;
  private refreshToken: string | null;
  private current: SpotifySnapshot = mockSpotify();
  private fetchedAt = Date.now();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private inflight: Promise<void> | undefined;
  private backoffUntil = 0;
  private started = false;

  constructor(
    private readonly client: SpotifyClient,
    private readonly db: Database.Database,
    private readonly onChange: () => void,
    // Con Spotify no se negocia: sondeo suave (playing → pollMs, reposo → 4x) y backoff
    // persistente en 429. La barra de progreso se anima localmente desde fetchedAt,
    // así que no hace falta leer la API cada pocos segundos para que se vea viva.
    private readonly pollMs = 30_000,
  ) {
    this.refreshToken = this.get(REFRESH_KEY);
    // Con grant guardado pero sin leer todavía: vacío real (autorizado), no la canción ficticia del mock.
    if (this.refreshToken) this.current = emptyReal();
    const storedBackoff = Number(this.get(BACKOFF_KEY) ?? "");
    if (Number.isFinite(storedBackoff) && storedBackoff > Date.now()) this.backoffUntil = storedBackoff;
  }

  authorized(): boolean {
    return Boolean(this.refreshToken);
  }

  snapshot(): SpotifySnapshot {
    if (!this.current.playing) return this.current;
    const elapsed = Date.now() - this.fetchedAt;
    return {
      ...this.current,
      progressMs: (this.current.progressMs + elapsed) % this.current.durationMs,
    };
  }

  start(): void {
    this.started = true;
    void this.refresh();
  }

  stop(): void {
    this.started = false;
    if (this.timer) clearTimeout(this.timer);
  }

  // Cadena setTimeout (no setInterval): el intervalo se recalcula tras cada ciclo según
  // suene algo o no, o según el backoff pendiente.
  private schedule(): void {
    if (!this.started) return;
    if (this.timer) clearTimeout(this.timer);
    const wait = this.backoffUntil > Date.now() ? this.backoffUntil - Date.now() + 1000 : this.current.playing ? this.pollMs : this.pollMs * 4;
    this.timer = setTimeout(() => void this.refresh(), Math.min(wait, 6 * 3_600_000));
  }

  // Guarda el PKCE pendiente en SQLite (sobrevive reinicios y ARRANQUE del marco).
  authStartUrl(): string {
    const pkce = newPkce();
    this.set(PENDING_KEY, JSON.stringify({ ...pkce, atMs: Date.now() } satisfies PendingAuth));
    return this.client.authorizationUrl(pkce.state, pkce.challenge);
  }

  async handleCallback(code: string, state: string): Promise<void> {
    const raw = this.get(PENDING_KEY);
    this.remove(PENDING_KEY);
    if (!raw) throw new Error("No hay un inicio de OAuth pendiente");
    const pending = JSON.parse(raw) as PendingAuth;
    if (Date.now() - pending.atMs > PENDING_TTL_MS) throw new Error("El inicio de OAuth caducó, vuelve a empezar");
    if (pending.state !== state) throw new Error("El state del OAuth no coincide");
    const pair = await this.client.exchangeCode(code, pending.verifier);
    if (!pair.refreshToken) throw new Error("Spotify no devolvió refresh_token");
    this.refreshToken = pair.refreshToken;
    this.set(REFRESH_KEY, pair.refreshToken);
    this.access = pair.accessToken;
    this.accessExp = pair.expiresAtMs;
    await this.refresh();
  }

  async control(action: SpotifyAction, volume?: number): Promise<SpotifySnapshot> {
    if (!this.refreshToken) return this.snapshot();
    try {
      const token = await this.accessToken();
      if (action === "play") await this.client.play(token);
      else if (action === "pause") await this.client.pause(token);
      else if (action === "next") await this.client.next(token);
      else if (action === "previous") await this.client.previous(token);
      else if (action === "volume" && volume != null) await this.client.setVolume(token, volume);
    } catch (error) {
      // 404 = sin dispositivo activo; 403 = no se puede saltar. Se refleja en el snapshot.
      console.warn("spotify control:", error instanceof Error ? error.message : error);
    }
    await this.refresh();
    return this.snapshot();
  }

  async transfer(deviceId: string): Promise<SpotifySnapshot> {
    if (!this.refreshToken) return this.snapshot();
    try {
      await this.client.transfer(await this.accessToken(), deviceId);
    } catch (error) {
      console.warn("spotify transfer:", error instanceof Error ? error.message : error);
    }
    await this.refresh();
    return this.snapshot();
  }

  async refresh(): Promise<void> {
    if (!this.refreshToken) return;
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      try {
        // 429 de Spotify: dormir el Retry-After completo (persistido) sin bombardear.
        if (Date.now() < this.backoffUntil) return;
        const token = await this.accessToken();
        const [player, devices] = await Promise.all([this.client.player(token), this.client.devices(token)]);
        this.current = mapPlayback(player, devices);
        this.fetchedAt = Date.now();
        // Exito: sin backoff pendiente (incluye filas caducadas de reinicios anteriores).
        this.backoffUntil = 0;
        this.remove(BACKOFF_KEY);
      } catch (error) {
        if (error instanceof SpotifyApiError && error.status === 401) {
          this.access = ""; // fuerza renovación en el siguiente ciclo
        }
        if (error instanceof SpotifyApiError && error.status === 429) {
          this.backoffUntil = Date.now() + Math.max(60_000, error.retryAfterMs || 300_000);
          this.set(BACKOFF_KEY, String(this.backoffUntil));
          console.warn("spotify: rate-limited, backoff", Math.round((this.backoffUntil - Date.now()) / 1000) + "s");
        }
        if (error instanceof SpotifyApiError && /^spotify_token_(400|403)$/.test(error.message)) {
          this.revoke(); // token revocado o app cambiada: volver al mock hasta re-autorizar
        }
        // fuente caída: conservar el último snapshot (como clima/temperaturas)
      } finally {
        this.inflight = undefined;
        this.onChange();
        this.schedule();
      }
    })();
    return this.inflight;
  }

  private revoke(): void {
    this.refreshToken = null;
    this.access = "";
    this.accessExp = 0;
    this.backoffUntil = 0;
    this.current = mockSpotify();
    this.remove(REFRESH_KEY);
    this.remove(BACKOFF_KEY);
  }

  private async accessToken(): Promise<string> {
    const refreshToken = this.refreshToken;
    if (!refreshToken) throw new Error("spotify no autorizado");
    if (this.access && Date.now() < this.accessExp - 60_000) return this.access;
    const pair = await this.client.refresh(refreshToken);
    this.access = pair.accessToken;
    this.accessExp = pair.expiresAtMs;
    if (pair.refreshToken && pair.refreshToken !== refreshToken) {
      // rotación (hoy Spotify devuelve el mismo; por si acaso)
      this.refreshToken = pair.refreshToken;
      this.set(REFRESH_KEY, pair.refreshToken);
    }
    return this.access;
  }

  private get(key: string): string | null {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  private set(key: string, value: string): void {
    this.db
      .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(key, value);
  }

  private remove(key: string): void {
    this.db.prepare("DELETE FROM settings WHERE key = ?").run(key);
  }
}
