import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { loadConfig, loadEnv } from "./load.js";
import { DashboardStore } from "./store.js";

const env = loadEnv();
if (!env.MOCK_DATA) {
  console.error("Las integraciones reales todavía no están conectadas. Arranca con MOCK_DATA=true.");
  process.exit(1);
}

const config = loadConfig();
const db = openDb(process.env.DB_PATH ?? resolve(process.cwd(), "../../data/db/dashboard.db"));
const store = new DashboardStore(db, config);
const webRoot = resolve(process.cwd(), "../web/dist");
const app = createApp(store, config, existsSync(webRoot) ? webRoot : undefined);

serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  console.log(`home-dashboard en http://${info.address}:${info.port} (mock)`);
});
