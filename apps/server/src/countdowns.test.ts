import { describe, expect, it } from "vitest";
import type { DashboardConfig } from "@home/shared";
import { openDb } from "./db.js";
import { DashboardStore } from "./store.js";

const config = {
  skin: "nothing-os",
  locale: "es-ES",
  timezone: "Europe/Berlin",
  wedding: { title: "Boda", date: "2027-06-25" },
  night: { start: "23:00", end: "07:00", dim: 0.4 },
  idleReturnSeconds: 180,
  cities: [],
  stops: [],
  transit: { refreshSeconds: 30, presets: [] },
  homeAssistant: { shoppingList: "todo.x", valves: [], historyRooms: [], echoes: [], temperatureRefreshSeconds: 60, temperatureSensors: [] },
  calendars: { agenda: "", countdowns: "" },
  photosDir: "./data/photos",
} as unknown as DashboardConfig;

describe("countdowns CRUD", () => {
  it("siembra las del mock y permite crear, renombrar, cambiar fecha y borrar", () => {
    const store = new DashboardStore(openDb(":memory:"), config);
    const seeded = store.snapshot().countdowns.items;
    expect(seeded.map((i) => i.title)).toContain("Boda");

    const created = store.addCountdown(" Viaje a Roma ", "2027-04-10");
    const item = created.items.find((i) => i.title === "Viaje a Roma");
    expect(item?.date).toBe("2027-04-10");
    expect(item!.daysRemaining).toBeTypeOf("number");

    const renamed = store.updateCountdown(item!.id, { title: "Viaje a Nápoles" });
    expect(renamed.items.find((i) => i.id === item!.id)?.title).toBe("Viaje a Nápoles");

    const moved = store.updateCountdown(item!.id, { date: "2026-12-31" });
    const after = moved.items.find((i) => i.id === item!.id);
    expect(after?.date).toBe("2026-12-31");
    expect(after?.daysRemaining).toBeLessThan(10);

    const removed = store.deleteCountdown(item!.id);
    expect(removed.items.find((i) => i.id === item!.id)).toBeUndefined();
  });

  it("ordena por días restantes de menor a mayor", () => {
    const store = new DashboardStore(openDb(":memory:"), config);
    const items = store.snapshot().countdowns.items;
    const sorted = [...items].map((i) => i.daysRemaining);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
  });
});
