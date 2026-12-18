import { describe, expect, it } from 'vitest';
import { Game, GameError, freshGame, upgradeData } from './game.ts';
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

describe('cambios: entrar tarde, cambiar tabla, partida nueva', () => {
  it('se puede entrar con el juego empezado y recibe tabla', () => {
    const { g, key } = newGame();
    g.join(key, 'cel-1', 'Ana');
    g.start();
    g.draw();
    g.reveal();
    const tarde = g.join(key, 'cel-9', 'Llegó tarde');
    expect(g.data.players).toHaveLength(2);
    expect(g.cardOf(tarde)).toHaveLength(25);
    expect(g.codeOf(tarde)).not.toBe(g.codeOf(g.data.players[0]));
    expect(g.publicState().pot).toBe(2 * g.data.config.bet);
  });

  it('quien entra tarde no puede ganar con una figura que ya estaba completa (se durmió)', () => {
    const { g, key } = newGame();
    g.join(key, 'cel-1', 'Ana');
    g.start();
    const tarde = g.join(key, 'cel-9', 'Tarde');
    const card = g.cardOf(tarde);
    const notOnCard = Array.from({ length: 75 }, (_, i) => i + 1).find((n) => !card.includes(n))!;
    // Su primera fila ya salió completa ANTES de la última balota.
    g.data.drawn = [...card.slice(0, 5), notOnCard];
    const claim = g.claim(tarde.id);
    expect(g.verify(claim.code, claim.id).verdict).toBe('sleeping');
  });

  it('cambiar tabla solo antes de empezar', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    const before = g.codeOf(ana);
    g.changeCard(ana.id);
    expect(g.codeOf(ana)).not.toBe(before);
    expect(g.data.players).toHaveLength(1);
    g.start();
    expect(() => g.changeCard(ana.id)).toThrow(/antes de que empiece/);
  });

  it('las tablas cambiadas nunca repiten la de otro jugador', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    const beto = g.join(key, 'cel-2', 'Beto');
    for (let i = 0; i < 20; i++) g.changeCard(ana.id);
    expect(g.codeOf(ana)).not.toBe(g.codeOf(beto));
    expect(g.cardOf(ana).join()).not.toBe(g.cardOf(beto).join());
  });

  it('nueva ronda conserva jugadores: nadie vuelve a escanear', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    g.start();
    g.newRound(false);
    expect(g.data.players).toHaveLength(1);
    expect(g.playerByDevice('cel-1')?.id).toBe(ana.id);
    expect(g.data.joinKey).toBe(key);
  });

  it('partida nueva conservando jugadores: mismo QR, tablas nuevas, todo reiniciado', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    g.join(key, 'cel-2', 'Beto');
    g.start();
    g.draw();
    g.reveal();
    const codeBefore = g.codeOf(ana);
    const gameBefore = g.data.gameId;

    g.newGame(true);
    expect(g.data.players.map((p) => p.name)).toEqual(['Ana', 'Beto']);
    expect(g.playerByDevice('cel-1')).toBeTruthy();
    expect(g.data.joinKey).toBe(key);
    expect(g.data.gameId).not.toBe(gameBefore);
    expect(g.data.phase).toBe('lobby');
    expect(g.data.round).toBe(1);
    expect(g.data.drawn).toEqual([]);
    expect(g.data.winners).toEqual([]);
    expect(g.codeOf(g.playerByDevice('cel-1')!)).not.toBe(codeBefore);
    const codes = g.data.players.map((p) => g.codeOf(p));
    expect(new Set(codes).size).toBe(2);
    // Alguien nuevo puede sumarse con el mismo QR.
    g.join(key, 'cel-3', 'Caro');
    expect(g.data.players).toHaveLength(3);
  });

  it('vaciar jugadores: QR nuevo y lista vacía', () => {
    const { g, key } = newGame();
    g.join(key, 'cel-1', 'Ana');
    g.newGame(false);
    expect(g.data.players).toHaveLength(0);
    expect(g.data.joinKey).not.toBe(key);
    expect(() => g.join(key, 'cel-1', 'Ana')).toThrow(/ya no es válido/);
  });
});

