import { describe, expect, it } from "vitest";
import { mergeJourneys, parseDepartures, parseJourneys } from "./parse.js";

const now = new Date("2026-12-29T07:50:00Z");

describe("parseDepartures", () => {
  it("usa la hora real y el retraso", () => {
    const [departure] = parseDepartures(
      [
        {
          departureTimePlanned: "2026-12-29T07:54:00Z",
          departureTimeEstimated: "2026-12-29T07:57:00Z",
          location: { properties: { platform: "1" } },
          transportation: {
            number: "S 11",
            destination: { name: "Bergisch Gladbach (S)" },
            product: { name: "S-Bahn" },
          },
        },
      ],
      now,
    );
    expect(departure?.line).toBe("S11");
    expect(departure?.destination).toBe("Bergisch Gladbach");
    expect(departure?.minutes).toBe(7);
    expect(departure?.delayMinutes).toBe(3);
    expect(departure?.platform).toBe("1");
  });

  it("extrae motivo, origen y terminación anticipada", () => {
    const [departure] = parseDepartures(
      [
        {
          departureTimePlanned: "2026-12-29T07:45:00Z",
          isCancelled: true,
          hints: [{ content: "Verspätung eines vorausfahrenden Zuges", type: "RTIncidentCall" }],
          properties: { EarlyTermination: "D-Wehrhahn S" },
          location: { properties: { platformName: "2" } },
          transportation: {
            number: "S 11",
            destination: { name: "D-Flughafen Terminal S U" },
            origin: { name: "Bergisch Gladbach (S)" },
            product: { name: "S-Bahn" },
          },
        },
      ],
      now,
    );
    expect(departure?.cancelled).toBe(true);
    expect(departure?.reasons).toEqual(["Verspätung eines vorausfahrenden Zuges"]);
    expect(departure?.terminatesAt).toBe("Wehrhahn");
    expect(departure?.origin).toBe("Bergisch Gladbach");
    expect(departure?.destination).toBe("Flughafen Terminal S U");
  });
});

describe("parseJourneys", () => {
  it("marca como directo el viaje de un solo tren y deja las combinaciones con transbordo", () => {
    const journeys = parseJourneys(
      [
        {
          interchanges: 0,
          legs: [
            {
              origin: {
                disassembledName: "Wehrhahn",
                departureTimePlanned: "2026-12-29T07:54:00Z",
                departureTimeEstimated: "2026-12-29T07:54:00Z",
              },
              destination: {
                disassembledName: "2",
                arrivalTimePlanned: "2026-12-29T08:03:00Z",
                arrivalTimeEstimated: "2026-12-29T08:03:00Z",
                parent: { disassembledName: "Völklinger Straße S" },
              },
              transportation: {
                number: "S 11",
                destination: { name: "Bergisch Gladbach (S)" },
                product: { name: "S-Bahn", class: 5 },
              },
            },
          ],
        },
        {
          interchanges: 1,
          legs: [
            {
              origin: {
                departureTimePlanned: "2026-12-29T08:01:00Z",
                departureTimeEstimated: "2026-12-29T08:01:00Z",
              },
              destination: {
                arrivalTimePlanned: "2026-12-29T08:03:00Z",
                arrivalTimeEstimated: "2026-12-29T08:03:00Z",
                parent: { disassembledName: "Düsseldorf Hbf" },
              },
              transportation: {
                number: "S 1",
                destination: { name: "Solingen Hauptbahnhof" },
                product: { name: "S-Bahn", class: 5 },
              },
            },
            {
              origin: {
                departureTimePlanned: "2026-12-29T08:05:00Z",
                departureTimeEstimated: "2026-12-29T08:06:00Z",
              },
              destination: {
                arrivalTimePlanned: "2026-12-29T08:10:00Z",
                arrivalTimeEstimated: "2026-12-29T08:11:00Z",
                parent: { disassembledName: "Völklinger Straße S" },
              },
              transportation: {
                number: "S28",
                destination: { name: "Kaarster See" },
                product: { name: "S-Bahn", class: 5 },
              },
            },
          ],
        },
      ],
      now,
    );

    expect(journeys[0]?.direct).toBe(true);
    expect(journeys[0]?.legs[0]?.destination).toBe("Bergisch Gladbach");
    expect(journeys[1]?.direct).toBe(false);
    expect(journeys[1]?.transfers).toBe(1);
    expect(journeys[1]?.legs.map((leg) => leg.line)).toEqual(["S1", "S28"]);
    expect(journeys[1]?.delayMinutes).toBe(0);
  });

  it("junta páginas sin repetir el mismo viaje", () => {
    const [journey] = parseJourneys(
      [
        {
          interchanges: 0,
          legs: [
            {
              origin: {
                departureTimePlanned: "2026-12-29T07:54:00Z",
                departureTimeEstimated: "2026-12-29T07:54:00Z",
              },
              destination: {
                arrivalTimePlanned: "2026-12-29T08:03:00Z",
                arrivalTimeEstimated: "2026-12-29T08:03:00Z",
                parent: { disassembledName: "Völklinger Straße" },
              },
              transportation: { number: "S 11", destination: { name: "Bergisch Gladbach" }, product: { class: 5 } },
            },
          ],
        },
      ],
      now,
    );
    expect(journey).toBeDefined();
    expect(mergeJourneys([journey!, journey!], 10)).toHaveLength(1);
  });
});
