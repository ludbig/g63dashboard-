import { delayMinutes, minutesUntil, type Departure, type JourneyOption, type TransitLeg, type TransitStop } from "@home/shared";
import { isWalk, placeName, type EfaJourney, type EfaLocation, type EfaStopEvent } from "./efa.js";

export function parseDepartures(events: EfaStopEvent[], now: Date): Departure[] {
  return events.flatMap((event, index) => {
    const plannedAt = event.departureTimePlanned;
    if (!plannedAt) return [];
    const estimatedAt = event.departureTimeEstimated ?? plannedAt;
    const line = event.transportation?.number?.replace(/\s+/g, "") || event.transportation?.name || "?";
    const platform = event.location?.properties?.platformName || event.location?.properties?.platform;
    const departure: Departure = {
      id: `${line}-${plannedAt}-${index}`,
      line,
      destination: cleanStop(event.transportation?.destination?.name ?? ""),
      minutes: minutesUntil(estimatedAt, now),
      delayMinutes: delayMinutes(plannedAt, estimatedAt),
      plannedAt,
      estimatedAt,
    };
    if (platform) departure.platform = platform;
    if (event.transportation?.product?.name) departure.product = event.transportation.product.name;
    if (event.isCancelled) departure.cancelled = true;
    const reasons = (event.hints ?? []).map((hint) => hint.content?.trim()).filter((text): text is string => !!text);
    if (reasons.length) departure.reasons = reasons;
    const origin = event.transportation?.origin?.name;
    if (origin) departure.origin = cleanStop(origin);
    const early = event.properties?.EarlyTermination;
    if (early) departure.terminatesAt = cleanStop(early);
    return [departure];
  });
}

export function parseJourneys(journeys: EfaJourney[], now: Date): JourneyOption[] {
  return journeys.flatMap((journey, index) => {
    const legs = (journey.legs ?? []).map(parseLeg).filter((leg) => leg.departurePlanned && leg.arrivalPlanned);
    const rides = legs.filter((leg) => !leg.walk);
    const first = rides[0];
    const last = legs.at(-1);
    if (!first || !last) return [];
    const option: JourneyOption = {
      id: `${first.line}-${first.departurePlanned}-${index}`,
      direct:
        rides.length === 1 &&
        (journey.interchanges ?? 0) === 0 &&
        legs.every((leg) => !leg.walk) &&
        /bergisch gladbach/i.test(rides[0]?.destination ?? ""),
      departurePlanned: first.departurePlanned,
      departureEstimated: first.departureEstimated,
      arrivalPlanned: last.arrivalPlanned,
      arrivalEstimated: last.arrivalEstimated,
      minutes: minutesUntil(first.departureEstimated, now),
      delayMinutes: first.delayMinutes,
      durationMinutes: Math.max(
        0,
        Math.round((Date.parse(last.arrivalEstimated) - Date.parse(first.departureEstimated)) / 60_000),
      ),
      transfers: Math.max(0, rides.length - 1),
      legs,
    };
    return [option];
  });
}

export function parseStops(locations: EfaLocation[]): TransitStop[] {
  const seen = new Set<string>();
  const stops: TransitStop[] = [];
  for (const location of locations) {
    if (location.type && location.type !== "stop") continue;
    const id = location.properties?.stopId || location.id;
    const name = cleanStop(location.disassembledName || location.name || "");
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    stops.push({ id, name });
  }
  return stops;
}

export function mergeJourneys(pages: JourneyOption[], limit: number): JourneyOption[] {
  const seen = new Set<string>();
  const merged: JourneyOption[] = [];
  for (const journey of pages) {
    const key = `${journey.departurePlanned}|${journey.legs
      .filter((leg) => !leg.walk)
      .map((leg) => leg.line)
      .join(">")}|${journey.arrivalPlanned}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(journey);
    if (merged.length >= limit) break;
  }
  return merged;
}

function parseLeg(leg: NonNullable<EfaJourney["legs"]>[number]): TransitLeg {
  const walk = isWalk(leg);
  const departurePlanned = leg.origin?.departureTimePlanned ?? leg.origin?.departureTimeEstimated ?? "";
  const departureEstimated = leg.origin?.departureTimeEstimated ?? departurePlanned;
  const arrivalPlanned = leg.destination?.arrivalTimePlanned ?? leg.destination?.arrivalTimeEstimated ?? "";
  const arrivalEstimated = leg.destination?.arrivalTimeEstimated ?? arrivalPlanned;
  const platform = leg.origin?.properties?.platformName || leg.origin?.properties?.platform;
  const parsed: TransitLeg = {
    line: walk ? "a pie" : (leg.transportation?.number ?? "?").replace(/\s+/g, ""),
    destination: cleanStop(leg.transportation?.destination?.name ?? placeName(leg.destination)),
    from: placeName(leg.origin),
    to: placeName(leg.destination),
    departurePlanned,
    departureEstimated,
    arrivalPlanned,
    arrivalEstimated,
    delayMinutes: departurePlanned && departureEstimated ? delayMinutes(departurePlanned, departureEstimated) : 0,
    walk,
  };
  if (platform) parsed.platform = platform;
  return parsed;
}

function cleanStop(name: string): string {
  return name
    .replace(/^D-/, "")
    .replace(/ S-Bahn$/, "")
    .replace(/\s*\(S\)$/, "")
    .replace(/ S$/, "")
    .trim();
}
