# Pantalla del marco

Resolución de trabajo: **1280×800**. El skin por defecto es Nothing OS. El otro skin es Papel.

La barra inferior tiene siete entradas: Inicio, Wehrhahn, Casa, Clima, Agenda, Fotos y Skin. Tras `idleReturnSeconds` sin toques (180 en `config.json`) vuelve a Inicio. Entre las 23:00 y las 07:00 la pantalla se atenúa según `night.dim`.

`?kiosk=1` quita el marco de simulación y usa toda la ventana.

## Inicio

Tres columnas.

**Izquierda.** Reloj y fecha. Panel DUSS con temperatura, sensación térmica, viento e icono. Tira horizontal de las próximas horas, con scroll. Tres días siguientes (máxima). Agenda con los 5 próximos eventos: chip con el día y HOY, MAÑANA o el mes; el primero va en rojo. Título y, debajo, la hora.

Tocar el panel DUSS abre el forecast de Düsseldorf: 12 horas y 7 días.

**Centro.** Cuenta atrás de Amore & Quilombo (`2027-06-25`). Tareas con filtro Pendientes / Hechas, ordenadas por la deadline más cercana. Un toque marca o desmarca. Widget de Spotify: tema, progreso y controles. La tarjeta muestra la carátula del álbum cuando Spotify publica una URL; si no hay imagen, queda el degradado. El botón de altavoz abre los dispositivos; los Echo Dot se muestran con el nombre de la sala y «Pixel de Pedro» se lee como Pixel. Sin login, ese menú incluye «Conectar Spotify».

**Derecha.** G.63A: Living, Habitación principal y Habitación huéspedes. Las tres salas se muestran siempre. Si falta la temperatura o la humedad, esa celda muestra un guion. Debajo, una foto que rota al azar cada 8 segundos. El cambio espera a que la siguiente imagen esté cargada.

Las otras ciudades (Chascomús, Barcelona, Miggiano) no están en Inicio. Se ven en Clima, solo con el tiempo actual.

## Otras vistas

| Vista | Qué muestra |
|---|---|
| Wehrhahn | Salidas reales de Düsseldorf Wehrhahn. Filtros de destino: Todos, WPP, Aeropuerto y Köln. WPP muestra combinaciones hacia Völklinger Straße. Trenes deja S-Bahn y regionales; U-Bahn deja las líneas U. Bus y tranvía siguen en Todos. Un toque en una salida abre el estado, el motivo en español si el VRR lo publica, y el origen, la hora prevista, la estimada y la vía. |
| Casa | Lista de la compra a la izquierda: un toque en la casilla marca o desmarca. A la derecha, tareas: se puede crear con vencimiento, renombrar, cambiar la fecha, marcar y borrar. Al pie, un QR hacia `/m/todos`. Las temperaturas siguen en la tira G.63A de Inicio. Spotify sigue en Inicio. |
| Clima | Düsseldorf extendido y el tiempo actual de las otras tres ciudades. Con `OWM_API_KEY` esos datos salen de OpenWeatherMap. |
| Agenda | Los mismos 5 próximos eventos que Inicio, con chip de fecha, título y hora. A la derecha, las cuentas atrás, que siguen en mock. |
| Fotos | Foto a pantalla. Rota al azar cada 8 segundos y espera a que la siguiente imagen esté cargada. Un toque la pone a pantalla completa. |
| Skin | Nothing OS o Papel. La elección se guarda en SQLite. |

## Tipografía

- Reloj, días de la cuenta atrás, temperaturas de G.63A y el título G.63A: Doto.
- Slogan «Amore & Quilombo»: Barrio.
- Texto de lectura: JetBrains Mono.
- Etiquetas, títulos de tarjeta y navegación: Inter.

## Tareas desde el móvil

`/m/todos` lista, crea con vencimiento, renombra, cambia la fecha, marca y borra tareas. En producción es el mismo puerto que el marco.
