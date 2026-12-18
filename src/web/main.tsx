import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { Home } from './Home.tsx';

const AdminApp = lazy(() => import('./admin/AdminApp.tsx'));
const PlayerApp = lazy(() => import('./player/PlayerApp.tsx'));
const TombolaDemo = lazy(() => import('./admin/TombolaDemo.tsx'));

function route() {
  const path = location.pathname;
  if (path.startsWith('/admin')) return <AdminApp />;
  const join = /^\/j\/([\w-]+)/.exec(path);
  if (join) return <PlayerApp joinKey={join[1]} />;
  if (path.startsWith('/tabla')) return <PlayerApp joinKey={null} />;
  if (path.startsWith('/dev/tombola')) return <TombolaDemo />;
  return <Home />;
}

function Loading() {
  return (
    <div className="grid h-full place-items-center">
      <div className="font-display text-gold-gradient animate-pulse text-4xl">BINGO</div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<Loading />}>{route()}</Suspense>
  </StrictMode>,
);