describe('modos de juego', () => {
  it('progresivo: línea → doble línea → tabla llena, sin borrar balotas', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    g.configure({ mode: 'progresivo', patternIds: ['linea', 'dobleLinea', 'llena'] });
    expect(g.active()).toEqual(['linea']);
    g.start();

    const card = g.cardOf(ana);
    g.data.drawn = card.slice(0, 5); // primera fila
    let c = g.claim(ana.id);
    expect(g.verify(c.code, c.id).verdict).toBe('valid');
    g.resolve(c.id, true);
    expect(g.hasNextStage()).toBe(true);

    g.continueRound();
    expect(g.data.stage).toBe(1);
    expect(g.active()).toEqual(['dobleLinea']);
    expect(g.data.drawn).toHaveLength(5); // la tabla no se borra
    expect(g.publicState().active).toEqual(['dobleLinea']);

    g.data.drawn = [...card.slice(0, 5), ...card.slice(20, 25)]; // + última fila
    c = g.claim(ana.id);
    expect(g.verify(c.code, c.id).verdict).toBe('valid');
    g.resolve(c.id, true);
    g.continueRound();
    expect(g.active()).toEqual(['llena']);
    expect(g.hasNextStage()).toBe(false);

    g.data.phase = 'won';
    expect(() => g.continueRound()).toThrow(/todas las etapas/);
    g.newRound(false);
    expect(g.data.stage).toBe(0);
  });

  it('relámpago: tabla llena dentro del límite queda marcada', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    g.configure({ patternIds: ['llena'], quickLimit: 30 });
    g.start();
    g.data.drawn = g.cardOf(ana).filter((n) => n !== 0); // 24 balotas
    const c = g.claim(ana.id);
    g.resolve(c.id, true);
    expect(g.data.winners[0].lightning).toBe(true);
    expect(g.data.notice?.text).toMatch(/RELÁMPAGO/);
  });

  it('relámpago: fuera del límite es una tabla llena normal', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    g.configure({ patternIds: ['llena'], quickLimit: 10 });
    g.start();
    g.data.drawn = g.cardOf(ana).filter((n) => n !== 0);
    const c = g.claim(ana.id);
    g.resolve(c.id, true);
    expect(g.data.winners[0].lightning).toBe(false);
  });

  it('loco y comodín llegan a la verificación', () => {
    const { g, key } = newGame();
    const ana = g.join(key, 'cel-1', 'Ana');
    g.configure({ patternIds: ['letraL'], crazy: true });
    g.start();
    const card = g.cardOf(ana);
    // L girada: primera fila + última columna
    g.data.drawn = [...card.slice(0, 5), card[9], card[14], card[19], card[24]];
    const c = g.claim(ana.id);
    expect(g.verify(c.code, c.id).verdict).toBe('valid');
  });

  it('configuración inválida se ignora o se limita', () => {
    const { g } = newGame();
    g.configure({ quickLimit: 500, mode: 'raro' as never, patternIds: ['noExiste' as never, 'corazon'] });
    expect(g.data.config.quickLimit).toBe(75);
    expect(g.data.config.mode).toBe('normal');
    expect(g.data.config.patternIds).toEqual(['corazon']);
  });

  it('partidas guardadas con la versión anterior se actualizan', () => {
    const old = freshGame() as unknown as Record<string, unknown>;
    delete old.stage;
    const cfg = old.config as Record<string, unknown>;
    delete cfg.mode;
    delete cfg.crazy;
    delete cfg.wild;
    delete cfg.quickLimit;
    const data = upgradeData(old as never);
    expect(data.stage).toBe(0);
    expect(data.config.mode).toBe('normal');
    expect(data.config.crazy).toBe(false);
    expect(new Game(data).active()).toEqual(['linea']);
  });
});
