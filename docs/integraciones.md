# Integraciones

La UI ya tiene sitio para cada dato. Lo que falta es cambiar el origen, no redibujar la home.

## Estado

| Dato | Ahora | Destino |
|---|---|---|
| Transporte Wehrhahn | Real, VRR / EFA | Ya conectado |
| Tareas | SQLite local | Se queda local |
| Skin | SQLite local | Se queda local |
| Cuenta atrás | `config.json` | Se queda en config |
| Clima | Mock | Open-Meteo, sin API key |
| Termostatos | Mock | Home Assistant, `climate.*` de `config.json` |
| Lista de la compra | Mock | Home Assistant, `todo.alexa_shopping_list` |
| Calendario y cuentas atrás | Mock | Google Calendar |
| Spotify | Mock | Spotify Web API, OAuth en el backend |
| Fotos | SVG mock | Carpeta `photosDir` |

## Home Assistant y Alexa

Es el siguiente bloque, a hacer desde la Raspberry, porque HA ya vive en `h25`.

Entidades previstas en `config.json`:

- `todo.alexa_shopping_list`
- `climate.living`
- `climate.principal`
- `climate.huespedes`
- `climate.cocina`
- `climate.bano_arriba`

Esos ids son los del mock. Antes de conectar hay que contrastarlos con los entity id reales de HA.

Variables, vacías hasta entonces:

```bash
HA_URL=
HA_TOKEN=
```

`HA_URL` en la Pi tiene que ser alcanzable desde el contenedor. La UI pública de HA es `ha.ludbig.com`; el backend debe usar la URL local de HA, no el hostname con Access.

El token es de larga duración, se queda en el entorno o en el almacén de secretos de la Pi, y no entra en git.

La home solo lee temperatura y humedad. La vista Casa ya puede cambiar el objetivo con `POST /api/climate/:entity/target`. La lista de la compra se marca con `POST /api/shopping/:id/toggle`. Esas rutas existen y hoy mutan el mock.

## Cómo conectar una fuente

1. Dejar la UI como está.
2. Sustituir la lectura mock por el proveedor real, con el mismo tipo de `packages/shared`.
3. Seguir publicando el snapshot por `/api/stream`.
4. Si la fuente cae, conservar el último snapshot y no vaciar la pantalla.
5. `MOCK_DATA=false` solo cuando el arranque ya no dependa del mock para el resto de fuentes, o cuando el flag pase a ser por proveedor.

## Transporte

Ya es real. Parada `20018019`. El preset `trabajo` pide combinaciones hasta Völklinger Straße. El tablero pide hasta 10 servicios. Refresco cada 30 segundos.
