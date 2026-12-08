import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createTerrazzoFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#EFEFE9';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle tile grout grid (2x2 tiles per repeat)
  ctx.strokeStyle = 'rgba(130, 145, 134, 0.25)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 253, 253);
  ctx.strokeRect(257.5, 1.5, 253, 253);
  ctx.strokeRect(1.5, 257.5, 253, 253);
  ctx.strokeRect(257.5, 257.5, 253, 253);

  // Subtle terrazzo mineral speckles
  const colors = ['#D7DDD5', '#C2CEC0', '#E2E8E0', '#B6C4B8', '#DCE4DC'];
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1.2 + rand() * 3.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 5, 6);
}

export function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  ctx.fillStyle = '#CFD6CF';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(85, 95, 88, 0.35)';
  ctx.lineWidth = 4;
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 512; x += 256) {
      const offset = (y / 128) % 2 === 0 ? 0 : 128;
      ctx.strokeRect((x + offset) % 512, y, 256, 128);
    }
  }

  let seed = 91;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(40,48,42,0.08)';
    ctx.fillRect(rand() * 512, rand() * 512, 3, 3);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 5, 4);
}

export function createMarbleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, '#F7F9F7');
  grad.addColorStop(0.5, '#EFF3EF');
  grad.addColorStop(1, '#F6F8F6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle architectural marble veins
  ctx.strokeStyle = 'rgba(130, 148, 136, 0.18)';
  for (let v = 0; v < 14; v++) {
    ctx.lineWidth = 0.8 + (v % 3) * 0.7;
    ctx.beginPath();
    let x = (v * 47) % 512;
    let y = 0;
    ctx.moveTo(x, y);
    for (let s = 1; s <= 8; s++) {
      x += Math.sin(v * 1.7 + s * 0.9) * 28 + 14;
      y = s * 32;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 2, 1);
}

export function createWarmOakTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#C79F70');
  grad.addColorStop(0.5, '#BC9261');
  grad.addColorStop(1, '#AE8454');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  for (let i = 0; i < 65; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(105, 68, 32, 0.14)' : 'rgba(245, 222, 190, 0.12)';
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y = (i / 65) * 256;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + Math.sin(i) * 5, 340, y - Math.cos(i) * 5, 512, y);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 2, 1);
}

