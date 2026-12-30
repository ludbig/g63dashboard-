import { createHash, randomBytes } from "node:crypto";
import type { SpotifyDeviceRaw, SpotifyPlayerState, SpotifyTokenResponse } from "./types.js";

const ACCOUNTS_BASE = "https://accounts.spotify.com";
const API_BASE = "https://api.spotify.com/v1";

// Leer el estado de reproducción (tema, dispositivos, volumen) y manejarlo.
// user-read-private evita que el artwork salga vacío en algunos planes.
export const SPOTIFY_SCOPES = "user-read-private user-read-playback-state user-modify-playback-state";

export class SpotifyApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterMs = 0,
  ) {
    super(message);
    this.name = "SpotifyApiError";
  }
}

export interface SpotifyTokenPair {
  accessToken: string;
  expiresAtMs: number;
  refreshToken: string;
}

export interface PkceAuth {
  verifier: string;
  challenge: string;
  state: string;
}

// PKCE (RFC 7636): verifier de 43 chars base64url, challenge = SHA-256 base64url.
export function newPkce(): PkceAuth {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge, state: randomBytes(16).toString("hex") };
}

// Spotify Web API con Authorization Code + PKCE. Sólo el refresh token se persiste
// (SQLite `settings`); el access token vive en memoria y se renueva aquí.
export class SpotifyClient {
  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly redirectUri: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  authorizationUrl(state: string, codeChallenge: string): string {
    const url = new URL(`${ACCOUNTS_BASE}/authorize`);
    url.searchParams.set("client_id", this.clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", this.redirectUri);
    url.searchParams.set("scope", SPOTIFY_SCOPES);
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("code_challenge", codeChallenge);
    return url.toString();
  }

  async exchangeCode(code: string, verifier: string): Promise<SpotifyTokenPair> {
    return this.token({
      grant_type: "authorization_code",
      code,
      redirect_uri: this.redirectUri,
      code_verifier: verifier,
    });
  }

  async refresh(refreshToken: string): Promise<SpotifyTokenPair> {
    return this.token({ grant_type: "refresh_token", refresh_token: refreshToken });
  }

  /** `null` = 204 No Content: ningún dispositivo activo ahora mismo. */
  async player(token: string): Promise<SpotifyPlayerState | null> {
    return (await this.api<SpotifyPlayerState>(token, "GET", "/me/player")) ?? null;
  }

  async devices(token: string): Promise<SpotifyDeviceRaw[]> {
    const data = await this.api<{ devices?: SpotifyDeviceRaw[] }>(token, "GET", "/me/player/devices");
    return data?.devices ?? [];
  }

  play(token: string): Promise<unknown> {
    return this.api<void>(token, "POST", "/me/player/play");
  }

  pause(token: string): Promise<unknown> {
    return this.api<void>(token, "POST", "/me/player/pause");
  }

  next(token: string): Promise<unknown> {
    return this.api<void>(token, "POST", "/me/player/next");
  }

  previous(token: string): Promise<unknown> {
    return this.api<void>(token, "POST", "/me/player/previous");
  }

  setVolume(token: string, percent: number): Promise<unknown> {
    const clamped = Math.round(Math.min(100, Math.max(0, percent)));
    return this.api<void>(token, "PUT", `/me/player/volume?volume_percent=${clamped}`);
  }

  transfer(token: string, deviceId: string): Promise<unknown> {
    return this.api<void>(token, "PUT", `/me/player?device_id=${encodeURIComponent(deviceId)}&play=false`);
  }

  private async token(form: Record<string, string>): Promise<SpotifyTokenPair> {
    const response = await this.fetchImpl(`${ACCOUNTS_BASE}/api/token`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(form).toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new SpotifyApiError(response.status, `spotify_token_${response.status}`);
    const data = (await response.json()) as SpotifyTokenResponse;
    return {
      accessToken: data.access_token,
      expiresAtMs: Date.now() + data.expires_in * 1000,
      refreshToken: data.refresh_token ?? "",
    };
  }

  private async api<T>(token: string, method: string, path: string): Promise<T | null> {
    const response = await this.fetchImpl(`${API_BASE}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 204) return null;
    if (!response.ok) {
      const retrySec = Number(response.headers.get("retry-after") ?? "");
      throw new SpotifyApiError(response.status, `spotify_api_${response.status}`, Number.isFinite(retrySec) ? retrySec * 1000 : 0);
    }
    if (method === "GET") return (await response.json()) as T;
    return null;
  }
}
