import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { DashboardConfig } from "@home/shared";
import { DashboardStore } from "./store.js";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

const config = {
  skin: "nothing-os",
  locale: "es-ES",
  timezone: "Europe/Berlin",
  night: { start: "23:00", end: "07:00", dim: 0.4 },
  idleReturnSeconds: 180,
  cities: [],
  stops: [],
  transit: { refreshSeconds: 30, presets: [] },
  homeAssistant: { shoppingList: "todo.x", climates: [], temperatureRefreshSeconds: 60, temperatureSensors: [] },
  calendars: { agenda: "", countdowns: "" },
  photosDir: "./data/photos",
} as unknown as DashboardConfig;

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "webroot-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<!doctype html><title>t</title>");
  writeFileSync(join(dir, "assets", "index-abc123.js"), "//");
  return dir;
}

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
