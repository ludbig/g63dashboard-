import { createSign } from "node:crypto";
import type { GcalEventsResponse } from "./types.js";

export interface ServiceAccountJson {
  client_email: string;
  private_key: string;
}

const SCOPE = "https://www.googleapis.com/auth/calendar.readonly";

// Service account (JWT bearer, sin dependencias): la clave vive en el .json montado en el
// contenedor (secreto `google-service-account-raspberry` de Infisical → secrets/gcal-sa.json 600).
export class GcalClient {
  private token = "";
  private tokenExp = 0;

  constructor(
    private readonly sa: ServiceAccountJson,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async accessToken(): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (this.token && now < this.tokenExp - 60) return this.token;
    const b64u = (value: string) => Buffer.from(value).toString("base64url");
    const header = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = b64u(
      JSON.stringify({
        iss: this.sa.client_email,
        scope: SCOPE,
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      }),
    );
    const signer = createSign("RSA-SHA256");
    signer.update(`${header}.${claims}`);
    const assertion = `${header}.${claims}.${signer.sign(this.sa.private_key).toString("base64url")}`;
    const response = await this.fetchImpl("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`gcal_auth ${response.status}`);
    const data = (await response.json()) as { access_token: string; expires_in: number };
    this.token = data.access_token;
    this.tokenExp = now + data.expires_in;
    return this.token;
  }

  async events(calendarId: string, timeMin: string, timeMax: string, timeoutMs = 8000): Promise<GcalEventsResponse> {
    const token = await this.accessToken();
    const url =
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events` +
      `?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&maxResults=50`;
    const response = await this.fetchImpl(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`gcal_events ${response.status}`);
    return (await response.json()) as GcalEventsResponse;
  }
}
