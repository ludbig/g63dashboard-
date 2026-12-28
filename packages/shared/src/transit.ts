export function minutesUntil(iso: string, now: Date): number {
  return Math.max(0, Math.round((Date.parse(iso) - now.getTime()) / 60_000));
}

export function delayMinutes(plannedIso: string, estimatedIso: string): number {
  return Math.max(0, Math.round((Date.parse(estimatedIso) - Date.parse(plannedIso)) / 60_000));
}
