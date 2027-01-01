# Home Dashboard

Dashboard táctil para el marco digital BIGASUO / Frameo de 10,1" (1280×800). El marco solo habla con el backend. El backend se sirve desde la Raspberry Pi `h25`.

El transporte consulta el VRR. La tira G.63A de Inicio y las temperaturas de Casa salen de Home Assistant si `HA_URL` y `HA_TOKEN` están definidos; si no, usan mock. El clima sale de OpenWeatherMap si `OWM_API_KEY` está definida; si no, usa mock. La agenda sale de Google Calendar si existe el fichero de la cuenta de servicio y `calendars.agenda` está definido; si no, usa mock. Las fotos salen del álbum publicado en `data/photos/google-album`; si esa carpeta no tiene fotos servibles, usan mock. Spotify sale de la Web API cuando hay `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET` y se ha hecho el login OAuth desde el panel; si no, usa mock. La lista de la compra sale de Home Assistant si `HA_URL` y `HA_TOKEN` están definidos; si no, usa mock. Las cuentas atrás siguen en mock (`MOCK_DATA=true`). Las tareas viven en SQLite.

## Arranque local

```bash
pnpm install
pnpm dev
```

- Marco simulado: http://127.0.0.1:5173
- API: http://127.0.0.1:8787
- Tareas desde el móvil: http://127.0.0.1:5173/m/todos

## Comprobar

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Raspberry Pi

En `h25` el puerto **8787** lo usa el frontend de Zigbee2MQTT. El compose publica el dashboard en **8797** del host. Detalle en [docs/raspberry.md](docs/raspberry.md).

```bash
git fetch origin cursor/transit-wehrhahn-presets-69e0
git checkout cursor/transit-wehrhahn-presets-69e0
docker compose up -d --build
```

El marco, en modo kiosko, abre `http://<ip-de-la-pi>:8797`.

## Documentación

- [Pantalla del marco](docs/pantalla.md): vistas, home y skins.
- [Raspberry Pi](docs/raspberry.md): despliegue, puertos y volúmenes.
- [Arquitectura](docs/architecture.md): contratos, API y flujo de datos.
- [Integraciones](docs/integraciones.md): qué es mock, qué es real y el siguiente paso con Home Assistant y Alexa.
