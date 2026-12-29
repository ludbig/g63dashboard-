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
}
