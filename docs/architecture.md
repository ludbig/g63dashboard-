# Arquitectura

El marco solo habla con el backend de la Raspberry Pi. El frontend no llama APIs externas ni guarda tokens.

## Principios

- Cada fuente es un proveedor con snapshot y, si aplica, acciones.
- El backend cachea el estado y lo empuja por SSE en `/api/stream`. El respaldo es `GET /api/snapshot`.
- Las acciones táctiles van por `POST` al backend.
- Los tipos viven en `packages/shared`.
- Los skins viven en `packages/skins`. El transporte VRR vive en `packages/transit`.

`MOCK_DATA=true` es obligatorio. Con `MOCK_DATA=false` el servidor se detiene. El transporte es la excepción: aunque el flag esté en mock, `TransitService` consulta el VRR.

## Flujo

```mermaid
flowchart LR
  Marco["Marco 10,1 (WebView kiosko)"] <-->|"HTTP + SSE"| Server["Backend en la Raspberry Pi"]
  Server --> VRR["VRR / EFA"]
  Server --> DB[("SQLite")]
  Server -.-> HA["Home Assistant"]
  Server -.-> OM["Open-Meteo"]
  Server -.-> GC["Google Calendar"]
  Server -.-> SP["Spotify Web API"]
  Server -.-> FS["Carpeta de fotos"]
  HA -.-> Alexa["todo.alexa_shopping_list"]
```

Las flechas discontinuas son el destino previsto. El transporte ya consulta el VRR. La tira G.63A y las temperaturas de Casa consultan Home Assistant cuando hay URL y token. El resto de esas fuentes sale de `apps/server/src/mock.ts`.

## Paquetes

| Paquete | Rol |
|---|---|
| `apps/web` | React + Vite. Build legacy para el WebView del marco (Chrome ≥ 106). |
| `apps/server` | Hono. Sirve `apps/web/dist` y la API en el puerto `PORT` (8787 dentro del contenedor). En `h25` el compose lo publica en 8797 del host. |
| `packages/shared` | Tipos y cuenta atrás. |
| `packages/skins` | Nothing OS y Papel. |
| `packages/transit` | Cliente VRR / EFA. |

## API

| Método | Ruta | Estado actual |
|---|---|---|
| `GET` | `/api/health` | Siempre `{ ok: true, mock: true }` |
| `GET` | `/api/config` | Locale, zona, noche, boda, ciudades |
| `GET` | `/api/snapshot` | Estado completo |
| `GET` | `/api/stream` | SSE del snapshot |
| `GET` | `/api/weather` | Mock. Düsseldorf extendido; el resto, solo actual |
| `GET` | `/api/wedding` | Desde `config.json` |
| `GET` | `/api/calendar` | Mock |
| `GET` | `/api/countdowns` | Mock |
| `GET` | `/api/shopping` | Mock |
| `POST` | `/api/shopping/:id/toggle` | Mock |
| `GET` | `/api/climate` | Mock de las 5 entidades de `config.json` |
| `POST` | `/api/climate/:entity/target` | Mock |
| `GET` | `/api/temperatures` | Home Assistant si hay `HA_URL` y `HA_TOKEN`; si no, mock |
| `GET` | `/api/todos` | SQLite |
| `POST` | `/api/todos` | SQLite |
| `POST` | `/api/todos/:id/toggle` | SQLite |
| `GET` | `/api/spotify/now-playing` | Mock |
| `GET` | `/api/spotify/devices` | Mock |
| `POST` | `/api/spotify/transfer` | Mock |
| `POST` | `/api/spotify/control` | Mock |
| `GET` | `/api/departures` | VRR |
| `GET` | `/api/transit/stops?q=` | VRR |
| `POST` | `/api/transit/presets/:id/activate` | VRR |
| `POST` | `/api/transit/presets` | SQLite + VRR |
| `DELETE` | `/api/transit/presets/:id` | SQLite |
| `GET` | `/api/photos` | Mock |
| `GET` | `/api/photos/:id` | SVG mock |
| `GET` | `/api/settings` | SQLite |
| `POST` | `/api/settings` | SQLite |

## Configuración

`config.json`:

- Zona `Europe/Berlin`, locale `es-ES`.
- Boda: Amore & Quilombo, `2027-06-25`.
- Ciudades: Düsseldorf (principal, detalle extendido), Chascomús, Barcelona, Miggiano (solo actual).
- Parada: Düsseldorf Wehrhahn, `20018019`.
- Presets: `todas` y `trabajo` (destino Völklinger Straße, `20018115`).
- Home Assistant: `todo.alexa_shopping_list`, cinco `climate.*` de mock, y `temperatureSensors` reales (Living, Habitación principal, Habitación huéspedes).
- Refresco de transporte: 30 s. Refresco de temperaturas: 60 s.

## Siguiente fase

Las temperaturas de Casa ya pueden leer HA. Sigue pendiente: termostatos reales, lista de Alexa, Open-Meteo, fotos, Google Calendar y Spotify. El detalle está en [integraciones.md](integraciones.md).
