import * as THREE from 'three';
import { letterOf } from '../../../shared/bingo.ts';
import { colorOf } from '../../lib/colors.ts';

/**
 * Texturas y materiales de las balotas, en caché (uno por número).
 * La textura es equirectangular 2:1 con dos círculos blancos (u = 0.25 y u = 0.75),
 * así el número se ve por ambos lados, como en una balota real.
 * u = 0.25 queda mirando a +Z con rotación 0, es decir, de frente a la cámara.
 */

const W = 512;
const H = 256;
const FONT = '"Outfit Variable", "Arial Black", system-ui, sans-serif';

interface Entry {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  material: THREE.MeshPhysicalMaterial;
}

const cache = new Map<number, Entry>();

function paint(canvas: HTMLCanvasElement, n: number) {
  const ctx = canvas.getContext('2d')!;
  const c = colorOf(n);

  // Fondo del color de la letra, con un leve brillo en el ecuador.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, c.dark);
  bg.addColorStop(0.5, c.base);
  bg.addColorStop(1, c.dark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  for (const cx of [W * 0.25, W * 0.75]) {
    const cy = H / 2;
    // Aro oscuro y disco blanco.
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.fillStyle = c.dark;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 68, 0, Math.PI * 2);
    ctx.fillStyle = '#fbfaf7';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.dark;
    ctx.font = `800 28px ${FONT}`;
    ctx.fillText(letterOf(n), cx, cy - 36);
    ctx.fillStyle = '#16122e';
    ctx.font = `900 ${n >= 10 ? 62 : 70}px ${FONT}`;
    ctx.fillText(String(n), cx, cy + 12);
    // Subrayado para distinguir 6 y 9 si la balota queda girada.
    if (n === 6 || n === 9 || n === 66 || n === 69) {
      ctx.fillRect(cx - 18, cy + 46, 36, 5);
    }
  }
}

export function ballMaterial(n: number): THREE.MeshPhysicalMaterial {
  let e = cache.get(n);
  if (!e) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    paint(canvas, n);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const material = new THREE.MeshPhysicalMaterial({
      map: texture,
      roughness: 0.22,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    });
    e = { canvas, texture, material };
    cache.set(n, e);
  }
  return e.material;
}

// Cuando la fuente termine de cargar, se repintan las texturas ya creadas.
if (typeof document !== 'undefined' && document.fonts) {
  document.fonts.load(`900 64px ${FONT}`).then(
    () => {
      for (const [n, e] of cache) {
        paint(e.canvas, n);
        e.texture.needsUpdate = true;
      }
    },
    () => {},
  );
}
