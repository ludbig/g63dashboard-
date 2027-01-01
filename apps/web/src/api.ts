import type {
  ClimateHistorySnapshot,
  ClimateRange,
  ClimateSnapshot,
  CountdownSnapshot,
  DashboardSnapshot,
  DeparturesSnapshot,
  TodoSnapshot,
  TransitPreset,
  TransitStop,
} from "@home/shared";

export interface PublicConfig {
  locale: string;
  timezone: string;
  night: { start: string; end: string; dim: number };
  idleReturnSeconds: number;
  mobileUiUrl: string;
  wedding: { title: string; date: string };
  cities: { id: string; name: string; primary: boolean; detail: "current" | "extended" }[];
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!response.ok) throw new Error(`${path} ${response.status}`);
  return (await response.json()) as T;
}

export const api = {
  config: () => request<PublicConfig>("/api/config"),
  snapshot: () => request<DashboardSnapshot>("/api/snapshot"),
  toggleShopping: (id: string) => request(`/api/shopping/${id}/toggle`, { method: "POST" }),
  setClimateTarget: (entity: string, target: number) =>
    request<ClimateSnapshot>(`/api/climate/${encodeURIComponent(entity)}/target`, {
      method: "POST",
      body: JSON.stringify({ target }),
    }),
  setClimatePreset: (entity: string, preset: string) =>
    request<ClimateSnapshot>(`/api/climate/${encodeURIComponent(entity)}/preset`, {
      method: "POST",
      body: JSON.stringify({ preset }),
    }),
  setClimatePower: (entity: string, on: boolean) =>
    request<ClimateSnapshot>(`/api/climate/${encodeURIComponent(entity)}/power`, {
      method: "POST",
      body: JSON.stringify({ on }),
    }),
  climateHistory: (range: ClimateRange) => request<ClimateHistorySnapshot>(`/api/climate/history?range=${range}`),
  toggleTodo: (id: string) => request<TodoSnapshot>(`/api/todos/${id}/toggle`, { method: "POST" }),
  addTodo: (title: string, dueAt?: string | null) =>
    request<TodoSnapshot>("/api/todos", { method: "POST", body: JSON.stringify({ title, dueAt: dueAt ?? null }) }),
  updateTodo: (id: string, patch: { title?: string; dueAt?: string | null }) =>
    request<TodoSnapshot>(`/api/todos/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteTodo: (id: string) => request<TodoSnapshot>(`/api/todos/${id}`, { method: "DELETE" }),
  addCountdown: (title: string, date: string) =>
    request<CountdownSnapshot>("/api/countdowns", { method: "POST", body: JSON.stringify({ title, date }) }),
  updateCountdown: (id: string, patch: { title?: string; date?: string }) =>
    request<CountdownSnapshot>(`/api/countdowns/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
  deleteCountdown: (id: string) => request<CountdownSnapshot>(`/api/countdowns/${id}`, { method: "DELETE" }),
  callPhone: (who: "pedro" | "giulia") =>
    request<{ ok: boolean; callSid?: string | null; error?: string }>(`/api/calls/${who}`, { method: "POST" }),
  spotifyControl: (action: string, volume?: number) =>
    request("/api/spotify/control", { method: "POST", body: JSON.stringify({ action, volume }) }),
  spotifyTransfer: (deviceId: string) =>
    request("/api/spotify/transfer", { method: "POST", body: JSON.stringify({ deviceId }) }),
  setSkin: (skin: string) => request("/api/settings", { method: "POST", body: JSON.stringify({ skin }) }),
  departures: () => request<DeparturesSnapshot>("/api/departures"),
  activatePreset: (id: string) => request<DeparturesSnapshot>(`/api/transit/presets/${id}/activate`, { method: "POST" }),
  createPreset: (body: { name: string; destinationStopId: string; destinationName: string }) =>
    request<TransitPreset>("/api/transit/presets", { method: "POST", body: JSON.stringify(body) }),
  searchStops: (query: string) => request<{ stops: TransitStop[] }>(`/api/transit/stops?q=${encodeURIComponent(query)}`),
};
