import type {
  CalendarSnapshot,
  CityWeather,
  ClimateHistorySnapshot,
  ClimateRange,
  ClimateSnapshot,
  CountdownSnapshot,
  DashboardConfig,
  DeparturesSnapshot,
  HistoryPoint,
  PhotosSnapshot,
  ShoppingSnapshot,
  SpotifySnapshot,
  TemperatureSnapshot,
  WeatherCondition,
  WeatherSnapshot,
} from "@home/shared";
import { daysUntil, weddingMilestone } from "@home/shared";

const CONDITIONS: Record<string, { temperature: number; condition: WeatherCondition; label: string; feelsLike: number; windKmh: number; humidity: number }> = {
  dusseldorf: { temperature: 4, condition: "rain", label: "Lluvia", feelsLike: 1, windKmh: 22, humidity: 86 },
  chascomus: { temperature: 27, condition: "partly", label: "Parcial", feelsLike: 29, windKmh: 14, humidity: 62 },
  barcelona: { temperature: 13, condition: "clear", label: "Despejado", feelsLike: 12, windKmh: 9, humidity: 58 },
  miggiano: { temperature: 11, condition: "cloudy", label: "Nublado", feelsLike: 10, windKmh: 16, humidity: 71 },
};

export function mockWeather(config: DashboardConfig, now = new Date()): WeatherSnapshot {
  return {
    updatedAt: now.toISOString(),
    cities: config.cities.map((city) => cityWeather(city.id, city.name, city.primary, city.detail, now)),
  };
}

function cityWeather(
  id: string,
  name: string,
  primary: boolean,
  detail: "current" | "extended",
  now: Date,
): CityWeather {
  const base = CONDITIONS[id] ?? CONDITIONS.dusseldorf!;
  const current = {
    temperature: base.temperature,
    condition: base.condition,
    label: base.label,
    ...(detail === "extended"
      ? { feelsLike: base.feelsLike, windKmh: base.windKmh, humidity: base.humidity }
      : {}),
  };
  if (detail !== "extended") {
    return { id, name, primary, detail, current };
  }
  const hourly = Array.from({ length: 12 }, (_, index) => {
    const time = new Date(now.getTime() + index * 3_600_000);
    const hour = time.getHours();
    return {
      time: time.toISOString(),
      temperature: base.temperature + Math.round(Math.sin(index / 2) * 2) - (hour < 8 ? 1 : 0),
      condition: (index < 3 ? "rain" : index < 7 ? "cloudy" : "partly") as WeatherCondition,
      precipProb: index < 4 ? 70 - index * 8 : 20,
      precipMm: index < 3 ? [1.6, 0.9, 0.4][index]! : 0,
    };
  });
  const rainRuns = [{ start: hourly[0]!.time, end: hourly[3]!.time, kind: "rain" as const }];
  const daily = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getTime() + index * 86_400_000);
    const labels = ["Lluvia", "Nubes", "Claros", "Despejado", "Chubascos", "Nubes", "Claros"];
    const conditions: WeatherCondition[] = ["rain", "cloudy", "partly", "clear", "rain", "cloudy", "partly"];
    return {
      date: date.toISOString().slice(0, 10),
      min: 1 + (index % 3),
      max: 5 + (index % 4),
      condition: conditions[index] ?? "cloudy",
      label: labels[index] ?? "Nubes",
      precipProb: index === 0 || index === 4 ? 65 : 25,
    };
  });
  return { id, name, primary, detail, current, hourly, daily, rainRuns };
}

export function mockCalendar(now = new Date(), timeZone = "Europe/Berlin"): CalendarSnapshot {
  const day = (offset: number, hour: number, minute = 0) => zonedIso(now, timeZone, offset, hour, minute);
  return {
    events: [
      { id: "e1", title: "Mercado de invierno", start: day(0, 17), end: day(0, 19), allDay: false, calendar: "agenda" },
      { id: "e2", title: "Llamada con la familia", start: day(0, 20, 30), end: day(0, 21), allDay: false, calendar: "agenda" },
      { id: "e3", title: "Dentista", start: day(1, 9, 15), end: day(1, 10), allDay: false, calendar: "agenda" },
      { id: "e4", title: "Prueba del traje", start: day(3, 11), end: day(3, 12, 30), allDay: false, calendar: "agenda" },
      { id: "e5", title: "Cena de ensayo", start: day(6, 21), end: day(6, 23), allDay: false, calendar: "agenda" },
    ],
  };
}

