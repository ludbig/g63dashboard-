import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { loadConfig, loadEnv } from "./load.js";
import { DashboardStore } from "./store.js";
import { PresetStore } from "./transit/presets.js";
import { TransitService } from "./transit/service.js";
import { VrrClient } from "@home/transit";

const env = loadEnv();
if (!env.MOCK_DATA) {
  console.error("Las integraciones reales todavía no están conectadas. Arranca con MOCK_DATA=true.");
  process.exit(1);
}

const config = loadConfig();
const db = openDb(process.env.DB_PATH ?? resolve(process.cwd(), "../../data/db/dashboard.db"));
const presets = new PresetStore(db, config);
const holder: { store?: DashboardStore } = {};
const transit = new TransitService(config, presets, new VrrClient({ timeZone: config.timezone }), () => holder.store?.notify());
const store = new DashboardStore(db, config, () => ({
  departures: transit.snapshot(),
  stationBoard: transit.board("todas"),
  workBoard: transit.board("trabajo"),
}));
holder.store = store;
transit.start();
// Resuelto desde el módulo, no desde process.cwd(): en el contenedor el WORKDIR es /app
// y ../web/dist apuntaría a /web/dist (inexistente), dejando el frontal sin montar → 404.
// Desde apps/server/dist el relative ../../web/dist funciona igual en dev y en Docker.
const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../web/dist");
const app = createApp(store, config, existsSync(webRoot) ? webRoot : undefined, transit);

serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  console.log(`home-dashboard en http://${info.address}:${info.port} (mock)`);
});
