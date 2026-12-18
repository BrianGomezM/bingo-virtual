# Bingo Virtual Familiar — Análisis previo

> Documento de análisis (18-dic-2026). Aún no hay código. Las decisiones marcadas con ❓ están pendientes de confirmar.

## 1. Objetivo

Una app sencilla, rápida y vistosa para jugar bingo en familia. El **administrador** dirige el juego desde una laptop o TV con una tómbola 3D. Los **jugadores** usan su celular **sin instalar nada**. Todo funciona **sin internet** dentro de la casa, y opcionalmente por internet para familiares lejanos.

Principio de diseño: **no automatizar la gracia del juego**. El admin decide cuándo sacar cada balota y marca el tablero con el dedo. Los jugadores marcan su tabla con el dedo y tienen que cantar BINGO ellos mismos, o "se durmieron".

## 2. Reglas del juego (Colombia: 75 balotas)

- La tabla es de 5×5 con el **centro libre**. Columnas: B 1–15 · I 16–30 · N 31–45 (4 números) · G 46–60 · O 61–75.
- Las balotas salen al azar **sin repetirse**: la bolsa se baraja con `crypto` en el servidor.
- Antes de iniciar, el admin elige las **figuras ganadoras** de este catálogo, todas editables. El centro siempre cuenta como marcado.

| Figura | Casillas (fila f, columna c, 0–4) |
|---|---|
| Línea horizontal | cualquier fila completa |
| Línea vertical | cualquier columna completa |
| Diagonal | (i,i) o (i,4−i) |
| Cualquier línea | una de las 12 anteriores |
| Cuatro esquinas | (0,0) (0,4) (4,0) (4,4) |
| Cuadrito (cuadro pequeño) | anillo interior 3×3, sin el centro |
| Marco (cuadro grande) | todo el borde (16 casillas) |
| La equis | las dos diagonales |
| La cruz | fila 2 y columna 2 |
| Letras L, T, U | según el dibujo |
| Tabla llena | las 25 casillas |

Cada figura se guarda como una lista de máscaras de 25 bits. Así se pueden **dibujar figuras personalizadas**.

**Momento válido para cantar** (configurable ❓):
- **Estricto:** hay que cantar antes de que salga la siguiente balota; si no, "se durmió".
- **Flexible:** vale mientras nadie más haya ganado.

Como el sistema sabe con qué balota exacta se completó la figura, el veredicto es objetivo.

**Empates:** si dos completan con la misma balota, el premio se reparte (regla de la casa configurable).

## 3. Tablas con código (validación instantánea)

- Cada tabla se genera de forma determinista a partir de un **código corto**, p. ej. `07-K3QX`: número de tabla más una etiqueta HMAC con una clave secreta de la partida.
- La clave secreta **solo existe en el servidor del admin**, así que nadie puede inventar un código ganador.
- Para **validar**, el admin digita el código. El sistema reconstruye la tabla, la cruza con las balotas cantadas **hasta el momento del canto** y muestra en grande la tabla con la figura resaltada: ✅ GANADOR o ❌ NO.
- Se valida **contra las balotas cantadas**, no contra lo que el jugador marcó.

## 4. Sincronización sin internet (arquitectura)

| Opción | Veredicto |
|---|---|
| Bluetooth (Web Bluetooth) | ❌ iPhone no lo soporta en el navegador, y BLE maneja unas 7 conexiones, no 30 |
| WebRTC P2P con QR | ❌ habría que escanear dos veces por jugador; es frágil |
| Hotspot de un celular | ⚠️ solo 3–10 equipos (iPhone ~5) |
| **Laptop como servidor en la Wi-Fi de la casa** | ✅ **Recomendado.** El router funciona aunque no tenga internet |
| Por internet (familia lejos) | ✅ el mismo servidor expuesto con un túnel (Cloudflare Tunnel, gratis) |

```
         ┌──────────────── Laptop del admin (Node) ────────────────┐
         │  Servidor de juego (autoridad)  +  sirve la página web   │
         │  - baraja las balotas, guarda el estado, valida tablas   │
         └───────▲────────────────────────▲──────────────▲─────────┘
                 │ WebSocket (Wi-Fi local, <50 ms)        │
        Pantalla admin / TV            Celular 1 … Celular 40
        (tómbola 3D + tablero)         (tabla 5×5, marcar, BINGO)
```

- **El servidor es la única autoridad:** decide la balota y la animación 3D solo la revela.
- Al conectarse o reconectarse, el celular recibe el **estado completo**: balotas, figura y última balota. Si el iPhone se bloquea, al volver queda al día al instante.
- Las marcas del jugador se guardan en su celular (`localStorage`), así no las pierde si recarga.
- Botón **BINGO**: se ilumina cuando **lo que el jugador marcó**, cruzado con las balotas que de verdad salieron, completa la figura. Si el jugador no marca, no se ilumina; si no lo pulsa, se durmió. Así la gracia sigue en manos del jugador.
- Al pulsar BINGO la partida se **congela** en todas las pantallas ("¡Bingo de Tía Rosa! Verificando…") y el admin valida.

### Limitaciones conocidas (la página va por HTTP en la red local)
- Sin HTTPS no hay Wake Lock: se usa el truco de video en bucle (NoSleep) y un aviso para que no se bloquee el celular.
- El iPhone no vibra desde la web: el aviso será visual y sonoro.
- La primera vez Windows pide permitir el puerto en el firewall.
- Las redes de invitados con "aislamiento de clientes" no sirven.
- La IP de la laptop puede cambiar: el QR se genera al arrancar.