export function mockCountdowns(config: DashboardConfig, now = new Date()): CountdownSnapshot {
  const items = [
    { id: "c1", title: "Vuelos a Buenos Aires", date: shift(now, 46) },
    { id: "c2", title: "Prueba de menú", date: shift(now, 88) },
    { id: "c3", title: config.wedding.title, date: config.wedding.date },
  ];
  return {
    items: items.map((item) => ({
      ...item,
      daysRemaining: daysUntil(item.date, now, config.timezone),
    })),
  };
}

function shift(now: Date, days: number): string {
  const date = new Date(now.getTime() + days * 86_400_000);
  return date.toISOString().slice(0, 10);
}

export function mockShopping(): ShoppingSnapshot {
  return {
    items: [
      { id: "s1", title: "Leche", done: false },
      { id: "s2", title: "Tomates", done: false },
      { id: "s3", title: "Café", done: true },
      { id: "s4", title: "Pan", done: false },
      { id: "s5", title: "Limones", done: false },
    ],
  };
}

// Mismo shape que ClimateService para que la pestaña funcione igual sin HA (patrón
// «sin clave, mock»): valores plausibles por posición en config.homeAssistant.valves.
export function mockClimate(config: DashboardConfig, now = new Date()): ClimateSnapshot {
  const presets = ["none", "off", "antifrost", "eco", "comfort", "auto", "on"];
  const seeds = [
    { current: 21.4, target: 22.0, preset: "comfort", position: 65, battery: 92, heating: true },
    { current: 20.8, target: 20.0, preset: "eco", position: 0, battery: 88, heating: false },
  ];
  return {
    updatedAt: now.toISOString(),
    valves: config.homeAssistant.valves.map((valve, index) => {
      const seed = seeds[index % seeds.length]!;
      return {
        entityId: valve.entityId,
        label: valve.label,
        icon: valve.icon,
        available: true,
        current: seed.current,
        target: seed.target,
        min: 5,
        max: 35,
        step: 0.5,
        action: seed.heating ? ("heating" as const) : ("idle" as const),
        preset: seed.preset,
        presets,
        position: seed.position,
        battery: seed.battery,
        windowOpen: false,
      };
    }),
    echoes: config.homeAssistant.echoes.map((echo) => ({ ...echo, online: true })),
  };
}

// Serie sintética determinista (seno diario) para que las gráficas se vean en mock.
export function mockClimateHistory(
  config: DashboardConfig,
  range: ClimateRange,
  now = new Date(),
): ClimateHistorySnapshot {
  const hours = { "30m": 0.5, "1h": 1, "2h": 2, "3h": 3, "6h": 6, "24h": 24, "7d": 168 }[range];
  const stepMs = (hours * 3600_000) / (range === "7d" ? 84 : range === "24h" ? 48 : 36);
  const rooms = config.homeAssistant.historyRooms.map((room, index) => {
    const baseTemp = 21 - index * 0.8;
    const baseHum = 48 + index * 3;
    const temperature: HistoryPoint[] = [];
    const humidity: HistoryPoint[] = [];
    for (let t = now.getTime() - hours * 3600_000; t <= now.getTime(); t += stepMs) {
      const phase = ((t / 3600_000) % 24) / 24;
      temperature.push({ t, v: Math.round((baseTemp + Math.sin(phase * Math.PI * 2) * 1.2) * 10) / 10 });
      if (room.humidityEntity) {
        humidity.push({ t, v: Math.round(baseHum - Math.sin(phase * Math.PI * 2) * 4) });
      }
    }
    return { id: room.id, label: room.label, temperature, humidity };
  });
  return { range, updatedAt: now.toISOString(), rooms };
}

// Mismo shape que las lecturas reales de HA (config homeAssistant.temperatureSensors) para que
// la UI funcione igual en mock y en modo real.
export function mockTemperatures(config: DashboardConfig, now = new Date()): TemperatureSnapshot {
  const byId: Record<string, { celsius: number; humidity?: number }> = {
    "sensor.echo_dot_living_h25_temperatura": { celsius: 21.0 },
    "sensor.hab_principal_temperature": { celsius: 19.5, humidity: 52 },
    "sensor.hab_huespedes_temperature": { celsius: 18.5, humidity: 49 },
  };
  return {
    updatedAt: now.toISOString(),
    sensors: config.homeAssistant.temperatureSensors.flatMap((sensor) => {
      const reading = byId[sensor.entityId];
      return reading ? [{ entityId: sensor.entityId, label: sensor.label, ...reading }] : [];
    }),
  };
}

