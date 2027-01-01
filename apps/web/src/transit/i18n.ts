import type { Departure } from "@home/shared";

/** VRR/DB devuelve los avisos en alemán; aquí se pasan a español los patrones frecuentes. */
const PATTERNS: [RegExp, string][] = [
  [/versp[äa]tung eines vorausfahrenden zug/i, "Retraso de un tren que le precede"],
  [/versp[äa]tung aus vorheriger fahrt/i, "Retraso acumulado del servicio anterior"],
  [/versp[äa]tung/i, "Retraso"],
  [/wagen fehlen/i, "Faltan varios coches en el tren"],
  [/terminiert|early termination/i, "Termina aquí su recorrido"],
  [/f[äa]llt aus/i, "El servicio no circula"],
  [/entf[äa]llt/i, "Parada o servicio suprimido"],
  [/ausfall/i, "Supresión del servicio"],
  [/schienenersatz|ersatzverkehr/i, "Transporte sustitutivo por carretera"],
  [/umleitung|strecken[äa]nderung|[äa]nderung im zuglauf/i, "Desvío: cambia de recorrido"],
  [/gleiswechsel|gleis[äa]nderung|anderes gleis|abweichendes gleis/i, "Cambio de andén"],
  [/personenschaden/i, "Incidente de personas en la vía"],
  [/unwetter|\bsturm\b|hochwasser|\bschnee\b|gl[äa]tte|\beis\b|glatteis|vereisung/i, "Incidencia meteorológica"],
  [/signalst[öo]rung|st[öo]rung an der signal|weichenst[öo]rung/i, "Avería en la señalización"],
  [/st[öo]rung/i, "Incidencia técnica"],
  [/anschluss/i, "Posible pérdida de correspondencia"],
  [/wlan/i, "WiFi disponible"],
  [/rollstuhl|barrierefrei/i, "Acceso para silla de ruedas"],
];

export function translateReason(text: string): string {
  for (const [pattern, spanish] of PATTERNS) if (pattern.test(text)) return spanish;
  return text;
}

export function statusLabel(departure: Departure): string {
  if (departure.cancelled) return "Cancelado";
  if (departure.delayMinutes > 0) return `${departure.delayMinutes} min de retraso`;
  return "A la hora";
}
