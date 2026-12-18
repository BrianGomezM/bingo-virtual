# 🎱 Bingo Virtual Familiar

Bingo de 75 balotas para jugar en familia **sin internet**. La laptop del admin muestra una **tómbola 3D** y el tablero grande. Cada jugador recibe su tabla en el **celular escaneando un QR**, sin instalar nada.

La gracia del juego no se automatiza:
- Una persona canta las balotas en voz alta.
- El admin marca el tablero con el dedo.
- Cada jugador marca su tabla con el dedo y tiene que **cantar BINGO a tiempo**. Si sale otra balota antes, **¡se durmió!**

## ✨ Qué tiene

| Admin (laptop o TV) | Jugador (celular) |
|---|---|
| Tómbola 3D con física real y la balota volando hacia la pantalla | Tabla 5×5 grande y fácil de marcar |
| Número enorme con apodo opcional ("22, los dos patitos") | Última balota siempre visible en la esquina |
| Tablero de 75 números para marcar con el dedo | Botón **BINGO** que se enciende solo si de verdad completó la figura |
| QR para unirse, apuesta y pozo | Vibración (Android), avisos, confeti |
| 14 figuras: línea, cuadrito, marco, equis, letras, tabla llena… | Tamaño de letra ajustable (A- / A+) |
| Verificación al instante digitando el código de la tabla | Se reconecta solo si el celular se bloquea |

## 🚀 Cómo jugar

**Requisitos:** una laptop con [Node.js 22.18 o superior](https://nodejs.org) y [pnpm](https://pnpm.io). Todos los celulares deben estar en **el mismo Wi-Fi** que la laptop. El router no necesita tener internet.

```bash
pnpm install      # solo la primera vez (esto sí necesita internet)
pnpm start        # compila la página y arranca el juego
```

1. **Abre el panel** en la laptop: `http://localhost:7575/admin`. Conecta la laptop al TV si quieres que todos vean la tómbola.
2. **Configura** el nombre del bingo, la apuesta por tabla y las figuras que ganan.
3. **Que escaneen el QR** con la cámara del celular, escriban su nombre y reciban su tabla. **Una tabla por celular.**
4. **Empieza el juego.** Pulsa **Sacar balota** (o la barra espaciadora). La tómbola gira, sale la balota y alguien la canta en voz alta. Después tocas ese número en el tablero.
5. **¡BINGO!** Cuando alguien canta, todo se congela. Pídele el **código de su tabla** (por ejemplo `04-BVFW`), escríbelo y el sistema te dice al instante si gana, si se durmió o si es un bingo falso.
6. **Celebra**, y sigue con otra figura en la misma ronda o abre una ronda nueva (con las mismas tablas o con tablas nuevas).

> **Si los celulares no abren la página:**
> - La primera vez, Windows pregunta si permites Node.js en la red: acepta para **redes privadas**.
> - Evita las redes Wi-Fi de "invitados", que aíslan a los equipos entre sí.
> - Si la laptop tiene varias redes, en el panel usa *"¿Los celulares no abren la página? Cambiar red"* y elige la correcta.

> **Hotspot del celular:** sirve para pocos jugadores; un hotspot de iPhone admite unos 5. Para toda la familia usa el router de la casa o un router de viaje.

## 📏 Reglas

- **75 balotas:** B 1–15 · I 16–30 · N 31–45 · G 46–60 · O 61–75. El centro de la tabla es libre.
- Las balotas salen al azar con un generador criptográfico y **nunca se repiten**.
- **Regla estricta:** el canto vale solo si la figura se completó con la **última balota**. Si ya salió otra, se durmió con esa figura. Si una balota nueva le completa **otra** figura, puede volver a cantar.
- Se valida **contra las balotas que salieron**, no contra lo que el jugador marcó.
- **Empates:** si varios cantan con la misma balota, se verifican uno por uno y el pozo se divide.
- La app **no maneja dinero**: solo muestra la apuesta y el pozo.

## 🧠 Cómo funciona

```
Laptop del admin (Node)  ──  servidor de juego (autoridad) + página web
        ▲  WebSocket por el Wi-Fi local (<50 ms)
        ├── Pantalla admin / TV: tómbola 3D + tablero
        └── Celulares: tabla 5×5, marcar, BINGO
```

- **El servidor es la única autoridad:** decide cada balota, y la animación 3D solo la revela. Los celulares reciben el número cuando sale de la tómbola.
- **Tablas con código:** cada tabla se genera a partir de un HMAC con una clave secreta de la partida. El código (`NN-XXXX`) permite reconstruirla y validarla al instante, y es imposible inventar uno ganador.
- **Estado guardado en disco** (`data/partida.json`): si la laptop se reinicia, la partida continúa.
- **Funciona sobre HTTP en la red local**, sin certificados. Por eso los celulares leen el QR con su propia cámara.

**Tecnologías:**
- Servidor: Node 24 (ejecuta TypeScript directamente), Fastify y Socket.IO.
- Página web: React 19, Vite, Tailwind 4 y Motion.
- Tómbola 3D: Three.js con React Three Fiber, Rapier (física) y GSAP.
- Pruebas: Vitest.

Detalles y decisiones: [docs/ANALISIS.md](docs/ANALISIS.md).

## 🛠️ Desarrollo

```bash
pnpm dev          # servidor + Vite con recarga en caliente (celulares por el puerto 5173)
pnpm test         # pruebas de reglas, figuras, códigos y flujo de partida
pnpm typecheck
node scripts/bots.ts <url-del-QR> 10 --auto   # simula 10 jugadores que marcan y cantan solos
```

- **Rutas:** `/admin` es el panel (solo desde la laptop; desde otro equipo, con el enlace con token que imprime la consola), `/j/<clave>` es la inscripción por QR, `/tabla` es la tabla del jugador y `/dev/tombola` sirve para probar la tómbola.
- **Variables de entorno:** `PORT` (7575 por defecto) y `ADMIN_TOKEN`.
- **Jugar con alguien lejos** (opcional): expón la laptop con un túnel, por ejemplo `cloudflared tunnel --url http://localhost:7575`, y pega la URL pública en *"Cambiar red"* para que el QR apunte allí.

## Licencia

[MIT](LICENSE)
