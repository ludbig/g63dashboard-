import type { WeatherCondition } from "@home/shared";

export function WeatherIcon({ condition, size = 22 }: { condition: WeatherCondition; size?: number }) {
  return (
    <svg className="weather-icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {condition === "clear" && (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
        </>
      )}
      {condition === "partly" && (
        <>
          <circle cx="9" cy="9" r="3" />
          <path d="M9 3.5V5M3.5 9H5M14.5 6.2l-1 1" />
          <path d="M8 18h9a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.4 1.4A3 3 0 0 0 8 18z" />
        </>
      )}
      {(condition === "cloudy" || condition === "fog") && (
        <path d="M7 18h10a4 4 0 0 0 .3-8 5.5 5.5 0 0 0-10.5 1.6A3.4 3.4 0 0 0 7 18z" />
      )}
      {condition === "fog" && <path d="M5 21h14M7 19.5h10" />}
      {(condition === "rain" || condition === "storm") && (
        <>
          <path d="M7 15h10a4 4 0 0 0 .3-8 5.5 5.5 0 0 0-10.5 1.6A3.4 3.4 0 0 0 7 15z" />
          <path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3" />
        </>
      )}
      {condition === "storm" && <path d="M12 14l-2 4h3l-1 3" />}
      {condition === "snow" && (
        <>
          <path d="M7 15h10a4 4 0 0 0 .3-8 5.5 5.5 0 0 0-10.5 1.6A3.4 3.4 0 0 0 7 15z" />
          <path d="M9 19h.01M12 20h.01M15 19h.01" />
        </>
      )}
    </svg>
  );
}
