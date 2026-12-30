import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export function openDb(path: string): Database.Database {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      done INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      due_at TEXT
    );
    CREATE TABLE IF NOT EXISTS transit_presets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      origin_stop_id TEXT NOT NULL,
      origin_name TEXT NOT NULL,
      destination_stop_id TEXT,
      destination_name TEXT,
      builtin INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS countdowns (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      date TEXT NOT NULL
    );
  `);
  const columns = db.prepare("PRAGMA table_info(todos)").all() as { name: string }[];
  if (!columns.some((column) => column.name === "due_at")) {
    db.exec("ALTER TABLE todos ADD COLUMN due_at TEXT");
  }
  return db;
}
