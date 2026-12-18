export function Home() {
  const isLaptop = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const hasDevice = !!localStorage.getItem('bingo.device');
  return (
    <main className="grid min-h-full place-items-center p-6">
      <div className="glass w-full max-w-md rounded-3xl p-8 text-center">
        <div className="font-display text-gold-gradient text-6xl tracking-wide">BINGO</div>
        <div className="mt-1 text-lg text-violet-200/80">familiar · virtual</div>
        {isLaptop ? (
          <>
            <p className="mt-6 text-violet-100/80">Esta laptop es la del juego. Abre el panel para crear la partida.</p>
            <a href="/admin" className="btn-gold mt-6 block rounded-2xl px-6 py-4 text-xl">
              Abrir panel del admin
            </a>
          </>
        ) : (
          <>
            <p className="mt-6 text-xl">📷 Escanea el código QR que aparece en la pantalla del bingo para recibir tu tabla.</p>
            {hasDevice && (
              <a href="/tabla" className="btn-ghost mt-6 block rounded-2xl px-6 py-3 text-lg">
                Ya tengo tabla: volver a ella
              </a>
            )}
          </>
        )}
      </div>
    </main>
  );
}