## 5. Flujo del juego

1. **Admin crea la partida:** nombre, figuras ganadoras, valor de la apuesta y regla de canto. Aparece un **QR grande** en la pantalla.
2. **Jugadores** escanean el QR con la cámara normal → escriben su nombre → reciben su tabla con su código y el valor de la apuesta. Sin QR no hay tabla, así que no pueden jugar. El admin ve la lista de conectados y el **pozo** total.
3. **Admin pulsa "Iniciar":** se cierra la inscripción y se activa el sonido.
4. **Cada balota:** el admin pulsa "Sacar balota" → la tómbola 3D gira → sale la balota → la voz dice "¡B… 7!" → el admin **toca el número en el tablero grande**. En los celulares aparece la balota en la esquina.
5. **Jugador marca con el dedo.** Si completa la figura, el botón BINGO se ilumina.
6. **¡BINGO!** → pausa general → el admin digita o abre el código → validación → confeti 🎉 o "¡Falso bingo!" y el juego sigue.
7. Nueva ronda: misma gente y otra figura, o tablas nuevas.

## 6. Stack tecnológico propuesto

| Capa | Tecnología |
|---|---|
| Proyecto | un solo paquete: `src/shared`, `src/server`, `src/web` (ver §9) |
| Lenguaje | TypeScript en todo |
| Servidor | Node 24 + Fastify + Socket.IO (reconexión automática), puerto 7575 |
| Web | React 19 + Vite + Tailwind 4 + zustand |
| Tómbola 3D (solo admin) | Three.js + React Three Fiber + drei + Rapier (física real), con carga diferida y modo "ligero" |
| Animaciones | GSAP (salida de la balota) · Motion (interfaz) |
| Celular del jugador | 2D en HTML/CSS: rápido incluso en gama baja |
| Voz | **una persona canta** (sin voz sintética); la pantalla muestra el número enorme y un apodo opcional |
| Sonido / efectos | sonidos sintetizados con Web Audio (sin archivos) · canvas-confetti |
| QR | `qrcode` (solo para generarlo; los jugadores usan su cámara) |
| Tests | Vitest sobre `shared`: generación de tablas, figuras, validación |
| Repo | GitHub, cuenta del usuario |

## 7. Diseño y usabilidad
- Números grandes (abuelos), alto contraste, un color por letra B-I-N-G-O **siempre con el texto**, botones de 48 px o más y botón A-/A+.
- Estilo "noche de bingo" elegante: fondo oscuro, balotas brillantes y dorados.
- Respetar "reducir movimiento" del sistema.

## 8. Fuera de alcance
- La app **no maneja dinero**: solo muestra apuestas y pozo. El pago se hace en persona.

## 9. Decisiones tomadas (18-dic-2026)
1. **Se juega en casa, por Wi-Fi.** Lo remoto sería raro: no se programa nada especial. Basta un campo opcional de "URL pública" para el QR (túnel).
2. **El admin es la laptop del usuario.** El panel de admin solo se abre desde la propia laptop (localhost) o con un token secreto.
3. **Una tabla por dispositivo.** Quien tenga dos celulares tiene dos tablas. La apuesta es igual para todos y el pozo es apuesta × tablas.
4. **Regla estricta de canto.** El canto es válido solo si la figura se completó con la **última balota revelada**. Si salió otra balota después, "se durmió" con esa figura. Si una balota posterior le completa **otra** figura distinta, puede cantar por esa.
5. **Sin voz sintética.** Una persona canta las balotas en voz alta. La pantalla muestra el número enorme y, opcionalmente, un apodo divertido para leerlo ("22, los dos patitos").
6. **Repositorio público** en GitHub (`bingo-virtual`), para que otros lo descarguen.
7. **Interfaz atractiva y responsive**: celular, tablet, laptop y TV.

### Ajustes al diseño
- Un solo paquete (no monorepo) para que bajarlo y arrancarlo sea `pnpm install && pnpm start`.
- Node 24 ejecuta TypeScript directamente; el servidor no necesita compilarse.
- El estado se guarda en `data/` en cada cambio: si la laptop se reinicia, la partida continúa.
- **Revelado en dos pasos:** el admin pulsa "Sacar" → la tómbola gira → la balota se revela → recién ahí llega a los celulares. Mientras la tómbola gira, aún se puede cantar con la balota anterior.

### Segunda tanda de cambios (18-dic-2026)
- **Ver cómo ganar y las balotas:** el jugador tiene dos paneles, "Cómo ganar" (figuras animadas, etapas, modos) y "Balotas" (tablero 5×15 con las que salieron y un punto en las que tiene en su tabla).
- **Cambiar de tabla:** solo en el lobby, antes de empezar. El servidor nunca entrega dos veces la misma tabla.
- **Partida nueva sin volver a escanear:** `newGame(keepPlayers)` conserva la lista y la clave del QR y reparte tablas nuevas. "Vaciar la lista" genera una clave nueva.
- **Entrar con el juego empezado:** el QR se puede mostrar en cualquier momento. Quien entre tarde recibe su tabla y ve las balotas que salieron. La regla estricta sigue igual: si su figura ya estaba completa antes de entrar, "se durmió" con ella.
- **Más tipos de juego:** se investigaron las figuras y variantes más comunes del bingo de 75 balotas. Quedan 38 figuras en 3 grupos y 4 modos combinables: progresivo (etapas sin borrar la tabla), bingo loco (rotaciones y espejos), comodín (dígito de la primera balota) y tabla llena relámpago (límite de balotas).
