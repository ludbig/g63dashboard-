# Integraciones

La UI ya tiene sitio para cada dato. Lo que falta es cambiar el origen, no redibujar la home.

## Estado

| Dato | Ahora | Destino |
|---|---|---|
| Transporte Wehrhahn | Real, VRR / EFA | Ya conectado |
| Tareas | SQLite local | Se queda local |
| Skin | SQLite local | Se queda local |
| Cuenta atrás | `config.json` | Se queda en config |
| Clima | OpenWeatherMap si hay `OWM_API_KEY`; si no, mock | Ya conectado |
| Temperaturas de Casa | Home Assistant si hay `HA_URL` y `HA_TOKEN`; si no, mock | Ya conectado por sensores |
| Tira G.63A de Inicio | El mismo canal `temperatures` | Ya conectado por sensores |
| Termostatos | Mock | Home Assistant, `climate.*` de `config.json` |
| Lista de la compra | Home Assistant si hay `HA_URL` y `HA_TOKEN`; si no, mock | Ya conectado |
| Agenda | Google Calendar si hay cuenta de servicio y `calendars.agenda`; si no, mock | Ya conectado |
| Cuentas atrás | Mock | Google Calendar, `calendars.countdowns` |
| Spotify | Spotify Web API real si hay `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET` **y** login OAuth hecho; si no, mock | Ya conectado (falta el login una vez) |
| Fotos | Álbum de Google Fotos si hay fotos servibles en `photosDir/google-album`; si no, SVG mock | Ya conectado |

## Home Assistant y Alexa

HA ya vive en `h25`. Las temperaturas de la vista Casa leen sensores reales:

- `sensor.echo_dot_living_h25_temperatura` → Living (sin humedad)
- `sensor.hab_principal_temperature` + `sensor.hab_principal_humidity`
- `sensor.hab_huespedes_temperature` + `sensor.hab_huespedes_humidity`

Están en `config.json` → `homeAssistant.temperatureSensors`. El refresco es `temperatureRefreshSeconds` (60).

La tira G.63A de Inicio usa el canal `temperatures`. Las salas configuradas se muestran siempre. Si falta la temperatura o la humedad, la celda muestra un guion.

La lista de la compra lee `homeAssistant.shoppingList` (`todo.apedroromo_gmail_com_lista_de_la_compra`). Los ítems no vienen en `/api/states`: el backend pide `todo.get_items` con pendientes y completados, y marca con `todo.update_item`. El refresco es `shoppingRefreshSeconds` (60). Si HA falla, se conserva la última lista. Sin URL y token, la lista queda en mock.

Siguen en mock los `climate.*`. Esos ids del mock hay que contrastarlos con HA antes de conectarlos.

```bash
HA_URL=
HA_TOKEN=
```

El compose pasa esas variables desde el `.env` del stack. `HA_URL` tiene que ser alcanzable desde el contenedor. La UI pública de HA es `ha.ludbig.com`; el backend usa la URL local, puerto 8484, no el hostname con Access.

El token es de larga duración, se queda en el entorno o en el almacén de secretos de la Pi, y no entra en git.

`GET /api/temperatures` y el snapshot publican el canal. Si la petición a HA falla, se conserva el último snapshot bueno. Si HA responde y una sala no tiene lectura, esa sala sigue visible con un guion. La lista de la compra se marca con `POST /api/shopping/:id/toggle`.

## Clima

Con `OWM_API_KEY`, el backend consulta OpenWeatherMap 2.5: tiempo actual de las cuatro ciudades y forecast de 3 horas solo para Düsseldorf. El forecast se agrupa en 12 horas y hasta 7 días. El refresco es `weatherRefreshSeconds` (600).

```bash
OWM_API_KEY=
```

El compose pasa la clave desde el `.env` del stack (secreto **`open-weather-map-api`** en Infisical). No entra en git. Nota: `data/3.0/onecall` NO funciona con esta clave (401, requiere plan aparte). Sin la clave, el clima queda en mock. Si OpenWeatherMap cae, se conserva el último snapshot bueno. Hasta la primera lectura, el panel de Düsseldorf muestra un guion.

`GET /api/weather` y el snapshot publican el canal.

## Agenda

Con el JSON de la cuenta de servicio y `calendars.agenda`, el backend pide a Calendar API los eventos confirmados desde una hora antes hasta 14 días. El refresco es `calendarRefreshSeconds` (900). Un evento sin título se muestra como `(sin título)`. Los cancelados no salen.

