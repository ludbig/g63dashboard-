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
}
