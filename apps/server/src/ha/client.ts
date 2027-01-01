import type { HaEntityState } from "./temperatures.js";

// Cliente mínimo de la API REST de Home Assistant (h25, http://192.168.0.179:8484 desde el
// contenedor). Solo lectura por ahora: el resto (call_service para objetivos de termostato)
// llegará cuando existan entidades climate.* reales.
export class HaClient {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async states(timeoutMs = 5000): Promise<HaEntityState[]> {
    const response = await this.fetchImpl(`${this.url.replace(/\/$/, "")}/api/states`, {
      headers: { Authorization: `Bearer ${this.token}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`HA ${response.status}`);
    return (await response.json()) as HaEntityState[];
  }

  async callService(domain: string, service: string, data: Record<string, unknown>): Promise<void> {
    const response = await this.fetchImpl(`${this.url.replace(/\/$/, "")}/api/services/${domain}/${service}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`HA service ${domain}.${service} -> ${response.status}`);
  }

  // Histórico del Recorder. Ojo: este HA devuelve un solo grupo por petición
  // (ignora filter_entity_id repetidos), así que se consulta entidad a entidad.
  // minimal_response: solo la primera entrada trae atributos (con entity_id).
  async history(
    entityId: string,
    startIso: string,
    endIso: string,
    timeoutMs = 15000,
  ): Promise<HaHistoryEntry[]> {
    const url = new URL(`${this.url.replace(/\/$/, "")}/api/history/period/${startIso}`);
    url.searchParams.set("end_time", endIso);
    url.searchParams.set("filter_entity_id", entityId);
    url.searchParams.set("minimal_response", "");
    const response = await this.fetchImpl(url.toString(), {
      headers: { Authorization: `Bearer ${this.token}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`HA history ${entityId} -> ${response.status}`);
    const groups = (await response.json()) as { state: string; last_changed: string }[][];
    return groups.flat();
  }

  // Los ítems de un `todo.*` no viajan en /api/states: el estado es solo el recuento.
  // Hay que pedirlos con todo.get_items y return_response. Sin status, HA devuelve
  // solo los pendientes; pedimos también los completados para poder desmarcarlos.
  async getTodoItems(entityId: string): Promise<HaTodoItem[]> {
    const response = await this.fetchImpl(
      `${this.url.replace(/\/$/, "")}/api/services/todo/get_items?return_response`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ entity_id: entityId, status: ["needs_action", "completed"] }),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!response.ok) throw new Error(`HA service todo.get_items -> ${response.status}`);
    const body = (await response.json()) as {
      service_response?: Record<string, { items?: HaTodoItem[] }>;
    };
    return body.service_response?.[entityId]?.items ?? [];
  }
}

export interface HaTodoItem {
  summary?: string;
  uid?: string;
  status?: string;
  complete?: boolean;
}

export interface HaHistoryEntry {
  state: string;
  last_changed: string;
}
