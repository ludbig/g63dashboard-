export interface EfaStopEvent {
  departureTimePlanned?: string;
  departureTimeEstimated?: string;
  isCancelled?: boolean;
  hints?: { content?: string; type?: string }[];
  properties?: { EarlyTermination?: string };
  location?: {
    name?: string;
    disassembledName?: string;
    properties?: { platform?: string; platformName?: string };
  };
  transportation?: {
    number?: string;
    name?: string;
    destination?: { name?: string };
    origin?: { name?: string };
    product?: { name?: string; class?: number };
  };
}

export interface EfaPlace {
  name?: string;
  disassembledName?: string;
  departureTimePlanned?: string;
  departureTimeEstimated?: string;
  arrivalTimePlanned?: string;
  arrivalTimeEstimated?: string;
  parent?: EfaPlace;
  properties?: { platform?: string; platformName?: string; stopId?: string };
}

export interface EfaLeg {
  origin?: EfaPlace;
  destination?: EfaPlace;
  transportation?: {
    number?: string;
    name?: string;
    destination?: { name?: string };
    product?: { name?: string; class?: number };
  };
}

export interface EfaJourney {
  interchanges?: number;
  legs?: EfaLeg[];
}

export interface EfaLocation {
  id?: string;
  name?: string;
  disassembledName?: string;
  type?: string;
  properties?: { stopId?: string };
}

export function placeName(place: EfaPlace | undefined): string {
  const parent = place?.parent;
  return (
    parent?.disassembledName ||
    parent?.name ||
    place?.disassembledName ||
    place?.name ||
    ""
  ).replace(/^D-/, "");
}

export function isWalk(leg: EfaLeg): boolean {
  const product = leg.transportation?.product;
  return product?.class === 99 || product?.name === "footpath" || !leg.transportation?.number;
}
