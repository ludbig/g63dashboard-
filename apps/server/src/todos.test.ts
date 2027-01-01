import { describe, expect, it } from "vitest";
import type { DashboardConfig } from "@home/shared";
import { openDb } from "./db.js";
import { DashboardStore } from "./store.js";

const config = {
  skin: "nothing-os",
  locale: "es-ES",
  timezone: "Europe/Berlin",
  wedding: { title: "t", date: "2027-06-25" },
  night: { start: "23:00", end: "07:00", dim: 0.4 },
  idleReturnSeconds: 180,
  cities: [],
  stops: [],
  transit: { refreshSeconds: 30, presets: [] },
  homeAssistant: { shoppingList: "todo.x", valves: [], historyRooms: [], echoes: [], temperatureRefreshSeconds: 60, temperatureSensors: [] },
  calendars: { agenda: "", countdowns: "" },
  photosDir: "./data/photos",
} as unknown as DashboardConfig;

describe("todos CRUD", () => {
  it("crear, editar título, alternar y borrar persisten en SQLite", () => {
    const store = new DashboardStore(openDb(":memory:"), config);
    const created = store.addTodo("Pagar el IBI");
    const id = created.items[0]!.id;
    expect(created.items.map((i) => i.title)).toContain("Pagar el IBI");

    const renamed = store.updateTodo(id, { title: "  Pagar IBI 2026  " });
    expect(renamed.items.find((i) => i.id === id)?.title).toBe("Pagar IBI 2026");

    const toggled = store.toggleTodo(id);
    expect(toggled.items.find((i) => i.id === id)?.done).toBe(true);

    const removed = store.deleteTodo(id);
    expect(removed.items.find((i) => i.id === id)).toBeUndefined();
  });

  it("editar un id inexistente no crea nada", () => {
    const store = new DashboardStore(openDb(":memory:"), config);
    const before = store.snapshot().todos.items.length;
    const after = store.updateTodo("no-existe", { title: "x" }).items.length;
    expect(after).toBe(before);
    expect(store.deleteTodo("no-existe").items.length).toBe(before);
  });
});
