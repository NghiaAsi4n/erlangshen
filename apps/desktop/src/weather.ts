export const WEATHER_CITIES = {
  hanoi: { label: "Hà Nội", lat: 21.03, lon: 105.85, south: false },
  haiphong: { label: "Hải Phòng", lat: 20.86, lon: 106.68, south: false },
  danang: { label: "Đà Nẵng", lat: 16.05, lon: 108.2, south: false },
  hcm: { label: "TP. Hồ Chí Minh", lat: 10.82, lon: 106.63, south: true },
  cantho: { label: "Cần Thơ", lat: 10.03, lon: 105.78, south: true },
} as const;

export type WeatherCity = keyof typeof WEATHER_CITIES;
export type Weather = "storm" | "rain" | "fog" | "hot" | "cold" | "clear" | "cloudy";

/** Open-Meteo needs no account or key. Only the chosen city's coordinates are sent. */
export async function fetchWeather(city: WeatherCity): Promise<Weather> {
  const { lat, lon } = WEATHER_CITIES[city];
  const res = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code`,
    { signal: AbortSignal.timeout(5000) },
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { current } = (await res.json()) as { current: { temperature_2m: number; weather_code: number } };
  return classifyWeather(current.weather_code, current.temperature_2m);
}

/** Codes are WMO weather interpretation codes. */
export function classifyWeather(code: number, celsius: number): Weather {
  if (code >= 95) return "storm";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if (code === 45 || code === 48) return "fog";
  if (celsius >= 34) return "hot";
  if (celsius <= 17) return "cold";
  return code <= 1 ? "clear" : "cloudy";
}