El compose monta `./secrets/gcal-sa.json` en `/app/secrets/gcal-sa.json` (secreto **`google-service-account-raspberry`** en Infisical) y define `GOOGLE_SA_FILE`. El JSON no entra en git ni en la imagen. Sin el fichero, la agenda queda en mock. Si Calendar falla, se conserva el último snapshot bueno. Hasta la primera lectura, la agenda queda vacía.

Las cuentas atrás siguen en mock. `calendars.countdowns` está vacío.

`GET /api/calendar` y el snapshot publican el canal.

## Fotos

`scripts/gphotos_sync.py` reconcilia un álbum compartido con `data/photos/google-album/`. El enlace vive en `secrets/gphotos-album.url` y no se imprime. Si el inventario remoto falla o llega vacío, no borra las fotos locales. Cada alta descarga un render de 1600 px, no el original. Una foto que ya está en disco no se vuelve a bajar.

El backend lee `manifest.json` y sirve JPEG, PNG y WebP. Un HEIC se descarga y no se muestra. Sin fotos servibles, la UI usa el mock. Inicio y la vista Fotos rotan al azar cada 8 segundos. La imagen visible no cambia hasta que la siguiente está cargada.

`GET /api/photos` y `GET /api/photos/:id` publican el canal.

## Spotify

Authorization code + PKCE en el backend (`apps/server/src/spotify/`). El cliente y el secreto salen del `.env` del stack (`SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`; secretos **`Spotify-App-client-id`** y **`Spotify-App-client-secret`** en Infisical) y `SPOTIFY_REDIRECT_URI` fija la URI de retorno (por defecto `https://dash.ludbig.com/api/spotify/auth/callback`). **Esa URI debe estar dada de alta en el dashboard de desarrollador de Spotify**, o el authorize la rechaza.

El flujo:

1. `GET /api/spotify/auth/start` guarda el PKCE pendiente (state + verifier) en SQLite y devuelve 302 a `accounts.spotify.com`. El acceso lo hace **una sola vez** Pedro desde un navegador con sesión de Spotify; el marco de cocina no se toca.
2. `GET /api/spotify/auth/callback` valida el state, cambia el code por el grant de larga duración y lo guarda en la tabla `settings` (clave `spotify_playback_grant`). Desde ahí el backend renueva el access token en memoria y no se vuelve a loguear salvo revocación.
3. El `SpotifyService` sondea `/me/player` y `/me/player/devices` cada 5 s y publica el `SpotifySnapshot` de siempre por snapshot/`/api/stream`. `control` y `transfer` llaman a la API real; un error (p. ej. 404 sin dispositivo activo) no rompe: se refleja refrescando el snapshot.

Los nombres de dispositivo se acortan en el marco: un Echo Dot queda con el nombre de la sala y el alias «Pixel de Pedro» se muestra como Pixel. La carátula sale de la primera imagen del álbum; sin URL, la tarjeta deja el degradado.

Comportamiento: sin client/secreto o sin login, el store mantiene el **mock** de siempre y el menú del altavoz muestra «Conectar Spotify» (`SpotifySnapshot.authorized=false`). Con login pero sin música sonando, sale el vacío real («Nada sonando», dispositivos incluidos), no el mock. Si Spotify revoca el grant, se borra y se vuelve al mock hasta repetir el paso 1. Alcances pedidos: `user-read-private user-read-playback-state user-modify-playback-state` (leer tema/dispositivos/volumen y manejarlos; no se pueden iniciar playlists desde cero con estos scopes — se reproduce lo que el usuario ya tiene montado).

## Cómo conectar una fuente

1. Dejar la UI como está.
2. Sustituir la lectura mock por el proveedor real, con el mismo tipo de `packages/shared`.
3. Seguir publicando el snapshot por `/api/stream`.
4. Si la fuente cae, conservar el último snapshot y no vaciar la pantalla.
5. `MOCK_DATA=false` solo cuando el arranque ya no dependa del mock para el resto de fuentes, o cuando el flag pase a ser por proveedor.

## Transporte

Ya es real. Parada `20018019`. El preset `trabajo` se muestra como WPP y pide combinaciones hasta Völklinger Straße. El tablero pide hasta 10 servicios. Refresco cada 30 segundos. De cada salida se guardan el origen, los avisos del VRR y, si viene, la parada donde el servicio termina antes. El marco traduce los avisos frecuentes al español.

> **Ojo con el modo de compartir:** si el calendario está solo "público en la web", la API devuelve
> huecos *free/busy* **sin títulos** (aparecen como "(sin título)"). Hay que compartirlo como persona
> con `raspberry@h25rpi.iam.gserviceaccount.com` (ojo: `h25rpi`, no `h25pi`) con rol de lectura.
