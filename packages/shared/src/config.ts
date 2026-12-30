import { z } from "zod";

export const citySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  lat: z.number(),
  lon: z.number(),
  primary: z.boolean(),
  detail: z.enum(["current", "extended"]),
});

export const configSchema = z
  .object({
    skin: z.string().min(1),
    locale: z.string().min(1),
    timezone: z.string().min(1),
    wedding: z.object({
      title: z.string().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    night: z.object({
      start: z.string().regex(/^\d{2}:\d{2}$/),
      end: z.string().regex(/^\d{2}:\d{2}$/),
      dim: z.number().min(0).max(1),
    }),
    idleReturnSeconds: z.number().int().positive(),
    mobileUiUrl: z.string().default("http://192.168.0.179:8797/m/todos"),
    weatherRefreshSeconds: z.number().int().min(60).max(3600).default(600),
    calendarRefreshSeconds: z.number().int().min(60).max(3600).default(900),
    cities: z.array(citySchema).min(1),
    stops: z.array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        stationId: z.string(),
      }),
    ),
    transit: z.object({
      refreshSeconds: z.number().int().min(15).max(120),
      presets: z
        .array(
          z.object({
            id: z.string().min(1),
            name: z.string().min(1),
            originStopId: z.string().min(1),
            originName: z.string().min(1),
            destinationStopId: z.string().min(1).optional(),
            destinationName: z.string().min(1).optional(),
          }),
        )
        .min(1),
    }),
    homeAssistant: z.object({
      shoppingList: z.string().min(1),
      climates: z.array(z.string().min(1)).length(5),
      temperatureRefreshSeconds: z.number().int().min(15).max(3600).default(60),
      shoppingRefreshSeconds: z.number().int().min(15).max(3600).default(60),
      temperatureSensors: z
        .array(
          z.object({
            entityId: z.string().min(1),
            label: z.string().min(1),
            humidityEntity: z.string().min(1).optional(),
          }),
        )
        .default([]),
    }),
    calendars: z.object({
      agenda: z.string(),
      countdowns: z.string(),
    }),
    photosDir: z.string().min(1),
  })
  .superRefine((config, ctx) => {
    const primary = config.cities.filter((city) => city.primary);
    if (primary.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Debe haber exactamente una ciudad principal",
        path: ["cities"],
      });
    }
    for (const city of config.cities) {
      if (city.detail === "extended" && !city.primary) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Solo la ciudad principal lleva previsión extendida",
          path: ["cities"],
        });
      }
    }
  });

export const envSchema = z.object({
  MOCK_DATA: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  PORT: z.coerce.number().int().positive().default(8787),
  HOST: z.string().default("0.0.0.0"),
  HA_URL: z.string().optional().default(""),
  HA_TOKEN: z.string().optional().default(""),
  OWM_API_KEY: z.string().optional().default(""),
  GOOGLE_SA_FILE: z.string().optional().default(""),
  GOOGLE_CALENDAR_ICAL_URL: z.string().optional().default(""),
  GOOGLE_COUNTDOWNS_ICAL_URL: z.string().optional().default(""),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  GOOGLE_REFRESH_TOKEN: z.string().optional().default(""),
  SPOTIFY_CLIENT_ID: z.string().optional().default(""),
  SPOTIFY_CLIENT_SECRET: z.string().optional().default(""),
  SPOTIFY_REDIRECT_URI: z.string().optional().default(""),
  LOCALIZADOR_URL: z.string().optional().default(""),
  LOCALIZADOR_TOKEN: z.string().optional().default(""),
});

export type DashboardConfig = z.infer<typeof configSchema>;
export type DashboardEnv = z.infer<typeof envSchema>;
export type CityConfig = z.infer<typeof citySchema>;
