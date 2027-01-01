import type Database from "better-sqlite3";
import { daysUntil } from "@home/shared";
import type {
  ClimateHistorySnapshot,
  ClimateRange,
  ClimateSnapshot,
  CountdownSnapshot,
  DashboardConfig,
  DashboardSnapshot,
  PhotosSnapshot,
  SettingsSnapshot,
  ShoppingSnapshot,
  SpotifySnapshot,
  CalendarSnapshot,
  TemperatureSnapshot,
  TodoItem,
  TodoSnapshot,
  WeatherSnapshot,
} from "@home/shared";
import type { ClimateWrite } from "./ha/climate.js";
import {
  mockCalendar,
  mockClimate,
  mockClimateHistory,
  mockCountdowns,
  mockDepartures,
  mockPhotos,
  mockShopping,
  mockSpotify,
  mockTemperatures,
  mockWeather,
  weddingSnapshot,
} from "./mock.js";

export class DashboardStore {
  private shopping: ShoppingSnapshot;
  private climateMock: ClimateSnapshot;
  private spotify: SpotifySnapshot;
  private listeners = new Set<(snapshot: DashboardSnapshot) => void>();
  private spotifyAt = Date.now();

  constructor(
    private readonly db: Database.Database,
    private readonly config: DashboardConfig,
    private readonly boards: () => Pick<DashboardSnapshot, "departures" | "stationBoard" | "workBoard" | "koelnBoard" | "cgnBoard"> = () => {
      const board = mockDepartures(config);
      return { departures: board, stationBoard: board, workBoard: board, koelnBoard: board, cgnBoard: board };
    },
    private readonly temperatures: () => TemperatureSnapshot = () => mockTemperatures(config),
    private readonly weather: () => WeatherSnapshot = () => mockWeather(config),
    private readonly calendar: () => CalendarSnapshot = () => mockCalendar(new Date(), config.timezone),
    private readonly photos: () => PhotosSnapshot = mockPhotos,
    private readonly spotifyReal?: () => SpotifySnapshot,
    private readonly shoppingProvider?: () => ShoppingSnapshot,
    private readonly shoppingToggle?: (id: string) => Promise<ShoppingSnapshot>,
    private readonly climateReal?: () => ClimateSnapshot,
    private readonly climateHistoryProvider?: (range: ClimateRange) => Promise<ClimateHistorySnapshot>,
    private readonly climateWrite?: (entityId: string, op: ClimateWrite) => Promise<void>,
  ) {
    this.shopping = mockShopping();
    this.climateMock = mockClimate(config);
    this.spotify = mockSpotify();
    this.spotifyAt = Date.now();
    this.seedTodos();
    this.seedCountdowns();
    if (!this.getSetting("skin")) this.setSetting("skin", config.skin);
  }

  snapshot(): DashboardSnapshot {
    return {
      weather: this.weather(),
      wedding: weddingSnapshot(this.config),
      calendar: this.calendar(),
      countdowns: this.countdowns(),
      shopping: this.shoppingProvider ? this.shoppingProvider() : this.shopping,
      climate: this.climate(),
      temperatures: this.temperatures(),
      todos: this.todos(),
      spotify: this.spotifySection(),
      ...this.boards(),
      photos: this.photos(),
      settings: this.settings(),
    };
  }

  climate(): ClimateSnapshot {
    return this.climateReal ? this.climateReal() : this.climateMock;
  }

  climateHistory(range: ClimateRange): Promise<ClimateHistorySnapshot> {
    return this.climateHistoryProvider ? this.climateHistoryProvider(range) : Promise.resolve(mockClimateHistory(this.config, range));
  }

  notify(): void {
    this.emit();
  }

