import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { serveStatic } from "@hono/node-server/serve-static";
import type { DashboardConfig } from "@home/shared";
import { mockPhotos, photoSvg } from "./mock.js";
import type { DashboardStore } from "./store.js";

export function createApp(store: DashboardStore, config: DashboardConfig, webRoot?: string) {
  const app = new Hono();
  app.use("/api/*", cors());

  app.get("/api/health", (c) => c.json({ ok: true, mock: true }));
  app.get("/api/config", (c) =>
    c.json({
      locale: config.locale,
      timezone: config.timezone,
      night: config.night,
      idleReturnSeconds: config.idleReturnSeconds,
      wedding: config.wedding,
      cities: config.cities.map(({ id, name, primary, detail }) => ({ id, name, primary, detail })),
    }),
  );
  app.get("/api/snapshot", (c) => c.json(store.snapshot()));
  app.get("/api/weather", (c) => c.json(store.snapshot().weather));
  app.get("/api/wedding", (c) => c.json(store.snapshot().wedding));
  app.get("/api/calendar", (c) => c.json(store.snapshot().calendar));
  app.get("/api/countdowns", (c) => c.json(store.snapshot().countdowns));
  app.get("/api/shopping", (c) => c.json(store.snapshot().shopping));
  app.post("/api/shopping/:id/toggle", (c) => c.json(store.toggleShopping(c.req.param("id"))));
  app.get("/api/climate", (c) => c.json(store.snapshot().climate));
  app.post("/api/climate/:entity/target", async (c) => {
    const body = (await c.req.json()) as { target?: number };
    if (typeof body.target !== "number") return c.json({ error: "target requerido" }, 400);
    return c.json(store.setClimate(c.req.param("entity"), body.target));
  });
  app.get("/api/todos", (c) => c.json(store.snapshot().todos));
  app.post("/api/todos", async (c) => {
    const body = (await c.req.json()) as { title?: string };
    if (!body.title?.trim()) return c.json({ error: "title requerido" }, 400);
    return c.json(store.addTodo(body.title));
  });
  app.post("/api/todos/:id/toggle", (c) => c.json(store.toggleTodo(c.req.param("id"))));
  app.get("/api/spotify/now-playing", (c) => c.json(store.snapshot().spotify));
  app.get("/api/spotify/devices", (c) => c.json({ devices: store.snapshot().spotify.devices }));
  app.post("/api/spotify/transfer", async (c) => {
    const body = (await c.req.json()) as { deviceId?: string };
    if (!body.deviceId) return c.json({ error: "deviceId requerido" }, 400);
    return c.json(store.transferSpotify(body.deviceId));
  });
  app.post("/api/spotify/control", async (c) => {
    const body = (await c.req.json()) as { action?: "play" | "pause" | "next" | "previous" | "volume"; volume?: number };
    if (!body.action) return c.json({ error: "action requerida" }, 400);
    return c.json(store.controlSpotify(body.action, body.volume));
  });
  app.get("/api/departures", (c) => c.json(store.snapshot().departures));
  app.get("/api/photos", (c) => c.json(store.snapshot().photos));
  app.get("/api/photos/:id", (c) => {
    const photo = mockPhotos().items.find((item) => item.id === c.req.param("id"));
    if (!photo) return c.text("No encontrada", 404);
    return c.body(photoSvg(photo.id, photo.title), 200, { "Content-Type": "image/svg+xml" });
  });
  app.get("/api/settings", (c) => c.json(store.snapshot().settings));
  app.post("/api/settings", async (c) => {
    const body = (await c.req.json()) as { skin?: string };
    if (!body.skin) return c.json({ error: "skin requerido" }, 400);
    return c.json(store.setSkin(body.skin));
  });

  app.get("/api/stream", (c) =>
    streamSSE(c, async (stream) => {
      const send = async () => {
        await stream.writeSSE({ event: "snapshot", data: JSON.stringify(store.snapshot()) });
      };
      await send();
      const unsubscribe = store.subscribe(() => {
        void send();
      });
      const timer = setInterval(() => {
        void send();
      }, 5000);
      stream.onAbort(() => {
        clearInterval(timer);
        unsubscribe();
      });
      while (!stream.aborted) {
        await stream.sleep(1000);
      }
    }),
  );

  if (webRoot) {
    app.use("/*", serveStatic({ root: webRoot }));
    app.get("*", serveStatic({ path: `${webRoot}/index.html` }));
  }

  return app;
}
