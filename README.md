# Home Dashboard

Dashboard táctil para un marco digital Android de 10,1" (1280×800). Se sirve desde la Raspberry Pi. Ahora mismo todo corre con datos mock (`MOCK_DATA=true`).

## Arranque local

```bash
pnpm install
pnpm dev
```

- Marco simulado: http://127.0.0.1:5173
- API: http://127.0.0.1:8787
- Tareas desde el móvil: http://127.0.0.1:5173/m/todos

En la red local, abre `http://<ip-de-la-pi>:5173` o, en producción, el puerto del compose.

## Comprobar

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Raspberry Pi

```bash
docker compose up -d --build
```

El marco, en modo kiosko, abre `http://<ip-de-la-pi>:8787`.

Volúmenes:

- `./data/photos` carpeta de fotos (Fase 2)
- `./data/db` SQLite de preferencias y tareas

## Configuración

- `config.json`: ciudades, parada, boda, noche, skin.
- Düsseldorf es la ciudad principal y la única con sensación térmica, viento, 12 horas y 7 días.
- Chascomús, Barcelona y Miggiano muestran solo el tiempo actual.
- `.env.example`: credenciales futuras, vacías.

El transporte usa datos reales del VRR. La parada es Düsseldorf Wehrhahn. El preset `trabajo` pide las próximas combinaciones hasta Völklinger Straße; el directo es el tren cuyo destino es Bergisch Gladbach. El tablero muestra 10 servicios: 5 a la vista y 5 con scroll. Se refresca cada 30 segundos. El resto del dashboard sigue en mock.

## Skins

`packages/skins/nothing-os` y `packages/skins/paper`. Un skin nuevo es otra carpeta exportada desde `packages/skins/src/index.ts`.

## Documentación

Contratos y flujo de datos: [docs/architecture.md](docs/architecture.md).