  subscribe(listener: (snapshot: DashboardSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async toggleShopping(id: string): Promise<ShoppingSnapshot> {
    if (this.shoppingToggle) {
      const next = await this.shoppingToggle(id);
      this.emit();
      return next;
    }
    this.shopping = {
      items: this.shopping.items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    };
    this.emit();
    return this.shopping;
  }

  // Escritura sobre una válvula: con HA real delega en ClimateService (el snapshot
  // llega solo tras el refresh); en mock ajusta el estado local para que la UI responda.
  async setClimate(entityId: string, op: ClimateWrite): Promise<ClimateSnapshot> {
    if (this.climateWrite) {
      await this.climateWrite(entityId, op);
      return this.climate();
    }
    this.climateMock = {
      ...this.climateMock,
      valves: this.climateMock.valves.map((valve) => {
        if (valve.entityId !== entityId) return valve;
        if (op.kind === "target") {
          const target = Math.min(valve.max, Math.max(valve.min, Math.round(op.value * 2) / 2));
          return { ...valve, target, action: target > (valve.current ?? target) ? ("heating" as const) : ("idle" as const) };
        }
        if (op.kind === "preset") return { ...valve, preset: op.value };
        return {
          ...valve,
          preset: op.value ? "comfort" : "off",
          action: op.value ? ("heating" as const) : ("off" as const),
        };
      }),
    };
    this.emit();
    return this.climateMock;
  }

  addTodo(title: string, dueAt?: string | null): TodoSnapshot {
    const item: TodoItem = {
      id: `t-${Date.now()}`,
      title: title.trim(),
      done: false,
      createdAt: new Date().toISOString(),
      dueAt: dueAt ?? null,
    };
    this.db
      .prepare("INSERT INTO todos (id, title, done, created_at, due_at) VALUES (?, ?, 0, ?, ?)")
      .run(item.id, item.title, item.createdAt, item.dueAt);
    this.emit();
    return this.todos();
  }

  toggleTodo(id: string): TodoSnapshot {
    this.db.prepare("UPDATE todos SET done = CASE done WHEN 1 THEN 0 ELSE 1 END WHERE id = ?").run(id);
    this.emit();
    return this.todos();
  }

  updateTodo(id: string, patch: { title?: string; dueAt?: string | null }): TodoSnapshot {
    if (patch.title !== undefined) {
      this.db.prepare("UPDATE todos SET title = ? WHERE id = ?").run(patch.title.trim(), id);
    }
    if (patch.dueAt !== undefined) {
      this.db.prepare("UPDATE todos SET due_at = ? WHERE id = ?").run(patch.dueAt, id);
    }
    this.emit();
    return this.todos();
  }

  deleteTodo(id: string): TodoSnapshot {
    this.db.prepare("DELETE FROM todos WHERE id = ?").run(id);
    this.emit();
    return this.todos();
  }

  addCountdown(title: string, date: string): CountdownSnapshot {
    const id = `c-${Date.now()}`;
    this.db.prepare("INSERT INTO countdowns (id, title, date) VALUES (?, ?, ?)").run(id, title.trim(), date);
    this.emit();
    return this.countdowns();
  }

  updateCountdown(id: string, patch: { title?: string; date?: string }): CountdownSnapshot {
    if (patch.title !== undefined) {
      this.db.prepare("UPDATE countdowns SET title = ? WHERE id = ?").run(patch.title.trim(), id);
    }
    if (patch.date !== undefined) {
      this.db.prepare("UPDATE countdowns SET date = ? WHERE id = ?").run(patch.date, id);
    }
    this.emit();
    return this.countdowns();
  }

  deleteCountdown(id: string): CountdownSnapshot {
    this.db.prepare("DELETE FROM countdowns WHERE id = ?").run(id);
    this.emit();
    return this.countdowns();
  }

  controlSpotify(action: "play" | "pause" | "next" | "previous" | "volume", volume?: number): SpotifySnapshot {
    if (action === "play") {
      this.spotify = { ...this.currentSpotify(), playing: true };
      this.spotifyAt = Date.now();
    }
    if (action === "pause") {
      this.spotify = { ...this.currentSpotify(), playing: false };
      this.spotifyAt = Date.now();
    }
    if (action === "next") {
      this.spotify = {
        ...this.spotify,
        title: "Volver",
        artist: "Luigi Tenco",
        progressMs: 0,
        playing: true,
      };
      this.spotifyAt = Date.now();
    }
    if (action === "previous") {
      this.spotify = {
        ...this.spotify,
        title: "Lontano, lontano",
        artist: "Luigi Tenco",
        progressMs: 0,
        playing: true,
      };
      this.spotifyAt = Date.now();
    }
    if (action === "volume" && volume != null) {
      this.spotify = { ...this.spotify, volume: Math.min(100, Math.max(0, Math.round(volume))) };
    }
    this.emit();
    return this.spotify;
  }

  transferSpotify(deviceId: string): SpotifySnapshot {
    this.spotify = {
      ...this.spotify,
      devices: this.spotify.devices.map((device) => ({ ...device, active: device.id === deviceId })),
    };
    this.emit();
    return this.spotify;
  }

  setSkin(skin: string): SettingsSnapshot {
    this.setSetting("skin", skin);
    this.emit();
    return this.settings();
  }

  private todos(): TodoSnapshot {
    const rows = this.db
      .prepare("SELECT id, title, done, created_at as createdAt, due_at as dueAt FROM todos")
      .all() as { id: string; title: string; done: number; createdAt: string; dueAt: string | null }[];
    const items = rows
      .map((row) => ({
        id: row.id,
        title: row.title,
        done: row.done === 1,
        createdAt: row.createdAt,
        dueAt: row.dueAt,
      }))
      .sort(compareTodos);
    return { items };
  }

  private countdowns(): CountdownSnapshot {
    const rows = this.db.prepare("SELECT id, title, date FROM countdowns").all() as {
      id: string;
      title: string;
      date: string;
    }[];
    const items = rows
      .map((row) => ({
        id: row.id,
        title: row.title,
        date: row.date,
        daysRemaining: daysUntil(row.date, new Date(), this.config.timezone),
      }))
      .sort((a, b) => a.daysRemaining - b.daysRemaining);
    return { items };
  }

  // Primera arranque: las cuentas atrás del mock de siempre pasan a SQLite y desde ahí las gestiona Pedro.
  private seedCountdowns(): void {
    const count = this.db.prepare("SELECT COUNT(*) as n FROM countdowns").get() as { n: number };
    if (count.n > 0) return;
    const insert = this.db.prepare("INSERT OR IGNORE INTO countdowns (id, title, date) VALUES (?, ?, ?)");
    for (const item of mockCountdowns(this.config).items) {
      insert.run(item.id, item.title, item.date);
    }
  }

  private settings(): SettingsSnapshot {
    return { skin: this.getSetting("skin") ?? this.config.skin };
  }

  private currentSpotify(): SpotifySnapshot {
    if (!this.spotify.playing) return this.spotify;
    const elapsed = Date.now() - this.spotifyAt;
    return {
      ...this.spotify,
      progressMs: (this.spotify.progressMs + elapsed) % Math.max(1, this.spotify.durationMs),
    };
  }

  // Spotify real sólo si el servicio está autorizado; si no, el mock de siempre
  // (patrón «sin clave, mock» de HA/OWM/gcal).
  private spotifySection(): SpotifySnapshot {
    const real = this.spotifyReal?.();
    return real && real.authorized ? real : this.currentSpotify();
  }

  private seedTodos(): void {
    const count = this.db.prepare("SELECT COUNT(*) as n FROM todos").get() as { n: number };
    const insert = this.db.prepare(
      "INSERT OR IGNORE INTO todos (id, title, done, created_at, due_at) VALUES (?, ?, ?, ?, ?)",
    );
    const now = new Date();
    const due = (days: number, hour: number) => berlinDue(now, this.config.timezone, days, hour);
    if (count.n === 0) {
      const created = now.toISOString();
      insert.run("todo-1", "Regar las plantas", 0, created, due(1, 9));
      insert.run("todo-2", "Sacar la basura", 0, created, due(0, 20));
      insert.run("todo-3", "Comprar pilas", 1, created, due(2, 18));
      insert.run("todo-4", "Comprar pan", 0, created, due(2, 12));
      insert.run("todo-5", "Llamar al taller", 0, created, due(4, 11));
      return;
    }
    const missing = this.db.prepare("SELECT id FROM todos WHERE due_at IS NULL").all() as { id: string }[];
    const fallback: Record<string, string> = {
      "todo-1": due(1, 9),
      "todo-2": due(0, 20),
      "todo-3": due(2, 18),
    };
    const update = this.db.prepare("UPDATE todos SET due_at = ? WHERE id = ? AND due_at IS NULL");
    for (const row of missing) {
      const dueAt = fallback[row.id];
      if (dueAt) update.run(dueAt, row.id);
    }
    insert.run("todo-4", "Comprar pan", 0, now.toISOString(), due(2, 12));
    insert.run("todo-5", "Llamar al taller", 0, now.toISOString(), due(4, 11));
  }

  private getSetting(key: string): string | null {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  private setSetting(key: string, value: string): void {
    this.db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
  }

  private emit(): void {
    const snapshot = this.snapshot();
    for (const listener of this.listeners) listener(snapshot);
  }
}

function compareTodos(a: TodoItem, b: TodoItem): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.dueAt && b.dueAt && a.dueAt !== b.dueAt) return a.dueAt.localeCompare(b.dueAt);
  if (a.dueAt && !b.dueAt) return -1;
  if (!a.dueAt && b.dueAt) return 1;
  return a.createdAt.localeCompare(b.createdAt);
}

function berlinDue(now: Date, timeZone: string, dayOffset: number, hour: number): string {
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [year, month, day] = key.split("-").map(Number);
  const utcGuess = Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + dayOffset, hour, 0, 0);
  const offset = berlinOffsetMs(new Date(utcGuess), timeZone);
  return new Date(utcGuess - offset).toISOString();
}

function berlinOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUtc = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour") % 24, value("minute"), value("second"));
  return asUtc - date.getTime();
}
