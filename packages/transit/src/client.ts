import https from "node:https";
import type { Departure, JourneyOption, TransitStop } from "@home/shared";
import type { EfaJourney, EfaLocation, EfaStopEvent } from "./efa.js";
import { mergeJourneys, parseDepartures, parseJourneys, parseStops } from "./parse.js";

const BASE = "https://openservice.vrr.de/openservice";

export interface VrrClientOptions {
  fetchImpl?: typeof fetch;
  timeZone?: string;
}

export class VrrClient {
  private readonly fetchImpl: typeof fetch;
  private readonly timeZone: string;

  constructor(options: VrrClientOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeZone = options.timeZone ?? "Europe/Berlin";
  }

  async departures(stopId: string, limit: number, now = new Date()): Promise<Departure[]> {
    const data = await this.get("XML_DM_REQUEST", {
      outputFormat: "rapidJSON",
      stateless: "1",
      type_dm: "stopID",
      name_dm: stopId,
      mode: "direct",
      useRealtime: "1",
      useProxFootSearch: "0",
      limit: String(limit),
    });
    return parseDepartures((data.stopEvents as EfaStopEvent[] | undefined) ?? [], now);
  }

  async journeys(originStopId: string, destinationStopId: string, limit: number, now = new Date()): Promise<JourneyOption[]> {
    const pages: JourneyOption[] = [];
    let when = now;
    for (let page = 0; page < 5 && pages.length < limit; page += 1) {
      const data = await this.get("XML_TRIP_REQUEST2", {
        outputFormat: "rapidJSON",
        type_origin: "stopID",
        name_origin: originStopId,
        type_destination: "stopID",
        name_destination: destinationStopId,
        calcNumberOfTrips: "6",
        useRealtime: "1",
        itdTripDateTimeDepArr: "dep",
        ...efaClock(when, this.timeZone),
      });
      const parsed = parseJourneys((data.journeys as EfaJourney[] | undefined) ?? [], now);
      const before = pages.length;
      pages.push(...parsed);
      const merged = mergeJourneys(pages, limit);
      pages.length = 0;
      pages.push(...merged);
      if (parsed.length === 0 || pages.length === before) break;
      const last = parsed.at(-1);
      if (!last) break;
      when = new Date(Date.parse(last.departureEstimated) + 60_000);
    }
    return pages.slice(0, limit);
  }

  async searchStops(query: string): Promise<TransitStop[]> {
    const local = /düsseldorf|duesseldorf/i.test(query) ? query : `Düsseldorf ${query}`;
    const [preferred, fallback] = await Promise.all([this.findStops(local), this.findStops(query)]);
    const seen = new Set<string>();
    const needle = query.toLocaleLowerCase("de");
    return [...preferred, ...fallback]
      .filter((stop) => {
        if (seen.has(stop.id)) return false;
        seen.add(stop.id);
        return true;
      })
      .sort((a, b) => Number(b.name.toLocaleLowerCase("de").includes(needle)) - Number(a.name.toLocaleLowerCase("de").includes(needle)))
      .slice(0, 8);
  }

  private async findStops(query: string): Promise<TransitStop[]> {
    const data = await this.get("XML_STOPFINDER_REQUEST", {
      outputFormat: "rapidJSON",
      locationServerActive: "1",
      type_sf: "stop",
      name_sf: query,
      anyMaxSizeHitList: "8",
    });
    const locations = data.locations;
    const list = Array.isArray(locations) ? locations : locations ? [locations] : [];
    return parseStops(list as EfaLocation[]);
  }

  private async get(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
    const url = new URL(`${BASE}/${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    if (this.fetchImpl !== fetch) {
      const response = await this.fetchImpl(url, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`VRR ${path} ${response.status}`);
      return (await response.json()) as Record<string, unknown>;
    }
    return getJson(url);
  }
}

function getJson(url: URL): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: { Accept: "application/json" },
        // Node TLS 1.3 is reset by some middleboxes in front of this host; 1.2 completes.
        maxVersion: "TLSv1.2",
        timeout: 15_000,
      },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(chunk as Buffer));
        response.on("end", () => {
          const status = response.statusCode ?? 0;
          if (status < 200 || status >= 300) {
            reject(new Error(`VRR ${url.pathname} ${status}`));
            return;
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
          } catch (error) {
            reject(error);
          }
        });
      },
    );
    request.on("timeout", () => {
      request.destroy(new Error(`VRR timeout ${url.pathname}`));
    });
    request.on("error", reject);
  });
}

export function efaClock(when: Date, timeZone: string): { itdDate: string; itdTime: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(when);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  const hour = value("hour") === "24" ? "00" : value("hour");
  return {
    itdDate: `${value("year")}${value("month")}${value("day")}`,
    itdTime: `${hour}${value("minute")}`,
  };
}
