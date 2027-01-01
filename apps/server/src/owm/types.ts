// Tipos mínimos de la respuesta de OpenWeatherMap (2.5, métrico, lang=es).
// One Call 3.0 NO está disponible con la clave actual (401: requiere plan aparte).

export interface OwmWeather {
  id: number;
  main: string;
  description: string;
  icon: string;
}

export interface OwmCurrent {
  coord: { lon: number; lat: number };
  weather: OwmWeather[];
  main: { temp: number; feels_like: number; temp_min: number; temp_max: number; humidity: number };
  wind: { speed: number; deg?: number };
  dt: number;
}

export interface OwmSlot {
  dt: number;
  main: { temp: number; feels_like: number; temp_min: number; temp_max: number; humidity: number };
  weather: OwmWeather[];
  pop: number;
  rain?: Record<string, number>;
  snow?: Record<string, number>;
}

export interface OwmForecast {
  list: OwmSlot[];
}
