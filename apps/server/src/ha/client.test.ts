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

  it("pide los ítems del todo con return_response y los dos estados", async () => {
    let url = "";
    let body = "";
    const fetchImpl = (async (input: unknown, init: { body?: string }) => {
      url = String(input);
      body = init.body ?? "";
      return {
        ok: true,
        status: 200,
        json: async () => ({
          changed_states: [],
          service_response: {
            "todo.casa": { items: [{ summary: "Leche", uid: "u1", status: "needs_action" }] },
          },
        }),
      } as Response;
    }) as typeof fetch;
    const client = new HaClient("http://host:8484/", "tok", fetchImpl);
    await expect(client.getTodoItems("todo.casa")).resolves.toEqual([
      { summary: "Leche", uid: "u1", status: "needs_action" },
    ]);
    expect(url).toBe("http://host:8484/api/services/todo/get_items?return_response");
    expect(JSON.parse(body)).toEqual({ entity_id: "todo.casa", status: ["needs_action", "completed"] });
  });
});
