import * as THREE from 'three';
import { BOARD_COLS, BOARD_ROWS, ROOM_RECTS } from './quests';

const THEME_PALETTES: Record<
  'corridor' | 'sandstone' | 'slate' | 'moss' | 'crimson' | 'hall',
  { base: string; alt: string; mortar: string; highlight: string }
> = {
  corridor: {
    base: '#4a4742',
    alt: '#3f3c38',
    mortar: '#211e1a',
    highlight: '#5d5952',
  },
  sandstone: {
    base: '#8d6e4a',
    alt: '#7e6140',
    mortar: '#332619',
    highlight: '#a2825b',
  },
  slate: {
    base: '#4f5a63',
    alt: '#454f57',
    mortar: '#1f252a',
    highlight: '#63717c',
  },
  moss: {
    base: '#526149',
    alt: '#47553f',
    mortar: '#1e251a',
    highlight: '#647659',
  },
  crimson: {
    base: '#6f423d',
    alt: '#613834',
    mortar: '#261412',
    highlight: '#84504a',
  },
  hall: {
    base: '#7c5d3a',
    alt: '#6d5030',
    mortar: '#271b10',
    highlight: '#967249',
  },
};

// Seeded PRNG for deterministic flagstone textures
function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createBoardTexture(
  stairway: { x: number; y: number },
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tilePx = 80;
  const canvas = document.createElement('canvas');
  canvas.width = BOARD_COLS * tilePx; // 2080
  canvas.height = BOARD_ROWS * tilePx; // 1520
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(1989);

  // Fill background mortar
  ctx.fillStyle = '#1b1815';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      let theme: keyof typeof THEME_PALETTES = 'corridor';
      for (const r of ROOM_RECTS) {
        if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) {
          theme = r.floorTheme;
          break;
        }
      }
      const pal = THEME_PALETTES[theme];
      const px = x * tilePx;
      const py = y * tilePx;
      const pad = 3;

      // Stone slab base
      ctx.fillStyle = rand() > 0.45 ? pal.base : pal.alt;
      ctx.fillRect(px + pad, py + pad, tilePx - pad * 2, tilePx - pad * 2);

      // Subtle bevel edge (top-left light, bottom-right shadow)
      ctx.strokeStyle = pal.highlight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + pad, py + tilePx - pad);
      ctx.lineTo(px + pad, py + pad);
      ctx.lineTo(px + tilePx - pad, py + pad);
      ctx.stroke();

      ctx.strokeStyle = pal.mortar;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + tilePx - pad, py + pad);
      ctx.lineTo(px + tilePx - pad, py + tilePx - pad);
      ctx.lineTo(px + pad, py + tilePx - pad);
      ctx.stroke();

      // Subtle stone grain speckles & micro-cracks
      for (let s = 0; s < 14; s++) {
        const sx = px + 8 + rand() * (tilePx - 16);
        const sy = py + 8 + rand() * (tilePx - 16);
        const rSize = 1 + rand() * 2.2;
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,240,210,0.08)';
        ctx.fillRect(sx, sy, rSize, rSize);
      }

      if (rand() > 0.72) {
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        const cx = px + 16 + rand() * 44;
        const cy = py + 16 + rand() * 44;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (rand() - 0.5) * 24, cy + (rand() - 0.5) * 24);
        ctx.stroke();
      }
    }
  }

  // Draw iconic Stairway spiral tile
  const sx = stairway.x * tilePx;
  const sy = stairway.y * tilePx;
  ctx.fillStyle = '#2d261f';
  ctx.fillRect(sx + 4, sy + 4, tilePx - 8, tilePx - 8);
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const shade = 155 - i * 18;
    ctx.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.88)}, ${Math.round(shade * 0.72)})`;
    const stepH = (tilePx - 14) / steps;
    ctx.fillRect(sx + 8 + i * 2, sy + 7 + i * stepH, tilePx - 16 - i * 4, stepH - 1.5);
  }
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 2;
  ctx.strokeRect(sx + 5, sy + 5, tilePx - 10, tilePx - 10);

  // Subtle decorative border around Central Throne Hall
  const hall = ROOM_RECTS.find((r) => r.id === 11)!;
  ctx.strokeStyle = 'rgba(201, 166, 107, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(
    hall.x1 * tilePx + 6,
    hall.y1 * tilePx + 6,
    (hall.x2 - hall.x1 + 1) * tilePx - 12,
    (hall.y2 - hall.y1 + 1) * tilePx - 12
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createWoodTableTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(4242);

  ctx.fillStyle = '#312014';
  ctx.fillRect(0, 0, 512, 512);

  // Plank stripes
  for (let p = 0; p < 8; p++) {
    const y = p * 64;
    ctx.fillStyle = p % 2 === 0 ? '#362316' : '#2d1c11';
    ctx.fillRect(0, y, 512, 62);
    ctx.fillStyle = '#190f09';
    ctx.fillRect(0, y + 62, 512, 2);

    // Wood grain lines
    for (let g = 0; g < 22; g++) {
      ctx.strokeStyle =
        rand() > 0.5 ? 'rgba(20, 10, 4, 0.25)' : 'rgba(95, 62, 35, 0.14)';
      ctx.lineWidth = 1 + rand() * 1.5;
      ctx.beginPath();
      const gy = y + 4 + rand() * 54;
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        170,
        gy + (rand() - 0.5) * 8,
        340,
        gy + (rand() - 0.5) * 8,
        512,
        gy
      );
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
