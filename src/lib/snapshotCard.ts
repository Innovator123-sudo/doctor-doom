import { GARMENT_BY_ID } from '@/lib/catalog';
import { loadImage } from '@/lib/utils';
import type { ActiveLayer, TryOnMode } from '@/types';

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function fitCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const dw = image.naturalWidth * scale;
  const dh = image.naturalHeight * scale;
  const dx = x + (width - dw) / 2;
  const dy = y + (height - dh) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.drawImage(image, dx, dy, dw, dh);
  ctx.restore();
}

export async function renderSnapshotCard({
  image,
  layers,
  score,
  mode,
  timestamp,
  watermark,
}: {
  image: string;
  layers: ActiveLayer[];
  score: number;
  mode: TryOnMode;
  timestamp: number;
  watermark: boolean;
}): Promise<Blob> {
  if (document.fonts?.ready) await document.fonts.ready;
  const [source] = await Promise.all([loadImage(image)]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1420;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not open a canvas to build your card.');

  // ink backdrop + warm paper
  const backdrop = ctx.createLinearGradient(0, 0, 1080, 1420);
  backdrop.addColorStop(0, '#17111F');
  backdrop.addColorStop(1, '#0C0911');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, 1080, 1420);

  ctx.shadowColor = 'rgba(0,0,0,.5)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 30;
  ctx.fillStyle = '#F7F4EF';
  roundedRect(ctx, 58, 48, 964, 1320, 6);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.save();
  roundedRect(ctx, 78, 68, 924, 1078, 2);
  ctx.clip();
  fitCover(ctx, source, 78, 68, 924, 1078);
  // subtle cinematic grade and inner line
  const shade = ctx.createLinearGradient(0, 68, 0, 1146);
  shade.addColorStop(0, 'rgba(15,8,20,.18)');
  shade.addColorStop(0.32, 'rgba(15,8,20,0)');
  shade.addColorStop(0.8, 'rgba(15,8,20,0)');
  shade.addColorStop(1, 'rgba(15,8,20,.24)');
  ctx.fillStyle = shade;
  ctx.fillRect(78, 68, 924, 1078);
  ctx.restore();

  ctx.strokeStyle = 'rgba(26,22,37,.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(78.5, 68.5, 923, 1077);

  // little development edge label
  ctx.fillStyle = 'rgba(247,244,239,.92)';
  ctx.font = '500 19px Manrope';
  ctx.letterSpacing = '3px';
  ctx.fillText('SNAPSTYLE', 82, 108);
  ctx.letterSpacing = '0px';
  ctx.font = '400 16px Fraunces';
  ctx.fillStyle = 'rgba(247,244,239,.7)';
  ctx.textAlign = 'right';
  ctx.fillText(mode === 'photoreal' ? 'PHOTOREAL DRAPE' : mode === 'stylized' ? 'STYLIZED DRAPE' : 'SILHOUETTE', 998, 106);
  ctx.textAlign = 'left';

  // footer
  const date = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(timestamp));
  ctx.fillStyle = '#1A1625';
  ctx.font = '400 36px Fraunces';
  ctx.fillText('The look, worn.', 78, 1218);
  ctx.fillStyle = '#6A625B';
  ctx.font = '500 17px Manrope';
  ctx.letterSpacing = '2.5px';
  ctx.fillText(date.toUpperCase(), 80, 1254);
  ctx.letterSpacing = '0px';

  const names = layers
    .filter((layer) => layer.visible)
    .map((layer) => GARMENT_BY_ID.get(layer.garmentId)?.name)
    .filter(Boolean) as string[];
  const chipNames = names.slice(0, 3);
  let chipX = 80;
  const chipY = 1288;
  ctx.font = '500 16px Manrope';
  chipNames.forEach((name, index) => {
    const label = name.length > 26 ? `${name.slice(0, 25)}…` : name;
    const width = ctx.measureText(label).width + 30;
    ctx.fillStyle = index === 0 ? '#1A1625' : 'rgba(26,22,37,.06)';
    roundedRect(ctx, chipX, chipY, width, 36, 18);
    ctx.fill();
    ctx.fillStyle = index === 0 ? '#F7F4EF' : '#554D58';
    ctx.fillText(label, chipX + 15, chipY + 24);
    chipX += width + 8;
  });
  if (names.length > 3) {
    const label = `+${names.length - 3}`;
    const width = ctx.measureText(label).width + 28;
    ctx.fillStyle = 'rgba(26,22,37,.06)';
    roundedRect(ctx, chipX, chipY, width, 36, 18);
    ctx.fill();
    ctx.fillStyle = '#554D58';
    ctx.fillText(label, chipX + 14, chipY + 24);
  }

  // score
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1A1625';
  ctx.font = '400 48px Fraunces';
  ctx.fillText(`${score}`, 990, 1272);
  ctx.font = '500 14px Manrope';
  ctx.fillStyle = '#877C6E';
  ctx.letterSpacing = '2px';
  ctx.fillText('MATCH SCORE', 992, 1298);
  ctx.letterSpacing = '0px';

  if (watermark) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(26,22,37,.35)';
    ctx.font = '500 14px Manrope';
    ctx.letterSpacing = '3px';
    ctx.fillText('STYLED ON SNAPSTYLE', 540, 1342);
  }

  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The card could not be rendered.'))),
      'image/png',
    );
  });
}