export function mockSpotify(): SpotifySnapshot {
  return {
    authorized: false,
    playing: true,
    title: "Lontano, lontano",
    artist: "Luigi Tenco",
    album: "Ti ricorderai",
    progressMs: 74_000,
    durationMs: 198_000,
    volume: 42,
    artwork: "",
    devices: [
      { id: "marco", name: "Marco", active: true },
      { id: "salon", name: "Salón", active: false },
      { id: "movil", name: "Móvil", active: false },
    ],
  };
}

export function mockDepartures(config: DashboardConfig): DeparturesSnapshot {
  const preset = {
    id: "todas",
    name: "Wehrhahn",
    originStopId: config.stops[0]?.stationId ?? "mock",
    originName: config.stops[0]?.name ?? "Parada",
    builtin: true,
  };
  const now = Date.now();
  const departures = [
    { id: "d1", line: "U79", destination: "Duisburg Meiderich", minutes: 3, delayMinutes: 0 },
    {
      id: "d2",
      line: "701",
      destination: "Rath",
      minutes: 6,
      delayMinutes: 1,
      origin: "Benrath Bf",
      reasons: ["Verspätung aus vorheriger Fahrt"],
    },
    { id: "d3", line: "U78", destination: "Merkur Spiel-Arena", minutes: 9, delayMinutes: 0 },
    {
      id: "d4",
      line: "S6",
      destination: "Essen Hbf",
      minutes: 12,
      delayMinutes: 2,
      origin: "Köln Hbf",
      cancelled: true,
      terminatesAt: "Düsseldorf Hbf",
      reasons: ["Halt entfällt"],
    },
  ].map((item) => ({
    ...item,
    plannedAt: new Date(now + item.minutes * 60_000).toISOString(),
    estimatedAt: new Date(now + (item.minutes + item.delayMinutes) * 60_000).toISOString(),
  }));
  return {
    stopName: preset.originName,
    updatedAt: new Date(now).toISOString(),
    stale: false,
    refreshSeconds: config.transit.refreshSeconds,
    preset,
    presets: [preset],
    mode: "departures",
    departures,
    journeys: [],
  };
}

export function mockPhotos(): PhotosSnapshot {
  return {
    items: [
      { id: "p1", title: "Chascomús" },
      { id: "p2", title: "Barcelona" },
      { id: "p3", title: "Miggiano" },
      { id: "p4", title: "Düsseldorf" },
      { id: "p5", title: "Laguna" },
      { id: "p6", title: "Mesa" },
    ],
  };
}

export function weddingSnapshot(config: DashboardConfig, now = new Date()) {
  const daysRemaining = daysUntil(config.wedding.date, now, config.timezone);
  return {
    title: config.wedding.title,
    date: config.wedding.date,
    daysRemaining,
    milestone: weddingMilestone(daysRemaining),
  };
}

export function photoSvg(id: string, title: string): string {
  const palettes: Record<string, [string, string, string]> = {
    p1: ["#1b3a4b", "#d9a066", "#f2e8d5"],
    p2: ["#16324f", "#e07a5f", "#f4f1de"],
    p3: ["#2f3d2f", "#c9844a", "#f6efe4"],
    p4: ["#1a1a1a", "#d71921", "#f5f5f5"],
    p5: ["#243b53", "#7aa2b8", "#e8eef2"],
    p6: ["#3d2b1f", "#c4a574", "#f7f1e8"],
  };
  const [a, b, c] = palettes[id] ?? palettes.p1!;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 1280 800">
  <rect width="1280" height="800" fill="${a}"/>
  <circle cx="980" cy="180" r="120" fill="${b}"/>
  <path d="M0 520 C 220 430, 420 610, 680 500 C 900 410, 1080 560, 1280 470 L 1280 800 L 0 800 Z" fill="${b}" opacity="0.85"/>
  <path d="M0 620 C 260 560, 520 700, 820 600 C 1020 530, 1160 640, 1280 590 L 1280 800 L 0 800 Z" fill="${c}" opacity="0.9"/>
  <text x="64" y="720" fill="${c}" font-family="Inter, sans-serif" font-size="42">${escapeXml(title)}</text>
</svg>`;
}

function zonedIso(now: Date, timeZone: string, dayOffset: number, hour: number, minute: number): string {
  const key = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [year, month, day] = key.split("-").map(Number);
  const utcGuess = Date.UTC(year ?? 1970, (month ?? 1) - 1, (day ?? 1) + dayOffset, hour, minute);
  const offset = zoneOffsetMs(new Date(utcGuess), timeZone);
  return new Date(utcGuess - offset).toISOString();
}

function zoneOffsetMs(date: Date, timeZone: string): number {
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

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => {
    switch (char) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      case "'":
        return "&apos;";
      default:
        return "&quot;";
    }
  });
}
