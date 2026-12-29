import { describe, expect, it } from "vitest";
import { HaClient } from "./client.js";

const json = (body: unknown, ok = true, status = 200) =>
  async () =>
    ({ ok, status, json: async () => body }) as Response;

describe("HaClient", () => {
  it("devuelve los estados y manda el bearer", () => {
    let auth = "";
    const fetchImpl = (async (url: unknown, init: { headers?: Record<string, string> }) => {
      auth = init.headers?.Authorization ?? "";
      return { ok: true, status: 200, json: async () => [{ entity_id: "sensor.a", state: "21" }] } as Response;
    }) as typeof fetch;
    const client = new HaClient("http://host:8484/", "tok", fetchImpl);
    return client.states().then((states) => {
      expect(states).toHaveLength(1);
      expect(auth).toBe("Bearer tok");
    });
  });

  it("lanza HA 401 con respuesta de error", async () => {
    const client = new HaClient("http://host:8484", "malo", json([], false, 401));
    await expect(client.states()).rejects.toThrow("HA 401");
  });
});