export function createExteriorFasciaTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 220);
  // Deep Fern Green architectural panel
  const grad = ctx.createLinearGradient(0, 0, 1024, 220);
  grad.addColorStop(0, '#2B4524');
  grad.addColorStop(0.5, '#3A5E31');
  grad.addColorStop(1, '#263D20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 220);

  // Azure Blue lower illuminated bar
  ctx.fillStyle = '#007FFF';
  ctx.fillRect(0, 206, 1024, 14);

  // Medical Cross emblem box
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(176, 48, 106, 106, 18);
  ctx.fill();

  ctx.fillStyle = '#4F7942';
  ctx.fillRect(216, 68, 26, 66);
  ctx.fillRect(196, 88, 66, 26);

  ctx.fillStyle = '#007FFF';
  ctx.beginPath();
  ctx.arc(229, 101, 9, 0, Math.PI * 2);
  ctx.fill();

  // Brand Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 84px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('DAWAI', 316, 94);

  // Tagline
  ctx.fillStyle = '#D3EAD0';
  ctx.font = '600 22px "Public Sans", system-ui, sans-serif';
  ctx.fillText('PREDICT  ·  PREVENT  ·  PROTECT', 320, 152);

  // Right clinical identifier
  ctx.fillStyle = '#99C8FF';
  ctx.font = '600 18px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('24/7 SMART PHARMACY', 956, 106);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createShutterBrandingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 768);

  // Brushed galvanized light steel slats base
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 768);
  baseGrad.addColorStop(0, '#D4DDD6');
  baseGrad.addColorStop(0.5, '#C4CFC6');
  baseGrad.addColorStop(1, '#B8C4BA');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 1024, 768);

  // Horizontal shutter slat shadows & specular ribs
  const slatCount = 18;
  const slatH = 768 / slatCount;
  for (let i = 0; i < slatCount; i++) {
    const y = i * slatH;
    const g = ctx.createLinearGradient(0, y, 0, y + slatH);
    g.addColorStop(0, 'rgba(255,255,255,0.42)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.75, 'rgba(0,0,0,0.08)');
    g.addColorStop(1, 'rgba(20,30,22,0.34)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 1024, slatH);
  }

  // Painted DAWAI branding plaque centered on shutter
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.roundRect(220, 240, 584, 240, 16);
  ctx.fill();

  ctx.strokeStyle = '#4F7942';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Cross icon
  ctx.fillStyle = '#4F7942';
  ctx.beginPath();
  ctx.roundRect(272, 286, 78, 78, 14);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(302, 300, 18, 50);
  ctx.fillRect(286, 316, 50, 18);

  ctx.fillStyle = '#007FFF';
  ctx.beginPath();
  ctx.arc(311, 325, 6.5, 0, Math.PI * 2);
  ctx.fill();

  // DAWAI Wordmark
  ctx.fillStyle = '#171717';
  ctx.font = '800 84px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('DAWAI', 378, 328);

  // Accent bar
  const barGrad = ctx.createLinearGradient(272, 386, 750, 386);
  barGrad.addColorStop(0, '#4F7942');
  barGrad.addColorStop(1, '#007FFF');
  ctx.fillStyle = barGrad;
  ctx.fillRect(272, 386, 480, 4);

  // Tagline
  ctx.fillStyle = '#4F7942';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PREDICT.  PREVENT.  PROTECT.', 512, 434);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createInteriorWallSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 320);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 1024, 320);

  // Subtle architectural border
  ctx.strokeStyle = 'rgba(79, 121, 66, 0.25)';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 1000, 296);

  // Cross icon
  ctx.fillStyle = '#4F7942';
  ctx.beginPath();
  ctx.roundRect(184, 72, 112, 112, 20);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(226, 94, 28, 68);
  ctx.fillRect(206, 114, 68, 28);

  ctx.fillStyle = '#007FFF';
  ctx.beginPath();
  ctx.arc(240, 128, 9.5, 0, Math.PI * 2);
  ctx.fill();

  // Brand title
  ctx.fillStyle = '#171717';
  ctx.font = '800 102px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('DAWAI', 330, 128);

  // Subtitle
  ctx.fillStyle = '#4F7942';
  ctx.font = '700 28px "Public Sans", system-ui, sans-serif';
  ctx.fillText('PREDICT  ·  PREVENT  ·  PROTECT', 236, 242);

  // Azure line
  ctx.fillStyle = '#007FFF';
  ctx.fillRect(236, 202, 550, 4);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export function createCounterBadgeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 128);
  ctx.fillStyle = '#172318';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#4F7942';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = '#4F7942';
  ctx.beginPath();
  ctx.roundRect(36, 30, 68, 68, 12);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(62, 42, 16, 44);
  ctx.fillRect(48, 56, 44, 16);

  ctx.fillStyle = '#007FFF';
  ctx.beginPath();
  ctx.arc(70, 64, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('DAWAI', 124, 54);

  ctx.fillStyle = '#8BC4FF';
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText('SUPPLY INTELLIGENCE DESK', 126, 90);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

export interface AnimatedTelemetryScreen {
  texture: THREE.CanvasTexture;
  update: (time: number, powerLevel: number) => void;
  dispose: () => void;
}

/**
 * Dynamic live-animated 3D pharmacy wall telemetry display showing healthcare supply
 * demand waves, FEFO shelf-life bars, and network health graphs.
 */
export function createAnimatedTelemetryScreen(
  variant: 'left' | 'right',
  maxAnisotropy: number
): AnimatedTelemetryScreen {
  const [canvas, ctx] = createCanvas(512, 320);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const update = (time: number, powerLevel: number) => {
    ctx.fillStyle = '#0B1310';
    ctx.fillRect(0, 0, 512, 320);

    if (powerLevel <= 0.02) {
      texture.needsUpdate = true;
      return;
    }

    ctx.save();
    ctx.globalAlpha = Math.min(1, powerLevel);

    // Subtle dark clinical grid
    ctx.strokeStyle = 'rgba(79, 121, 66, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 512; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 320);
      ctx.stroke();
    }
    for (let y = 0; y <= 320; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }

    // Header band
    ctx.fillStyle = '#132119';
    ctx.fillRect(0, 0, 512, 48);
    ctx.fillStyle = variant === 'left' ? '#4F7942' : '#007FFF';
    ctx.fillRect(0, 46, 512, 3);

    ctx.fillStyle = '#E8F3E6';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      variant === 'left' ? 'DAWAI · DEMAND FORECAST' : 'DAWAI · FEFO EXPIRY MONITOR',
      20,
      25
    );

    if (variant === 'left') {
      // Smoothly scrolling dual-curve healthcare supply forecast waveform
      ctx.strokeStyle = '#007FFF';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let x = 20; x <= 492; x += 6) {
        const t = x * 0.022 - time * 1.6;
        const y = 148 + Math.sin(t) * 28 + Math.cos(t * 2.1) * 14;
        if (x === 20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = '#6DB25C';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 20; x <= 492; x += 6) {
        const t = x * 0.018 - time * 1.1 + 1.2;
        const y = 172 + Math.cos(t) * 22 + Math.sin(t * 1.7) * 10;
        if (x === 20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Animated stock index bars at bottom
      for (let i = 0; i < 8; i++) {
        const bx = 28 + i * 58;
        const h = 24 + Math.sin(time * 1.4 + i * 0.85) * 16 + 18;
        ctx.fillStyle = i % 3 === 0 ? '#007FFF' : '#4F7942';
        ctx.fillRect(bx, 294 - h, 36, h);
      }
    } else {
      // FEFO Batch Shelf-Life Horizontal Bars + Scanning Highlight
      const labels = ['AMX-500', 'INS-100', 'AZI-250', 'CEF-1G', 'EPI-1MG'];
      labels.forEach((lbl, idx) => {
        const y = 78 + idx * 44;
        ctx.fillStyle = '#B8CEB6';
        ctx.font = '600 15px "IBM Plex Mono", monospace';
        ctx.fillText(lbl, 22, y + 12);

        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(114, y, 366, 22);

        const pct = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(time * 0.9 + idx * 1.1));
        ctx.fillStyle = idx === 0 ? '#007FFF' : '#4F7942';
        ctx.fillRect(114, y, 366 * pct, 22);
      });
    }

    // Subtle vertical scan sheen
    const scanX = ((time * 90) % 620) - 60;
    const scanGrad = ctx.createLinearGradient(scanX, 0, scanX + 70, 0);
    scanGrad.addColorStop(0, 'rgba(0,127,255,0)');
    scanGrad.addColorStop(0.5, 'rgba(0,127,255,0.12)');
    scanGrad.addColorStop(1, 'rgba(0,127,255,0)');
    ctx.fillStyle = scanGrad;
    ctx.fillRect(scanX, 48, 70, 272);

    ctx.restore();
    texture.needsUpdate = true;
  };

  update(0, 0);

  return {
    texture,
    update,
    dispose: () => texture.dispose(),
  };
}

export function createSoftGlowSpriteTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.35, 'rgba(180,225,255,0.45)');
  grad.addColorStop(1, 'rgba(79,121,66,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10,16,12,0.52)');
  grad.addColorStop(0.55, 'rgba(10,16,12,0.22)');
  grad.addColorStop(1, 'rgba(10,16,12,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}
