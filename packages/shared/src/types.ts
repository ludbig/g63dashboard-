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

export interface ClimateDevice {
  entityId: string;
  name: string;
  current: number;
  target: number;
  humidity: number;
  state: "heat" | "idle" | "off";
}

export interface ClimateSnapshot {
  devices: ClimateDevice[];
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
