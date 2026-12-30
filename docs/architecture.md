# Arquitectura

El marco solo habla con el backend de la Raspberry Pi. El frontend no llama APIs externas ni guarda tokens.

## Principios

- Cada fuente es un proveedor con snapshot y, si aplica, acciones.
- El backend cachea el estado y lo empuja por SSE en `/api/stream`. El respaldo es `GET /api/snapshot`.
- Las acciones táctiles van por `POST` al backend.
- Los tipos viven en `packages/shared`.
- Los skins viven en `packages/skins`. El transporte VRR vive en `packages/transit`.

`MOCK_DATA=true` es obligatorio. Con `MOCK_DATA=false` el servidor se detiene. Aunque el flag esté en mock, el transporte consulta el VRR. Con `HA_URL` y `HA_TOKEN`, las temperaturas y la lista de la compra salen de Home Assistant. Con `OWM_API_KEY`, el clima sale de OpenWeatherMap. Con el fichero de la cuenta de servicio y `calendars.agenda`, la agenda sale de Google Calendar. Si `photosDir/google-album` tiene fotos servibles, esas fotos sustituyen al mock. Con `SPOTIFY_CLIENT_ID` y `SPOTIFY_CLIENT_SECRET`, y después del login OAuth, Spotify lee y maneja la reproducción real.

## Flujo

```mermaid
flowchart LR
  Marco["Marco 10,1 (WebView kiosko)"] <-->|"HTTP + SSE"| Server["Backend en la Raspberry Pi"]
  Server --> VRR["VRR / EFA"]
  Server --> DB[("SQLite")]
  Server -.-> HA["Home Assistant"]
  Server -.-> OWM["OpenWeatherMap"]
  Server -.-> GC["Google Calendar"]
  Server -.-> SP["Spotify Web API"]
  Server -.-> FS["Carpeta de fotos"]
  HA -.-> Alexa["todo lista de la compra"]
```

El transporte ya consulta el VRR. La tira G.63A y la lista de la compra consultan Home Assistant cuando hay URL y token. El clima consulta OpenWeatherMap cuando hay `OWM_API_KEY`. La agenda consulta Google Calendar cuando hay cuenta de servicio y `calendars.agenda`. Las fotos salen del álbum publicado en `photosDir/google-album` cuando hay ficheros servibles. Spotify consulta la Web API cuando hay cliente, secreto y login OAuth. Las flechas discontinuas que quedan son el destino previsto; esas fuentes salen de `apps/server/src/mock.ts`.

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
| `GET` | `/api/weather` | OpenWeatherMap si hay `OWM_API_KEY`; si no, mock. Düsseldorf extendido; el resto, solo actual |
| `GET` | `/api/wedding` | Desde `config.json` |
| `GET` | `/api/calendar` | Google Calendar si hay cuenta de servicio y `calendars.agenda`; si no, mock |
| `GET` | `/api/countdowns` | Mock |
| `GET` | `/api/shopping` | Home Assistant si hay `HA_URL` y `HA_TOKEN`; si no, mock |
| `POST` | `/api/shopping/:id/toggle` | Home Assistant (`todo.update_item`) si hay URL y token; si no, mock |
| `GET` | `/api/climate` | Mock de las 5 entidades de `config.json` |
| `POST` | `/api/climate/:entity/target` | Mock |
| `GET` | `/api/temperatures` | Home Assistant si hay `HA_URL` y `HA_TOKEN`; si no, mock |
| `GET` | `/api/todos` | SQLite |
| `POST` | `/api/todos` | SQLite. Acepta `title` y `dueAt` opcional |
| `POST` | `/api/todos/:id/toggle` | SQLite |
| `PATCH` | `/api/todos/:id` | SQLite. Cambia `title` o `dueAt` |
| `DELETE` | `/api/todos/:id` | SQLite |
| `GET` | `/api/spotify/now-playing` | Spotify API (OAuth) o mock |
| `GET` | `/api/spotify/devices` | Spotify API (OAuth) o mock |
| `POST` | `/api/spotify/transfer` | Spotify API (OAuth) o mock |
| `POST` | `/api/spotify/control` | Spotify API (OAuth) o mock |
| `GET` | `/api/spotify/auth/start` | OAuth: 302 a Spotify con PKCE |
| `GET` | `/api/spotify/auth/callback` | OAuth: guarda el grant en SQLite |
| `GET` | `/api/departures` | VRR |
| `GET` | `/api/transit/stops?q=` | VRR |
| `POST` | `/api/transit/presets/:id/activate` | VRR |
| `POST` | `/api/transit/presets` | SQLite + VRR |
| `DELETE` | `/api/transit/presets/:id` | SQLite |
| `GET` | `/api/photos` | Álbum publicado si hay fotos servibles; si no, mock |
| `GET` | `/api/photos/:id` | JPEG, PNG o WebP del álbum; si no, SVG mock |
| `GET` | `/api/settings` | SQLite |
| `POST` | `/api/settings` | SQLite |

## Configuración

`config.json`:

- Zona `Europe/Berlin`, locale `es-ES`.
- Boda: Amore & Quilombo, `2027-06-25`.
- Ciudades: Düsseldorf (principal, detalle extendido), Chascomús, Barcelona, Miggiano (solo actual).
- Parada: Düsseldorf Wehrhahn, `20018019`.
- Presets: `todas` y `trabajo`, este último con el nombre WPP (destino Völklinger Straße, `20018115`).
- Home Assistant: `todo.apedroromo_gmail_com_lista_de_la_compra`, cinco `climate.*` de mock, y `temperatureSensors` reales (Living, Habitación principal, Habitación huéspedes). `mobileUiUrl` apunta a `/m/todos` en la Pi.
- Calendario: `calendars.agenda` es el id de la agenda real. `calendars.countdowns` sigue vacío.
- Refresco de transporte: 30 s. Refresco de temperaturas: 60 s. Refresco de clima: 600 s. Refresco de agenda: 900 s.

## Siguiente fase

Las temperaturas y la lista de la compra ya pueden leer HA. El clima ya puede leer OpenWeatherMap. La agenda ya puede leer Google Calendar. Las fotos ya pueden salir del álbum publicado. Spotify ya puede leer y manejar la reproducción tras un único login OAuth (ver [integraciones.md](integraciones.md) § Spotify). Sigue pendiente: termostatos reales y cuentas atrás. El detalle está en [integraciones.md](integraciones.md).
