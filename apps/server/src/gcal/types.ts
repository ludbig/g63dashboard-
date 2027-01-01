// Tipos mínimos de la Calendar API v3 (solo lo que consume el mapper).
export interface GcalEventTime {
  dateTime?: string;
  date?: string;
  timeZone?: string;
}

export interface GcalEventItem {
  id: string;
  status: string;
  summary?: string;
  start: GcalEventTime;
  end: GcalEventTime;
}

export interface GcalEventsResponse {
  items?: GcalEventItem[];
}
