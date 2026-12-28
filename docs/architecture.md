# Arquitectura

El marco solo habla con el backend de la Raspberry Pi. El frontend no llama APIs externas ni guarda tokens.

## Principios

- Cada fuente es un proveedor con `getSnapshot()`, `subscribe()` y, si aplica, acciones.
- Hay implementación `mock` y, en la Fase 2, `real`, intercambiables por config.
- El backend cachea cada fuente y empuja cambios por SSE en `/api/stream`, con polling de respaldo vía `/api/snapshot`.
- Las acciones táctiles van por `POST` al backend.
- Los tipos viven en `packages/shared`.

Ahora `MOCK_DATA=true`. Si se arranca con `MOCK_DATA=false`, el servidor se detiene: las integraciones reales aún no están conectadas.

## Flujo

```mermaid
flowchart LR
  Marco["Marco 10,1 (WebView kiosko)"] <-->|"HTTP + SSE"| Server["Backend en la Raspberry Pi"]
  Server --> HA["Home Assistant"]
  Server --> OM["Open-Meteo"]
  Server --> GC["Google Calendar"]
  Server --> SP["Spotify Web API"]
  Server --> TR["VRR / EFA transporte"]
  Server --> FS["Carpeta de fotos local"]
  Server --> DB[("SQLite")]
  HA --> Alexa["Lista de la compra de Alexa"]
  HA --> Termos["3 termostatos"]
```

## Qué se conecta con qué

| Dato | Origen previsto | Endpoint | Notas |
|---|---|---|---|
| Hora y fecha | Reloj del marco | — | Sin backend |
| Cuenta atrás Amore & Quilombo | `config.json` (`2027-06-25`) | `GET /api/wedding` | Sin integración externa |
| Clima | Open-Meteo, sin API key | `GET /api/weather` | Düsseldorf: actual extendido, 12 h y 7 días. Chascomús, Barcelona y Miggiano: solo actual. Refresco 15 min |
| Fotos | Carpeta local | `GET /api/photos`, `GET /api/photos/:id` | Fase 2: escaneo recursivo y `sharp` a 1280×800 |
| Calendario | Google Calendar | `GET /api/calendar` | Refresco 10 min |
| Eventos importantes | Un calendario de Google | `GET /api/countdowns` | |
| Lista de la compra | HA `todo.alexa_shopping_list` | `GET /api/shopping`, `POST /api/shopping/:id/toggle` | WebSocket + token de larga duración |
| Termostatos | HA `climate.*` | `GET /api/climate`, `POST /api/climate/:entity/target` | |
| To-dos | SQLite | `GET /api/todos`, `POST /api/todos`, `POST /api/todos/:id/toggle` | Página móvil `/m/todos` |
| Spotify | Spotify Web API | `GET /api/spotify/now-playing`, `GET /api/spotify/devices`, `POST /api/spotify/transfer`, `POST /api/spotify/control` | OAuth en el backend |
| Transporte | VRR / EFA | `GET /api/departures` | Refresco 30–60 s |
| Skin y preferencias | SQLite | `GET /api/settings`, `POST /api/settings` | |

## Fase 2

Orden previsto, sin tocar la UI: Open-Meteo, fotos, Home Assistant, Google Calendar, transporte, Spotify.
