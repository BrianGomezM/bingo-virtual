import { describe, expect, it } from 'vitest';
import { Game, GameError, freshGame } from './game.ts';
import { codeFor, indexFromCode } from './cards.ts';

function newGame() {
  const g = new Game(freshGame());
  const key = g.data.joinKey;
  return { g, key };
}

describe('códigos de tabla', () => {
  it('son auténticos y resistentes a errores de dictado', () => {
    const secret = 'secreto-de-prueba';
    const code = codeFor(secret, 7);
    expect(code).toMatch(/^07-[0-9A-Z]{4}$/);
    expect(indexFromCode(secret, code)).toBe(7);
    expect(indexFromCode(secret, code.toLowerCase().replace('-', ' '))).toBe(7);
    expect(indexFromCode('otra-clave', code)).toBeNull();
    expect(indexFromCode(secret, '07-ZZZZ') === 7 && code !== '07-ZZZZ').toBe(false);
  });
});

describe('flujo de partida', () => {
  it('inscripción: una tabla por dispositivo y solo en el lobby', () => {
    const { g, key } = newGame();
    const a = g.join(key, 'cel-1', 'Tía Rosa');
    const again = g.join(key, 'cel-1', 'Rosa');
    expect(again.id).toBe(a.id);
    expect(g.data.players).toHaveLength(1);
    expect(() => g.join('clave-mala', 'cel-2', 'Pepe')).toThrow(GameError);
    g.join(key, 'cel-2', 'Pepe');
    g.start();
    expect(() => g.join(key, 'cel-3', 'Tarde')).toThrow(/ya empezó/);
    expect(g.publicState().pot).toBe(2 * g.data.config.bet);
  });

  it('las balotas no se repiten y salen las 75', () => {
    const { g, key } = newGame();
    g.join(key, 'cel-1', 'Ana');
    g.start();
    for (let i = 0; i < 75; i++) {
      g.draw();
      g.reveal();
    }
    expect(new Set(g.data.drawn).size).toBe(75);
    expect(() => g.draw()).toThrow(/todas/);
  });

  it('los jugadores no ven la balota hasta que se revela', () => {
    const { g, key } = newGame();
    g.join(key, 'cel-1', 'Ana');
    g.start();
    const ball = g.draw();
    expect(g.publicState().drawn).not.toContain(ball);
    expect(g.publicState().drawing).toBe(true);
    expect(g.draw()).toBe(ball); // repetir "sacar" no saca otra
    g.reveal(ball === 1 ? 2 : 1); // aviso tardío de otra balota: se ignora
    expect(g.publicState().drawn).toEqual([]);
    g.reveal(ball);
    expect(g.publicState().drawn).toEqual([ball]);
  });

  it('canto válido → ganador; canto dormido → aviso y seguimos', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    const beto = g.join(key, 'cel-2', 'Beto');
    g.start();

    // Fuerza las balotas: la primera fila de Ana.
    const card = g.cardOf(ana);
    g.data.drawn = card.slice(0, 5);
    const claim = g.claim(ana.id);
    expect(g.data.phase).toBe('checking');
    const v = g.verify(g.codeOf(ana), claim.id);
    expect(v.verdict).toBe('valid');
    expect(v.playerName).toBe('Ana');

    // Beto canta sin tener nada.
    const falso = g.claim(beto.id);
    g.resolve(falso.id, false);
    expect(g.data.notice?.kind).toBe('false');
    expect(g.data.phase).toBe('checking'); // aún falta el canto de Ana

    g.resolve(claim.id, true);
    expect(g.data.phase).toBe('won');
    expect(g.publicState().winners[0].playerName).toBe('Ana');

    // Seguir por tabla llena y luego nueva ronda con tablas nuevas.
    g.continueRound(['llena']);
    expect(g.data.phase).toBe('playing');
    const codeBefore = g.codeOf(ana);
    g.newRound(true);
    expect(g.data.phase).toBe('lobby');
    expect(g.data.drawn).toHaveLength(0);
    expect(g.codeOf(ana)).not.toBe(codeBefore);
  });

  it('detecta al dormido', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    g.start();
    const card = g.cardOf(ana);
    const others = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 70, 71, 72, 73, 74, 75].filter((n) => !card.includes(n));
    g.data.drawn = [...card.slice(0, 5), others[0], others[1]];
    const claim = g.claim(ana.id);
    const v = g.verify(claim.code, claim.id);
    expect(v.verdict).toBe('sleeping');
    expect(v.lateBy).toBe(2);
    g.resolve(claim.id, false);
    expect(g.data.notice?.kind).toBe('sleeping');
    expect(g.data.phase).toBe('playing');
  });

  it('un código inventado no se valida', () => {
    const { g } = newGame();
    expect(g.verify('01-AAAA').ok).toBe(false);
  });
});
