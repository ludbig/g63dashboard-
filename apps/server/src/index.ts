import { serve } from "@hono/node-server";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { GcalClient } from "./gcal/client.js";
import type { ServiceAccountJson } from "./gcal/client.js";
import { CalendarService } from "./gcal/service.js";
import { HaClient } from "./ha/client.js";
import { ClimateService } from "./ha/climate.js";
import { TemperatureService } from "./ha/service.js";
import { ShoppingService } from "./ha/shopping-service.js";
import { loadConfig, loadEnv } from "./load.js";
import { OwmClient } from "./owm/client.js";
import { WeatherService } from "./owm/service.js";
import { mockPhotos } from "./mock.js";
import { PhotosService } from "./photos/service.js";
import { SpotifyClient } from "./spotify/client.js";
import { SpotifyService } from "./spotify/service.js";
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
// HA real solo si hay URL+token (env del contenedor desde Infisical); si no, mockTemperatures.
const ha = env.HA_URL && env.HA_TOKEN ? new HaClient(env.HA_URL, env.HA_TOKEN) : undefined;
const temperatures = ha ? new TemperatureService(config, ha, () => holder.store?.notify()) : undefined;
const shopping = ha ? new ShoppingService(config, ha, () => holder.store?.notify()) : undefined;
// Válvulas reales (TRV801Z) + histórico del Recorder: mismo patrón, sin HA queda en mock.
const climate = ha ? new ClimateService(config, ha, () => holder.store?.notify()) : undefined;
// Clima real solo si hay OWM_API_KEY (secreto `open-weather-map-api` de Infisical); si no, mock.
const owm = env.OWM_API_KEY ? new OwmClient(env.OWM_API_KEY) : undefined;
const weather = owm ? new WeatherService(config, owm, () => holder.store?.notify()) : undefined;
// Calendario real solo si hay SA (GOOGLE_SA_FILE) y config.calendars.agenda; si no, mock.
const gcalSa =
  env.GOOGLE_SA_FILE && existsSync(env.GOOGLE_SA_FILE)
    ? (JSON.parse(readFileSync(env.GOOGLE_SA_FILE, "utf8")) as ServiceAccountJson)
    : undefined;
const gcal = gcalSa && config.calendars.agenda ? new GcalClient(gcalSa) : undefined;
const agenda = gcal && config.calendars.agenda ? new CalendarService(config, gcal, config.calendars.agenda, () => holder.store?.notify()) : undefined;
// Fotos reales: las publica scripts/gphotos_sync.py (Cronicle, h25) con su manifest.
// Resuelto como load.ts: en Docker el cwd es /app; en pnpm dev es apps/server, así que
// se prueba también ../../config.photosDir antes de quedarse en el mock.
const photosCandidates = [
  resolve(process.cwd(), config.photosDir, "google-album"),
  resolve(process.cwd(), "../../", config.photosDir, "google-album"),
];
const photos = new PhotosService(photosCandidates.find((c) => existsSync(c)) ?? photosCandidates[0]!);
// Spotify real sólo si hay client y secreto (secretos `Spotify-App-client-id` y
// `Spotify-App-client-secret` de Infisical → .env del stack). Sin login OAuth hecho,
// el store sigue mostrando el mock; tras autorizar una vez, la sesión vive en SQLite.
const spotify =
  env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET
    ? new SpotifyService(
        new SpotifyClient(
          env.SPOTIFY_CLIENT_ID,
          env.SPOTIFY_CLIENT_SECRET,
          env.SPOTIFY_REDIRECT_URI || "https://dash.ludbig.com/api/spotify/auth/callback",
        ),
        db,
        () => holder.store?.notify(),
      )
    : undefined;
const store = new DashboardStore(db, config, () => ({
  departures: transit.snapshot(),
  stationBoard: transit.board("todas"),
  workBoard: transit.board("trabajo"),
  koelnBoard: transit.board("koeln"),
  cgnBoard: transit.board("cgn"),
}), temperatures ? () => temperatures.snapshot() : undefined, weather ? () => weather.snapshot() : undefined, agenda ? () => agenda.snapshot() : undefined, () => (photos.hasReal() ? photos.list() : mockPhotos()), spotify ? () => spotify.snapshot() : undefined, shopping ? () => shopping.snapshot() : undefined, shopping ? (id: string) => shopping.toggle(id) : undefined, climate ? () => climate.snapshot() : undefined, climate ? (range: Parameters<ClimateService["history"]>[0]) => climate.history(range) : undefined, climate ? (entityId: string, op: Parameters<ClimateService["write"]>[1]) => climate.write(entityId, op) : undefined);
holder.store = store;
transit.start();
temperatures?.start();
shopping?.start();
climate?.start();
weather?.start();
agenda?.start();
spotify?.start();
// Resuelto desde el módulo, no desde process.cwd(): en el contenedor el WORKDIR es /app
// y ../web/dist apuntaría a /web/dist (inexistente), dejando el frontal sin montar → 404.
// Desde apps/server/dist el relative ../../web/dist funciona igual en dev y en Docker.
const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../web/dist");
const app = createApp(store, config, existsSync(webRoot) ? webRoot : undefined, transit, photos, spotify, env.LOCALIZADOR_URL && env.LOCALIZADOR_TOKEN ? { url: env.LOCALIZADOR_URL, token: env.LOCALIZADOR_TOKEN } : undefined);

serve({ fetch: app.fetch, port: env.PORT, hostname: env.HOST }, (info) => {
  console.log(
    `home-dashboard en http://${info.address}:${info.port} (temperaturas: ${ha ? "HA real" : "mock"}, climatización: ${climate ? `HA ${config.homeAssistant.valves.length} válvulas` : "mock"}, compra: ${shopping ? `HA ${config.homeAssistant.shoppingList}` : "mock"}, clima: ${owm ? "OWM real" : "mock"}, agenda: ${gcal ? "Google real" : "mock"}, fotos: ${photos.hasReal() ? "Google álbum" : "mock"}, spotify: ${spotify ? (spotify.authorized() ? "real" : "pendiente OAuth") : "mock"})`,
  );
});
