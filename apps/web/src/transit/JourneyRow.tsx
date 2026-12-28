import type { JourneyOption } from "@home/shared";
import { clock, liveMinutes } from "./time";

export function JourneyRow({
  journey,
  now,
  timeZone,
}: {
  journey: JourneyOption;
  now: Date;
  timeZone: string;
}) {
  const rides = journey.legs.filter((leg) => !leg.walk);
  const first = rides[0];
  const minutes = liveMinutes(journey.departureEstimated, now);
  return (
    <div className="transit-row journey-row">
      <div className="transit-line">{first?.line ?? "—"}</div>
      <div>
        <div className="journey-legs">
          {journey.legs.map((leg, index) => (
            <span key={`${leg.line}-${leg.departurePlanned}-${index}`}>
              {index > 0 ? " → " : ""}
              {leg.walk ? `a pie hasta ${leg.to}` : `${leg.line} ${leg.destination}`}
            </span>
          ))}
        </div>
        <div className="muted">
          {journey.direct
            ? "Directo"
            : journey.transfers === 0
              ? "Sin transbordo"
              : `${journey.transfers} transbordo${journey.transfers === 1 ? "" : "s"}`}
          {` · llega ${clock(journey.arrivalEstimated, timeZone)}`}
          {` · ${journey.durationMinutes} min`}
          {first?.platform ? ` · vía ${first.platform}` : ""}
        </div>
      </div>
      <div className="display transit-min">
        {minutes} min
        {journey.delayMinutes > 0 ? <span className="accent"> +{journey.delayMinutes}</span> : null}
      </div>
    </div>
  );
}
