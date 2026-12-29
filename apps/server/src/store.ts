import type Database from "better-sqlite3";
import type {
  ClimateSnapshot,
  DashboardConfig,
  DashboardSnapshot,
  SettingsSnapshot,
  ShoppingSnapshot,
  SpotifySnapshot,
  TodoItem,
  TodoSnapshot,
} from "@home/shared";
import {
  mockCalendar,
  mockClimate,
  mockCountdowns,
  mockDepartures,
  mockPhotos,
  mockShopping,
  mockSpotify,
  mockWeather,
  weddingSnapshot,
} from "./mock.js";

export class DashboardStore {
  private shopping: ShoppingSnapshot;
  private climate: ClimateSnapshot;
  private spotify: SpotifySnapshot;
  private listeners = new Set<(snapshot: DashboardSnapshot) => void>();
  private spotifyAt = Date.now();

  constructor(
    private readonly db: Database.Database,
    private readonly config: DashboardConfig,
    private readonly boards: () => Pick<DashboardSnapshot, "departures" | "stationBoard" | "workBoard"> = () => {
      const board = mockDepartures(config);
      return { departures: board, stationBoard: board, workBoard: board };
    },
  ) {
    this.shopping = mockShopping();
    this.climate = mockClimate(config);
    this.spotify = mockSpotify();
    this.spotifyAt = Date.now();
    this.seedTodos();
    if (!this.getSetting("skin")) this.setSetting("skin", config.skin);
  }

  snapshot(): DashboardSnapshot {
    return {
      weather: mockWeather(this.config),
      wedding: weddingSnapshot(this.config),
      calendar: mockCalendar(new Date(), this.config.timezone),
      countdowns: mockCountdowns(this.config),
      shopping: this.shopping,
      climate: this.climate,
      todos: this.todos(),
      spotify: this.currentSpotify(),
      ...this.boards(),
      photos: mockPhotos(),
      settings: this.settings(),
    };
  }

  notify(): void {
    this.emit();
  }

  subscribe(listener: (snapshot: DashboardSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  toggleShopping(id: string): ShoppingSnapshot {
    this.shopping = {
      items: this.shopping.items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
    };
    this.emit();
    return this.shopping;
  }

  setClimate(entityId: string, target: number): ClimateSnapshot {
    this.climate = {
      devices: this.climate.devices.map((device) => {
        if (device.entityId !== entityId) return device;
        const next = Math.min(26, Math.max(16, Math.round(target * 2) / 2));
        return {
          ...device,
          target: next,
          state: next > device.current ? "heat" : "idle",
        };
      }),
    };
    this.emit();
    return this.climate;
  }

  addTodo(title: string): TodoSnapshot {
    const item: TodoItem = {
      id: `t-${Date.now()}`,
      title: title.trim(),
      done: false,
      createdAt: new Date().toISOString(),
    };
    this.db
      .prepare("INSERT INTO todos (id, title, done, created_at) VALUES (?, ?, 0, ?)")
      .run(item.id, item.title, item.createdAt);
    this.emit();
    return this.todos();
  }

  toggleTodo(id: string): TodoSnapshot {
    this.db.prepare("UPDATE todos SET done = CASE done WHEN 1 THEN 0 ELSE 1 END WHERE id = ?").run(id);
    this.emit();
    return this.todos();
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
      .prepare("SELECT id, title, done, created_at as createdAt FROM todos ORDER BY done ASC, created_at DESC")
      .all() as { id: string; title: string; done: number; createdAt: string }[];
    return {
      items: rows.map((row) => ({
        id: row.id,
        title: row.title,
        done: row.done === 1,
        createdAt: row.createdAt,
      })),
    };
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

  private seedTodos(): void {
    const count = this.db.prepare("SELECT COUNT(*) as n FROM todos").get() as { n: number };
    if (count.n > 0) return;
    const insert = this.db.prepare("INSERT INTO todos (id, title, done, created_at) VALUES (?, ?, ?, ?)");
    const now = new Date().toISOString();
    insert.run("todo-1", "Regar las plantas", 0, now);
    insert.run("todo-2", "Sacar la basura", 0, now);
    insert.run("todo-3", "Comprar pilas", 1, now);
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
