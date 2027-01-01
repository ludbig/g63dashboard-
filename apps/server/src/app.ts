import { Hono } from "hono";
import { cors } from "hono/cors";
import { streamSSE } from "hono/streaming";
import { serveStatic } from "@hono/node-server/serve-static";
import { createReadStream, readFileSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import type { DashboardConfig } from "@home/shared";
import { CLIMATE_RANGES, type ClimateRange } from "@home/shared";
import type { ClimateWrite } from "./ha/climate.js";
import { mockPhotos, photoSvg } from "./mock.js";
import type { PhotosService } from "./photos/service.js";
import type { SpotifyService } from "./spotify/service.js";
import type { DashboardStore } from "./store.js";
import type { TransitService } from "./transit/service.js";

export function createApp(
  store: DashboardStore,
  config: DashboardConfig,
  webRoot?: string,
  transit?: TransitService,
  photos?: PhotosService,
  spotify?: SpotifyService,
  calls?: { url: string; token: string },
) {
  const app = new Hono();
  app.use("/api/*", cors());

  app.get("/api/health", (c) => c.json({ ok: true, mock: true }));
  // Versión del build servido (meta embebida por vite en dist/index.html). El frontal la compara
  // con su __BUILD__ y, si cambió, se recarga con URL nueva: el marco se actualiza solo tras deploy.
  app.get("/api/version", (c) => {
    let version = "";
    if (webRoot) {
      try {
        const html = readFileSync(join(webRoot, "index.html"), "utf8");
        version = html.match(/name="build" content="([^"]+)"/)?.[1] ?? "";
      } catch {
        // dist aún no montado: versión vacía (el cliente ignora)
      }
    }
    return c.json({ version }, 200, { "cache-control": "no-store" });
  });
  app.get("/api/config", (c) =>
    c.json({
      locale: config.locale,
      timezone: config.timezone,
      night: config.night,
      idleReturnSeconds: config.idleReturnSeconds,
      mobileUiUrl: config.mobileUiUrl,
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
  app.post("/api/shopping/:id/toggle", async (c) => c.json(await store.toggleShopping(c.req.param("id"))));
  app.get("/api/climate", (c) => c.json(store.climate()));
  app.get("/api/climate/history", async (c) => {
    const range = c.req.query("range") ?? "24h";
    if (!CLIMATE_RANGES.includes(range as ClimateRange)) return c.json({ error: "range debe ser 30m|1h|2h|3h|6h|24h|7d" }, 400);
    return c.json(await store.climateHistory(range as ClimateRange));
  });
  app.get("/api/temperatures", (c) => c.json(store.snapshot().temperatures));
  // Escrituras sobre las válvulas reales (HA call_service). Un fallo de HA es 502:
  // el frontal muestra el optimistic update y lo descarta si el snapshot no lo confirma.
  const climateRoute = async (
    c: { req: { param(name: string): string; json(): Promise<Record<string, unknown>> } },
    build: (body: Record<string, unknown>) => ClimateWrite | string,
  ) => {
    const body = await c.req.json();
    const op = build(body);
    if (typeof op === "string") return { error: op, status: 400 as const };
    try {
      return { snapshot: await store.setClimate(c.req.param("entity"), op) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "HA", status: 502 as const };
    }
  };
  app.post("/api/climate/:entity/target", async (c) => {
    const result = await climateRoute(c, (body) =>
      typeof body.target === "number" ? { kind: "target", value: body.target } : "target requerido",
    );
    return "snapshot" in result ? c.json(result.snapshot) : c.json({ error: result.error }, result.status);
  });
  app.post("/api/climate/:entity/preset", async (c) => {
    const result = await climateRoute(c, (body) =>
      typeof body.preset === "string" && body.preset ? { kind: "preset", value: body.preset } : "preset requerido",
    );
    return "snapshot" in result ? c.json(result.snapshot) : c.json({ error: result.error }, result.status);
  });
  app.post("/api/climate/:entity/power", async (c) => {
    const result = await climateRoute(c, (body) =>
      typeof body.on === "boolean" ? { kind: "power", value: body.on } : "on (boolean) requerido",
    );
    return "snapshot" in result ? c.json(result.snapshot) : c.json({ error: result.error }, result.status);
  });
  app.get("/api/todos", (c) => c.json(store.snapshot().todos));
  app.post("/api/todos", async (c) => {
    const body = (await c.req.json()) as { title?: string; dueAt?: string | null };
    if (!body.title?.trim()) return c.json({ error: "title requerido" }, 400);
    return c.json(store.addTodo(body.title, body.dueAt ?? null));
  });
  app.post("/api/todos/:id/toggle", (c) => c.json(store.toggleTodo(c.req.param("id"))));
  app.patch("/api/todos/:id", async (c) => {
    const body = (await c.req.json()) as { title?: string; dueAt?: string | null };
    if (body.title !== undefined && !body.title.trim()) return c.json({ error: "title vacío" }, 400);
    return c.json(store.updateTodo(c.req.param("id"), body));
  });
  app.delete("/api/todos/:id", (c) => c.json(store.deleteTodo(c.req.param("id"))));
  app.post("/api/countdowns", async (c) => {
    const body = (await c.req.json()) as { title?: string; date?: string };
    if (!body.title?.trim()) return c.json({ error: "title requerido" }, 400);
    if (!body.date || Number.isNaN(Date.parse(body.date))) return c.json({ error: "date YYYY-MM-DD requerida" }, 400);
    return c.json(store.addCountdown(body.title, body.date.slice(0, 10)));
  });
  app.patch("/api/countdowns/:id", async (c) => {
    const body = (await c.req.json()) as { title?: string; date?: string };
    if (body.title !== undefined && !body.title.trim()) return c.json({ error: "title vacío" }, 400);
    if (body.date !== undefined && Number.isNaN(Date.parse(body.date))) return c.json({ error: "date inválida" }, 400);
    const patch: { title?: string; date?: string } = {};
    if (body.title !== undefined) patch.title = body.title;
    if (body.date !== undefined) patch.date = body.date.slice(0, 10);
    return c.json(store.updateCountdown(c.req.param("id"), patch));
  });
  app.delete("/api/countdowns/:id", (c) => c.json(store.deleteCountdown(c.req.param("id"))));
  // Llamar a un móvil de casa: el backend reenvía al Worker localizador (Twilio). El destino es
  // una clave fija (pedro|giulia); los números viven solo como secrets del Worker.
  app.post("/api/calls/:who", async (c) => {
    const who = c.req.param("who");
    if (who !== "pedro" && who !== "giulia") return c.json({ ok: false, error: "destino desconocido" }, 400);
    if (!calls) return c.json({ ok: false, error: "localizador no configurado" }, 503);
    let response: Response;
    try {
      response = await fetch(`${calls.url.replace(/\/$/, "")}/call`, {
        method: "POST",
        headers: { authorization: `Bearer ${calls.token}`, "content-type": "application/json" },
        body: JSON.stringify({ to: who }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      return c.json({ ok: false, error: "localizador inaccesible" }, 502);
    }
    const data = (await response.json().catch(() => ({}))) as { ok?: boolean; callSid?: string; error?: string };
    if (response.ok && data.ok) return c.json({ ok: true, callSid: data.callSid ?? null });
    if (response.status === 429) return c.json({ ok: false, error: "sigue sonando, espera un momento" }, 429);
    return c.json({ ok: false, error: data.error ?? "fallo del localizador" }, 502);
  });
  app.get("/api/spotify/now-playing", (c) => c.json(store.snapshot().spotify));
  app.get("/api/spotify/devices", (c) => c.json({ devices: store.snapshot().spotify.devices }));
  // OAuth authorization code + PKCE. /start guarda el PKCE pendiente y saca al navegador
  // de Spotify; /callback cambia el code por el grant (SQLite) y devuelve al panel.
  // La URI de retorno debe estar dada de alta en el dashboard de desarrollador de Spotify.
  app.get("/api/spotify/auth/start", (c) => {
    if (!spotify) return c.json({ error: "Spotify no está configurado (SPOTIFY_CLIENT_ID/SECRET)" }, 503);
    return c.redirect(spotify.authStartUrl(), 302);
  });
  app.get("/api/spotify/auth/callback", async (c) => {
    if (!spotify) return c.json({ error: "Spotify no está configurado" }, 503);
    const denied = c.req.query("error");
    const code = c.req.query("code");
    const state = c.req.query("state");
    if (denied) return c.json({ error: `Spotify rechazó la autorización: ${denied}` }, 400);
    if (!code || !state) return c.json({ error: "Faltan code o state" }, 400);
    try {
      await spotify.handleCallback(code, state);
      return c.redirect("/");
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "oauth" }, 400);
    }
  });
  app.post("/api/spotify/transfer", async (c) => {
    const body = (await c.req.json()) as { deviceId?: string };
    if (!body.deviceId) return c.json({ error: "deviceId requerido" }, 400);
    if (spotify?.authorized()) return c.json(await spotify.transfer(body.deviceId));
    return c.json(store.transferSpotify(body.deviceId));
  });
  app.post("/api/spotify/control", async (c) => {
    const body = (await c.req.json()) as { action?: "play" | "pause" | "next" | "previous" | "volume"; volume?: number };
    if (!body.action) return c.json({ error: "action requerida" }, 400);
    if (spotify?.authorized()) return c.json(await spotify.control(body.action, body.volume));
    return c.json(store.controlSpotify(body.action, body.volume));
  });
  app.get("/api/departures", (c) => c.json(store.snapshot().departures));
  app.get("/api/transit/stops", async (c) => {
    if (!transit) return c.json({ stops: [] });
    const query = c.req.query("q")?.trim() ?? "";
    if (query.length < 2) return c.json({ stops: [] });
    return c.json({ stops: await transit.searchStops(query) });
  });
  app.post("/api/transit/presets/:id/activate", async (c) => {
    if (!transit) return c.json({ error: "transporte no disponible" }, 503);
    try {
      return c.json(await transit.activate(c.req.param("id")));
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "preset" }, 404);
    }
  });
  app.post("/api/transit/presets", async (c) => {
    if (!transit) return c.json({ error: "transporte no disponible" }, 503);
    const body = (await c.req.json()) as { name?: string; destinationStopId?: string; destinationName?: string };
    if (!body.name?.trim() || !body.destinationStopId || !body.destinationName) {
      return c.json({ error: "nombre y destino requeridos" }, 400);
    }
    return c.json(
      await transit.addPreset({
        name: body.name,
        destinationStopId: body.destinationStopId,
        destinationName: body.destinationName,
      }),
    );
  });
  app.delete("/api/transit/presets/:id", async (c) => {
    if (!transit) return c.json({ error: "transporte no disponible" }, 503);
    try {
      await transit.removePreset(c.req.param("id"));
      return c.json(store.snapshot().departures);
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : "preset" }, 400);
    }
  });
  app.get("/api/photos", (c) => c.json(store.snapshot().photos));
  app.get("/api/photos/:id", (c) => {
    const real = photos?.get(c.req.param("id"));
    if (real) {
      return c.body(Readable.toWeb(createReadStream(real.path)) as ReadableStream, 200, {
        "Content-Type": real.type,
        // el id es el hash del token: una foto reemplazada cambia de id, así que esto es inmutable
        "Cache-Control": "public, max-age=31536000, immutable",
      });
    }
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
      stream.onAbort(() => {
        unsubscribe();
      });
      while (!stream.aborted) {
        await stream.sleep(1000);
      }
    }),
  );

  if (webRoot) {
    // El HTML nunca se cachea (el túnel y el WebView del marco deben ver siempre la última
    // versión); los assets llevan hash de contenido en el nombre, así que son inmutables.
    app.use("*", async (c, next) => {
      await next();
      const path = new URL(c.req.url).pathname;
      if (path === "/" || path.endsWith(".html")) {
        c.res.headers.set("Cache-Control", "no-cache");
      } else if (path.startsWith("/assets/")) {
        c.res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
      }
    });
    app.use("/*", serveStatic({ root: webRoot }));
    app.get("*", serveStatic({ path: `${webRoot}/index.html` }));
  }

  return app;
}
