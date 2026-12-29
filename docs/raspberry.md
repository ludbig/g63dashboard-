# Raspberry Pi

El dashboard está pensado para correr en `h25` y que el marco abra la UI en la LAN.

## Puerto

En `h25`, **8787** es el frontend de Zigbee2MQTT. El compose ya publica el dashboard así:

```yaml
ports:
  - "8797:8787"
```

El proceso dentro del contenedor sigue en 8787. Hermes WebUI usa 8790. Comprueba antes de levantar:

```bash
ss -ltnp | grep -E '8787|8797'
```

El marco abre `http://<ip-de-la-pi>:8797`.

## Despliegue

El trabajo actual está en la rama `cursor/transit-wehrhahn-presets-69e0`, no en `main`.

```bash
git clone https://github.com/ludbig/g63dashboard-.git
cd g63dashboard-
git checkout cursor/transit-wehrhahn-presets-69e0
docker compose up -d --build
```

Si el repo ya está clonado:

```bash
git fetch origin cursor/transit-wehrhahn-presets-69e0
git checkout cursor/transit-wehrhahn-presets-69e0
git pull origin cursor/transit-wehrhahn-presets-69e0
docker compose up -d --build
```

Comprobar:

```bash
curl -s http://127.0.0.1:8797/api/health
```

Tiene que responder `{"ok":true,"mock":true}` mientras `MOCK_DATA=true`.

## Volúmenes

| Host | Contenedor | Uso |
|---|---|---|
| `./data/photos` | `/app/data/photos` | Fotos, solo lectura. El álbum publicado vive en `google-album/`. Si no hay fotos servibles, la UI usa el mock. |
| `./data/db` | `/app/data` | SQLite de tareas, presets y skin. |
| `./secrets/gcal-sa.json` | `/app/secrets/gcal-sa.json` | Cuenta de servicio de Google Calendar, solo lectura. El fichero tiene que existir antes de `docker compose up`. |

`config.json` va dentro de la imagen (`CONFIG_PATH=/app/config.json`). Un cambio de ciudades, parada o entidades de Home Assistant pide reconstruir la imagen, o montar el fichero.

## Variables

El compose actual fija `MOCK_DATA=true`. Arrancar con `MOCK_DATA=false` detiene el servidor.

`HA_URL`, `HA_TOKEN`, `OWM_API_KEY`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` y `SPOTIFY_REDIRECT_URI` se leen del `.env` junto al compose y entran al contenedor. Sin las dos de Home Assistant, la tira G.63A, las temperaturas y la lista de la compra quedan en mock. Sin `OWM_API_KEY`, el clima queda en mock. Sin cliente y secreto de Spotify, o sin el login OAuth, Spotify queda en mock. `HA_URL` tiene que ser alcanzable desde el contenedor: la URL local de HA en el puerto 8484, no `ha.ludbig.com`. El token, la clave y el secreto de Spotify no se commitean.

El compose monta `./secrets/gcal-sa.json` y define `GOOGLE_SA_FILE=/app/secrets/gcal-sa.json`. Sin ese fichero, la agenda queda en mock. El JSON no entra en git ni en la imagen.

El enlace del álbum va en `secrets/gphotos-album.url` y no se imprime ni se commitea. La sincronización:

```bash
python3 scripts/gphotos_sync.py
```

Publica en `data/photos/google-album/` un render de 1600 px. El backend solo lee esa carpeta. Las fotos que ya están en disco no se vuelven a bajar.

## Qué ya es real

El transporte consulta el VRR. La tira G.63A y las temperaturas de Casa consultan Home Assistant cuando hay URL y token. Las salas configuradas se muestran siempre; sin lectura, un guion. El clima consulta OpenWeatherMap cuando hay `OWM_API_KEY`. La agenda consulta Google Calendar cuando está montada la cuenta de servicio. Si la petición a HA, a OpenWeatherMap o a Calendar falla, se conserva la última lectura. El HTML no se cachea; los assets con hash sí. Las fotos salen del álbum publicado cuando hay ficheros servibles. Spotify consulta y maneja la reproducción real cuando hay cliente, secreto y un login OAuth hecho (una sola vez, desde el navegador); sin ello, mock. La lista de la compra consulta Home Assistant cuando hay URL y token. Las cuentas atrás y los termostatos siguen en mock.
