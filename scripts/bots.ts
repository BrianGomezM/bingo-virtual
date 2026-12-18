/**
 * Simula jugadores para probar la partida sin reunir a la familia.
 *   node scripts/bots.ts <urlDeUnirse> [cantidad] [--auto]
 * Ejemplo: node scripts/bots.ts http://localhost:7575/j/abc123 12 --auto
 * Con --auto los bots marcan solos y cantan BINGO cuando les sale la figura.
 */
import { io } from 'socket.io-client';
import { calledSet, canClaim, type Card } from '../src/shared/bingo.ts';
import type { PlayerSelf, PublicState } from '../src/shared/protocol.ts';

const [joinUrl, countArg] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const auto = process.argv.includes('--auto');
if (!joinUrl) {
  console.log('Uso: node scripts/bots.ts <url-del-QR> [cantidad] [--auto]');
  process.exit(1);
}
const url = new URL(joinUrl);
const joinKey = url.pathname.split('/').pop()!;
const count = Number(countArg ?? 5);
const NAMES = ['Abuela Carmen', 'Tío Pacho', 'Prima Vale', 'Don Jorge', 'Tía Rosa', 'Juancho', 'Mari', 'Abuelo Luis', 'Sofi', 'Nico', 'Paola', 'Andrés'];

for (let i = 0; i < count; i++) {
  const name = `${NAMES[i % NAMES.length]}${i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ''}`;
  const socket = io(url.origin, { auth: { role: 'player', deviceId: `bot-${i}-${joinKey}` }, transports: ['websocket'] });
  let card: Card | null = null;
  let claimedAt = -1;

  socket.on('self', (s: PlayerSelf | null) => {
    card = s?.card ?? null;
    if (!s) {
      socket.emit('player:join', { joinKey, name }, (r: { ok: boolean; error?: string; data?: PlayerSelf }) => {
        if (r.ok) console.log(`✔ ${name} entró con la tabla ${r.data!.code}`);
        else console.log(`✘ ${name}: ${r.error}`);
      });
    }
  });

  socket.on('state', (st: PublicState) => {
    if (!auto || !card || st.phase !== 'playing') return;
    // Un bot "despierto" marca todo lo que sale; a veces se duerme (30%).
    const called = calledSet(st.drawn, st.config.wild);
    const marks = new Set(card.map((n, idx) => (called.has(n) ? idx : -1)).filter((x) => x >= 0));
    const rules = { patternIds: st.active, crazy: st.config.crazy, wild: st.config.wild };
    if (claimedAt !== st.drawn.length && canClaim(card, marks, st.drawn, rules)) {
      claimedAt = st.drawn.length;
      if (Math.random() < 0.3) return console.log(`😴 ${name} se durmió`);
      setTimeout(() => {
        socket.emit('player:claim', (r: { ok: boolean; error?: string }) => console.log(`🎉 ${name} cantó BINGO ${r.ok ? '' : `(${r.error})`}`));
      }, 400 + Math.random() * 1500);
    }
  });
}
