/**
 * Shared realism passes for costume compositing:
 * - Per-piece cylindrical shading + specular so armor plates read as 3D metal/cloth
 * - Ambient-occlusion contact shadows at joints and under the head
 * - Soft-light fusion of the camera frame's own lighting into the suit pixels
 */

const shadedCache = new Map<string, HTMLCanvasElement>();
const idMap = new WeakMap<object, number>();
let nextId = 1;

function idOf(src: object): number {
  let id = idMap.get(src);
  if (!id) {
    id = nextId++;
    idMap.set(src, id);
  }
  return id;
}

/**
 * Returns a shaded copy of a costume sprite: darkened edges (cylindrical falloff),
 * a specular band biased toward the room's key light, and vertical end shading.
 * Results are cached per sprite + light bucket so live frames stay cheap.
 */
export function getShadedPiece(
  sprite: HTMLImageElement | HTMLCanvasElement,
  lightBiasX: number,
  metallic: boolean,
  edgeStrength = 1,
): CanvasImageSource {
  if (typeof document === 'undefined') return sprite;
  const img = sprite as HTMLImageElement;
  const w = img.naturalWidth || sprite.width;
  const h = img.naturalHeight || sprite.height;
  if (!w || !h) return sprite;

  const bucket = Math.round(lightBiasX * 4);
  const key = `${idOf(sprite)}_${bucket}_${metallic ? 1 : 0}`;
  const cached = shadedCache.get(key);
  if (cached) return cached;

  const scale = Math.min(1, 480 / Math.max(w, h));
  const cw = Math.max(2, Math.round(w * scale));
  const ch = Math.max(2, Math.round(h * scale));
  const cvs = document.createElement('canvas');
  cvs.width = cw;
  cvs.height = ch;
  const p = cvs.getContext('2d');
  if (!p) return sprite;
  p.drawImage(sprite, 0, 0, cw, ch);

  const lit = bucket < 0 ? 0.3 : 0.7;
  p.save();
  p.globalCompositeOperation = 'source-atop';

  // Cylindrical falloff: dark rounded edges, lit center.
  const g = p.createLinearGradient(0, 0, cw, 0);
  g.addColorStop(0, metallic ? `rgba(2, 6, 10, ${0.5 * edgeStrength})` : `rgba(0, 0, 0, ${0.42 * edgeStrength})`);
  g.addColorStop(lit, 'rgba(255, 255, 255, 0.12)');
  g.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, metallic ? `rgba(2, 6, 10, ${0.55 * edgeStrength})` : `rgba(0, 0, 0, ${0.46 * edgeStrength})`);
  p.fillStyle = g;
  p.fillRect(0, 0, cw, ch);

  // Specular key-light band on the lit side.
  const sb = bucket < 0 ? 0.24 : 0.76;
  const s = p.createLinearGradient(0, 0, cw, 0);
  s.addColorStop(Math.max(0, sb - 0.1), 'rgba(255, 255, 255, 0)');
  s.addColorStop(sb, metallic ? 'rgba(255, 252, 240, 0.22)' : 'rgba(255, 252, 240, 0.14)');
  s.addColorStop(Math.min(1, sb + 0.1), 'rgba(255, 255, 255, 0)');
  p.fillStyle = s;
  p.fillRect(0, 0, cw, ch);

  // Ends of each plate fall into shadow (joint crevice feel).
  const v = p.createLinearGradient(0, 0, 0, ch);
  v.addColorStop(0, 'rgba(0, 0, 0, 0.24)');
  v.addColorStop(0.28, 'rgba(0, 0, 0, 0)');
  v.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
  v.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  p.fillStyle = v;
  p.fillRect(0, 0, cw, ch);

  p.restore();
  shadedCache.set(key, cvs);
  return cvs;
}

/** Soft anatomical crevice shadows where armor plates meet (no circular dots/blobs). */
export function drawJointAO(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number; r: number; angle?: number }>,
  strength = 0.34,
) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  pts.forEach(({ x, y, r, angle = 0 }) => {
    if (r <= 1) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const hw = r * 1.15;
    const hh = r * 0.42;
    const g = ctx.createLinearGradient(0, -hh, 0, hh);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(0.5, `rgba(0, 0, 0, ${strength})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(-hw * 0.55, -hh);
    ctx.lineTo(hw * 0.55, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(hw * 0.55, hh);
    ctx.lineTo(-hw * 0.55, hh);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}

/**
 * Blends the blurred camera frame over the finished suit with soft-light so the
 * room's real light and shadow land on the armor, then masks back to suit pixels.
 */
export function fuseRoomLighting(
  target: CanvasRenderingContext2D,
  scratch: HTMLCanvasElement,
  lowFreq: HTMLCanvasElement,
  w: number,
  h: number,
  alpha = 0.34,
) {
  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w;
    scratch.height = h;
  }
  const s = scratch.getContext('2d');
  if (!s) return;
  s.clearRect(0, 0, w, h);
  s.globalCompositeOperation = 'source-over';
  s.globalAlpha = 1;
  s.drawImage(target.canvas, 0, 0);
  s.globalCompositeOperation = 'soft-light';
  s.globalAlpha = alpha;
  s.drawImage(lowFreq, 0, 0, w, h);
  s.globalCompositeOperation = 'destination-in';
  s.globalAlpha = 1;
  s.drawImage(target.canvas, 0, 0);
  s.globalCompositeOperation = 'source-over';
  target.drawImage(scratch, 0, 0);
}
