import { minutesUntil } from "@home/shared";

export function clock(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function liveMinutes(iso: string, now: Date): number {
  return minutesUntil(iso, now);
}
