import type { WeatherCondition, WeatherDay, WeatherHour, WeatherCurrent } from "@home/shared";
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

export function mapHours(slots: OwmSlot[]): WeatherHour[] {
  return slots.slice(0, 12).map((slot) => {
    const weather = firstWeather(slot.weather);
    return {
      time: new Date(slot.dt * 1000).toISOString(),
      temperature: round1(slot.main.temp),
      condition: owmCondition(weather?.id ?? 800),
      precipProb: Math.round(slot.pop * 100),
    };
  });
}

// El free tier da ranuras de 3 h; los días se agrupan por fecha ISO (UTC) y la condición/label
// del día es la de la ranura con peor probabilidad de precipitación.
export function mapDays(slots: OwmSlot[]): WeatherDay[] {
  const byDate = new Map<string, OwmSlot[]>();
  for (const slot of slots) {
    const date = new Date(slot.dt * 1000).toISOString().slice(0, 10);
    const bucket = byDate.get(date);
    if (bucket) bucket.push(slot);
    else byDate.set(date, [slot]);
  }
  return [...byDate.entries()].slice(0, 7).map(([date, daySlots]) => {
    const worst = daySlots.reduce((acc, slot) => (slot.pop > acc.pop ? slot : acc));
    const weather = firstWeather(worst.weather);
    const temps = daySlots.map((slot) => slot.main.temp);
    return {
      date,
      min: round1(Math.min(...temps)),
      max: round1(Math.max(...temps)),
      condition: owmCondition(weather?.id ?? 800),
      label: cap(weather?.description ?? "—"),
      precipProb: Math.round(worst.pop * 100),
    };
  });
}
