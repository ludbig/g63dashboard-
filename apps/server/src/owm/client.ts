import type { OwmCurrent, OwmForecast } from "./types.js";

// API key: secreto `open-weather-map-api` de Infisical → OWM_API_KEY en el .env del stack.
export class OwmClient {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly baseUrl = "https://api.openweathermap.org",
  ) {}

  async current(lat: number, lon: number, timeoutMs = 8000): Promise<OwmCurrent> {
    const url = `${this.baseUrl}/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&lang=es&appid=${this.apiKey}`;
    return (await this.get<OwmCurrent>(url, timeoutMs))!;
  }

  async forecast(lat: number, lon: number, cnt = 40, timeoutMs = 8000): Promise<OwmForecast> {
    const url = `${this.baseUrl}/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&lang=es&cnt=${cnt}&appid=${this.apiKey}`;
    return (await this.get<OwmForecast>(url, timeoutMs))!;
  }

  private async get<T>(url: string, timeoutMs: number): Promise<T | null> {
    const response = await this.fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) throw new Error(`OWM ${response.status}`);
    return (await response.json()) as T;
  }
}
