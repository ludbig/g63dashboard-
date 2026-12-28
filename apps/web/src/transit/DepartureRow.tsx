import type { Departure } from "@home/shared";
import { clock, liveMinutes } from "./time";

export function DepartureRow({
  departure,
  now,
  timeZone,
}: {
  departure: Departure;
  now: Date;
  timeZone: string;
}) {
  const minutes = liveMinutes(departure.estimatedAt, now);
  return (
    <div className={departure.cancelled ? "transit-row cancelled" : "transit-row"}>
      <div className="transit-line">{departure.line}</div>
      <div>
        <div>{departure.destination}</div>
        <div className="muted">
          {clock(departure.estimatedAt, timeZone)}
          {departure.platform ? ` · vía ${departure.platform}` : ""}
          {departure.cancelled ? " · cancelado" : ""}
        </div>
      </div>
      <div className="display transit-min">
        {minutes} min
        {departure.delayMinutes > 0 ? <span className="accent"> +{departure.delayMinutes}</span> : null}
      </div>
    </div>
  );
}
