# Raspberry Pi

El dashboard está pensado para correr en `h25` y que el marco abra la UI en la LAN.

## Puerto

En `h25`, **8787** es el frontend de Zigbee2MQTT. No publiques el dashboard en ese puerto del host.

El proceso dentro del contenedor sigue en 8787. Cambia solo el lado izquierdo del mapeo, por ejemplo:

```yaml
ports:
  - "8797:8787"
```

`8797` queda libre si Hermes WebUI usa 8790. Comprueba antes:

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
| `./data/photos` | `/data/photos` | Fotos. Hoy la UI sigue mostrando fotos mock. |
| `./data/db` | `/app/data` | SQLite de tareas, presets y skin. |

`config.json` va dentro de la imagen (`CONFIG_PATH=/app/config.json`). Un cambio de ciudades, parada o entidades de Home Assistant pide reconstruir la imagen, o montar el fichero.

## Variables

El compose actual fija `MOCK_DATA=true`. Arrancar con `MOCK_DATA=false` detiene el servidor: las integraciones reales, salvo el transporte, todavía no están conectadas.

`HA_URL` y `HA_TOKEN` están en `.env.example` y vacíos. No hace falta rellenarlos hasta conectar Home Assistant. El token no se commitea.

## Qué ya es real

El transporte consulta el VRR aunque el resto esté en mock. Hace falta salida a internet desde la Pi. Si el VRR no responde, el tablero de Wehrhahn queda vacío o con el último dato; el resto de la home sigue en mock.
