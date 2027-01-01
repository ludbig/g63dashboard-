export type WeatherCondition =
  | "clear"
  | "partly"
  | "cloudy"
  | "rain"
  | "snow"
  | "fog"
  | "storm";

export interface WeatherCurrent {
  temperature: number;
  condition: WeatherCondition;
  label: string;
  feelsLike?: number;
  windKmh?: number;
  humidity?: number;
}

export interface WeatherHour {
  time: string;
  temperature: number;
  condition: WeatherCondition;
  precipProb: number;
  /** Litros por m² previstos en la ranura (3 h). 0 = sin precipitación. */
  precipMm: number;
}

/** Intervalo continuo con precipitación real prevista, calculado sobre la serie horaria. */
export interface RainWindow {
  start: string;
  end: string;
  kind: "rain" | "snow";
}

export interface WeatherDay {
  date: string;
  min: number;
  max: number;
  condition: WeatherCondition;
  label: string;
  precipProb: number;
}

export interface CityWeather {
  id: string;
  name: string;
  primary: boolean;
  detail: "current" | "extended";
  current: WeatherCurrent;
  hourly?: WeatherHour[];
  daily?: WeatherDay[];
  /** Ventanas de lluvia/nieve detectadas en la previsión horaria (solo ciudad extendida). */
  rainRuns?: RainWindow[];
}

export interface WeatherSnapshot {
  updatedAt: string;
  cities: CityWeather[];
}

export interface WeddingSnapshot {
  title: string;
  date: string;
  daysRemaining: number;
  milestone: string | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  calendar: "agenda" | "countdown";
}

export interface CalendarSnapshot {
  events: CalendarEvent[];
}

export interface CountdownItem {
  id: string;
  title: string;
  date: string;
  daysRemaining: number;
}

export interface CountdownSnapshot {
  items: CountdownItem[];
}

export interface ShoppingItem {
  id: string;
  title: string;
  done: boolean;
}

export interface ShoppingSnapshot {
  items: ShoppingItem[];
}

// Válvulas termostáticas reales (Moes TRV801Z vía zigbee2mqtt → HA climate.*).
// On/off y modo viven en `preset` (el TRV no admite system_mode por set);
// `action` viene de hvac_action (running_state: idle|heat) y `position` del
// apertura de válvula (sensor.*_position).
export interface ValveReading {
  entityId: string;
  label: string;
  icon: string;
  available: boolean;
  current: number | null;
  target: number | null;
  min: number;
  max: number;
  step: number;
  action: "heating" | "idle" | "off" | "unknown";
  preset: string | null;
  presets: string[];
  position: number | null;
  battery: number | null;
  windowOpen: boolean | null;
}

export interface EchoPresence {
  entityId: string;
  label: string;
  online: boolean;
}

export interface ClimateSnapshot {
  updatedAt: string;
  valves: ValveReading[];
  echoes: EchoPresence[];
}

export type ClimateRange = "30m" | "1h" | "2h" | "3h" | "6h" | "24h" | "7d";

// Orden = orden del dropdown. Etiquetas cortas para el selector y el título de sección.
export const CLIMATE_RANGES: readonly ClimateRange[] = ["30m", "1h", "2h", "3h", "6h", "24h", "7d"];
export const CLIMATE_RANGE_LABELS: Record<ClimateRange, string> = {
  "30m": "30 min",
  "1h": "1 h",
  "2h": "2 h",
  "3h": "3 h",
  "6h": "6 h",
  "24h": "24 h",
  "7d": "7 d",
};

export interface HistoryPoint {
  /** epoch ms */
  t: number;
  v: number;
}

export interface RoomHistory {
  id: string;
  label: string;
  temperature: HistoryPoint[];
  humidity: HistoryPoint[];
}

export interface ClimateHistorySnapshot {
  range: ClimateRange;
  updatedAt: string;
  rooms: RoomHistory[];
}

export interface TemperatureReading {
  entityId: string;
  label: string;
  celsius: number | null;
  humidity?: number | undefined;
}

export interface TemperatureSnapshot {
  updatedAt: string;
  sensors: TemperatureReading[];
}

export interface TodoItem {
  id: string;
  title: string;
  done: boolean;
  createdAt: string;
  dueAt: string | null;
}

export interface TodoSnapshot {
  items: TodoItem[];
}

export interface SpotifyDevice {
  id: string;
  name: string;
  active: boolean;
}

export interface SpotifySnapshot {
  /** false mientras no se ha completado el OAuth (el widget ofrece «Conectar Spotify»). */
  authorized: boolean;
  playing: boolean;
  title: string;
  artist: string;
  album: string;
  progressMs: number;
  durationMs: number;
  volume: number;
  artwork: string;
  devices: SpotifyDevice[];
}

export interface Departure {
  id: string;
  line: string;
  destination: string;
  minutes: number;
  delayMinutes: number;
  plannedAt: string;
  estimatedAt: string;
  platform?: string;
  product?: string;
  cancelled?: boolean;
  origin?: string;
  reasons?: string[];
  terminatesAt?: string;
}

export interface TransitLeg {
  line: string;
  destination: string;
  from: string;
  to: string;
  departurePlanned: string;
  departureEstimated: string;
  arrivalPlanned: string;
  arrivalEstimated: string;
  delayMinutes: number;
  platform?: string;
  walk: boolean;
}

export interface JourneyOption {
  id: string;
  direct: boolean;
  departurePlanned: string;
  departureEstimated: string;
  arrivalPlanned: string;
  arrivalEstimated: string;
  minutes: number;
  delayMinutes: number;
  durationMinutes: number;
  transfers: number;
  legs: TransitLeg[];
}

export interface TransitPreset {
  id: string;
  name: string;
  originStopId: string;
  originName: string;
  destinationStopId?: string;
  destinationName?: string;
  builtin: boolean;
}

export interface TransitStop {
  id: string;
  name: string;
}

export interface DeparturesSnapshot {
  stopName: string;
  updatedAt: string;
  stale: boolean;
  refreshSeconds: number;
  preset: TransitPreset;
  presets: TransitPreset[];
  mode: "departures" | "journeys";
  departures: Departure[];
  journeys: JourneyOption[];
}

export interface PhotoItem {
  id: string;
  title: string;
}

export interface PhotosSnapshot {
  items: PhotoItem[];
}

export interface SettingsSnapshot {
  skin: string;
}

export interface DashboardSnapshot {
  weather: WeatherSnapshot;
  wedding: WeddingSnapshot;
  calendar: CalendarSnapshot;
  countdowns: CountdownSnapshot;
  shopping: ShoppingSnapshot;
  climate: ClimateSnapshot;
  temperatures: TemperatureSnapshot;
  todos: TodoSnapshot;
  spotify: SpotifySnapshot;
  departures: DeparturesSnapshot;
  stationBoard: DeparturesSnapshot;
  workBoard: DeparturesSnapshot;
  koelnBoard: DeparturesSnapshot;
  cgnBoard: DeparturesSnapshot;
  photos: PhotosSnapshot;
  settings: SettingsSnapshot;
}

export type StreamEvent =
  | { type: "snapshot"; payload: DashboardSnapshot }
  | { type: "patch"; channel: keyof DashboardSnapshot; payload: DashboardSnapshot[keyof DashboardSnapshot] };
