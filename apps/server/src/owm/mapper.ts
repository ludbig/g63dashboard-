import type { RainWindow, WeatherCondition, WeatherDay, WeatherHour, WeatherCurrent } from "@home/shared";
import type { OwmCurrent, OwmSlot, OwmWeather } from "./types.js";

export function owmCondition(id: number): WeatherCondition {
  if (id >= 200 && id < 300) return "storm";
  if (id >= 300 && id < 600) return "rain";
  if (id >= 600 && id < 700) return "snow";
  if (id >= 700 && id < 800) return "fog";
  if (id === 800) return "clear";
  if (id === 801) return "partly";
  return "cloudy";
}

function firstWeather(list: OwmWeather[]): OwmWeather | undefined {
  return list[0];
}

function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** OWM manda el volumen bajo una clave de ventana ("3h", "1h", "8h"): se toma el primer valor. */
function precipAmount(record?: Record<string, number>): number {
  if (!record) return 0;
  const first = Object.values(record)[0];
  return typeof first === "number" ? first : 0;
}

function slotPrecip(slot: OwmSlot): { mm: number; kind: RainWindow["kind"] | null } {
  const rainMm = precipAmount(slot.rain);
  const snowMm = precipAmount(slot.snow);
  const condition = owmCondition(firstWeather(slot.weather)?.id ?? 800);
  if (snowMm > 0 || condition === "snow") return { mm: Math.max(snowMm, rainMm), kind: "snow" };
  if (rainMm > 0 || condition === "rain" || condition === "storm") return { mm: Math.max(rainMm, snowMm), kind: "rain" };
  return { mm: 0, kind: null };
}

export function mapCurrent(data: OwmCurrent): WeatherCurrent {
  const weather = firstWeather(data.weather);
  return {
    temperature: round1(data.main.temp),
    condition: owmCondition(weather?.id ?? 800),
    label: cap(weather?.description ?? "—"),
    feelsLike: round1(data.main.feels_like),
    windKmh: round1(data.wind.speed * 3.6),
    humidity: Math.round(data.main.humidity),
  };
}

export function mapHours(slots: OwmSlot[], limit = 12): WeatherHour[] {
  return slots.slice(0, limit).map((slot) => {
    const weather = firstWeather(slot.weather);
    return {
      time: new Date(slot.dt * 1000).toISOString(),
      temperature: round1(slot.main.temp),
      condition: owmCondition(weather?.id ?? 800),
      precipProb: Math.round(slot.pop * 100),
      precipMm: round1(slotPrecip(slot).mm),
    };
  });
}

// El free tier da ranuras de 3 h; los días se agrupan por fecha EN LA ZONA DE LA PANTALLA
// (agrupar por UTC metía en el día anterior la ranura 23:00Z = 00:00 CET) y la condición/label
// del día es la de la ranura con peor probabilidad de precipitación.
export function mapDays(slots: OwmSlot[], timeZone = "UTC", limit = 7): WeatherDay[] {
  const dayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const byDate = new Map<string, OwmSlot[]>();
  for (const slot of slots) {
    const date = dayKey.format(new Date(slot.dt * 1000));
    const bucket = byDate.get(date);
    if (bucket) bucket.push(slot);
    else byDate.set(date, [slot]);
  }
  return [...byDate.entries()].slice(0, limit).map(([date, daySlots]) => {
    const worst = daySlots.reduce((acc, slot) => (slot.pop > acc.pop ? slot : acc));
    const weather = firstWeather(worst.weather);
    const temps = daySlots.map((slot) => slot.main.temp);
    const wettest = daySlots.reduce((acc, slot) => (slotPrecip(slot).mm > slotPrecip(acc).mm ? slot : acc));
    const wetKind = slotPrecip(wettest).kind;
    const wetCondition = owmCondition(firstWeather(wettest.weather)?.id ?? 800);
    return {
      date,
      min: round1(Math.min(...temps)),
      max: round1(Math.max(...temps)),
      // Si el día tiene precipitación real, el icono la refleja (storm solo si la ranura lo dice).
      condition: wetKind === "snow" ? "snow" : wetKind === "rain" ? (wetCondition === "storm" ? "storm" : "rain") : owmCondition(weather?.id ?? 800),
      label: cap(weather?.description ?? "—"),
      precipProb: Math.round(worst.pop * 100),
    };
  });
}

// Ventanas de precipitación REAL (volumen o condición de lluvia/nieve, no un pop genérico):
// agrupa ranuras consecutivas del mismo tipo y devuelve las pendientes, la más próxima primero.
export function findRainRuns(slots: OwmSlot[], now = new Date()): RainWindow[] {
  const runs: RainWindow[] = [];
  let open: { endMs: number; kind: RainWindow["kind"]; startMs: number } | undefined;
  const stepMs = slotStepMs(slots);
  for (const slot of slots) {
    const { kind } = slotPrecip(slot);
    const startMs = slot.dt * 1000;
    if (kind) {
      if (open && open.kind === kind && startMs <= open.endMs + stepMs / 2) {
        open.endMs = startMs + stepMs;
      } else {
        if (open) runs.push(close(open));
        open = { kind, startMs, endMs: startMs + stepMs };
      }
    } else if (open) {
      runs.push(close(open));
      open = undefined;
    }
  }
  if (open) runs.push(close(open));
  const nowMs = now.getTime();
  return runs.filter((run) => new Date(run.end).getTime() > nowMs);
}

function close(run: { startMs: number; endMs: number; kind: RainWindow["kind"] }): RainWindow {
  return { start: new Date(run.startMs).toISOString(), end: new Date(run.endMs).toISOString(), kind: run.kind };
}

// Duración de la ranura inferida del primer hueco (3 h en el free tier; 1 h si OWM cambia de formato).
function slotStepMs(slots: OwmSlot[]): number {
  const step = (slots[1]?.dt ?? 0) - (slots[0]?.dt ?? 0);
  return step > 0 ? step * 1000 : 3 * 3_600_000;
}
