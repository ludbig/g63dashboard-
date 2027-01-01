import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { newPkce, SpotifyApiError, SpotifyClient } from "./client.js";

function recordedFetch(handler: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = ((url: string | URL, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init });
    return Promise.resolve(handler(u, init));
  }) as typeof fetch;
  return { calls, fetchImpl };
}

describe("newPkce", () => {
  it("verifier de 43 chars con challenge = SHA-256 base64url", () => {
    const { verifier, challenge, state } = newPkce();
    expect(verifier).toHaveLength(43);
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
    expect(state).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("SpotifyClient", () => {
  const client = new SpotifyClient("cid", "secret", "https://dash.ludbig.com/api/spotify/auth/callback");

  it("authorizationUrl lleva client_id, redirect, scope y PKCE S256", () => {
    const url = new URL(client.authorizationUrl("STATE", "CHALLENGE"));
    expect(url.origin + url.pathname).toBe("https://accounts.spotify.com/authorize");
    expect(url.searchParams.get("client_id")).toBe("cid");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("redirect_uri")).toBe("https://dash.ludbig.com/api/spotify/auth/callback");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBe("CHALLENGE");
    expect(url.searchParams.get("state")).toBe("STATE");
    expect(url.searchParams.get("scope")).toContain("user-modify-playback-state");
  });

  it("exchangeCode posteéa el form con Basic auth y parsea el par", async () => {
    const { calls, fetchImpl } = recordedFetch(() =>
      Response.json({ access_token: "AT", expires_in: 3600, refresh_token: "RT" }),
    );
    const authed = new SpotifyClient("cid", "secret", "https://x/cb", fetchImpl);
    const pair = await authed.exchangeCode("CODE", "VERIFIER");
    expect(pair.accessToken).toBe("AT");
    expect(pair.refreshToken).toBe("RT");
    const body = new URLSearchParams(String(calls[0]?.init?.body));
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code_verifier")).toBe("VERIFIER");
    const headers = (calls[0]?.init?.headers ?? {}) as Record<string, string>;
    expect(Buffer.from(String(headers.authorization).replace("Basic ", ""), "base64").toString()).toBe("cid:secret");
  });

  it("/me/player 204 se traduce a null (sin dispositivo activo)", async () => {
    const { fetchImpl } = recordedFetch(() => new Response(null, { status: 204 }));
    const quiet = new SpotifyClient("cid", "secret", "https://x/cb", fetchImpl);
    expect(await quiet.player("AT")).toBeNull();
  });

  it("un 404 de control lanza SpotifyApiError con el status", async () => {
    const { fetchImpl } = recordedFetch(() => new Response("{}", { status: 404 }));
    const broken = new SpotifyClient("cid", "secret", "https://x/cb", fetchImpl);
    await expect(broken.next("AT")).rejects.toMatchObject({ status: 404 } satisfies Partial<SpotifyApiError>);
  });

  it("devices desenvuelve la lista", async () => {
    const { fetchImpl } = recordedFetch(() =>
      Response.json({ devices: [{ id: "d1", name: "Marco", is_active: true, volume_percent: 10 }] }),
    );
    const listed = new SpotifyClient("cid", "secret", "https://x/cb", fetchImpl);
    expect(await listed.devices("AT")).toMatchObject([{ id: "d1", is_active: true }]);
  });
});
