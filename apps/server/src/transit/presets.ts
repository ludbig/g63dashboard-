import type Database from "better-sqlite3";
import type { DashboardConfig, TransitPreset } from "@home/shared";

interface PresetRow {
  id: string;
  name: string;
  origin_stop_id: string;
  origin_name: string;
  destination_stop_id: string | null;
  destination_name: string | null;
  builtin: number;
}

export class PresetStore {
  constructor(
    private readonly db: Database.Database,
    config: DashboardConfig,
  ) {
    this.seed(config);
  }

  list(): TransitPreset[] {
    const rows = this.db
      .prepare(
        `SELECT id, name, origin_stop_id, origin_name, destination_stop_id, destination_name, builtin
         FROM transit_presets ORDER BY builtin DESC, rowid ASC`,
      )
      .all() as PresetRow[];
    return rows.map(toPreset);
  }

  get(id: string): TransitPreset | undefined {
    return this.list().find((preset) => preset.id === id);
  }

  active(): TransitPreset {
    const saved = this.db.prepare("SELECT value FROM settings WHERE key = ?").get("transitPreset") as
      | { value: string }
      | undefined;
    return this.get(saved?.value ?? "") ?? this.get("todas") ?? this.list()[0]!;
  }

  activate(id: string): TransitPreset {
    const preset = this.get(id);
    if (!preset) throw new Error("Preset no encontrado");
    this.db
      .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run("transitPreset", preset.id);
    return preset;
  }

  add(input: {
    name: string;
    originStopId: string;
    originName: string;
    destinationStopId: string;
    destinationName: string;
  }): TransitPreset {
    const preset: TransitPreset = {
      id: `preset-${Date.now()}`,
      name: input.name.trim(),
      originStopId: input.originStopId,
      originName: input.originName,
      destinationStopId: input.destinationStopId,
      destinationName: input.destinationName,
      builtin: false,
    };
    this.db
      .prepare(
        `INSERT INTO transit_presets
         (id, name, origin_stop_id, origin_name, destination_stop_id, destination_name, builtin)
         VALUES (?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        preset.id,
        preset.name,
        preset.originStopId,
        preset.originName,
        preset.destinationStopId,
        preset.destinationName,
      );
    return preset;
  }

  remove(id: string): void {
    const preset = this.get(id);
    if (!preset) throw new Error("Preset no encontrado");
    if (preset.builtin) throw new Error("Los presets fijos no se borran");
    this.db.prepare("DELETE FROM transit_presets WHERE id = ?").run(id);
    if (this.active().id === id) this.activate(this.list()[0]!.id);
  }

  private seed(config: DashboardConfig): void {
    const insert = this.db.prepare(
      `INSERT INTO transit_presets
       (id, name, origin_stop_id, origin_name, destination_stop_id, destination_name, builtin)
       VALUES (?, ?, ?, ?, ?, ?, 1)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         origin_stop_id = excluded.origin_stop_id,
         origin_name = excluded.origin_name,
         destination_stop_id = excluded.destination_stop_id,
         destination_name = excluded.destination_name,
         builtin = 1`,
    );
    for (const preset of config.transit.presets) {
      insert.run(
        preset.id,
        preset.name,
        preset.originStopId,
        preset.originName,
        preset.destinationStopId ?? null,
        preset.destinationName ?? null,
      );
    }
  }
}

function toPreset(row: PresetRow): TransitPreset {
  const preset: TransitPreset = {
    id: row.id,
    name: row.name,
    originStopId: row.origin_stop_id,
    originName: row.origin_name,
    builtin: row.builtin === 1,
  };
  if (row.destination_stop_id) preset.destinationStopId = row.destination_stop_id;
  if (row.destination_name) preset.destinationName = row.destination_name;
  return preset;
}
