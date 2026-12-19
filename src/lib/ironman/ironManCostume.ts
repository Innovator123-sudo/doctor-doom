/**
 * Iron Man Mark LXXXV photoreal anatomical armor loader.
 *
 * Loads 2x-supersampled 3D PBR normal-mapped crimson/gold titanium armor PNGs
 * crafted with pure anatomical body silhouettes (ZERO circles, ear discs,
 * round arc-reactors, or round joint caps).
 *
 * Includes a lightweight zero-circle angular fallback forge so the suit is
 * immediately usable even while network PNGs finish preloading.
 */

export interface IronManSuit {
  helmetFront: CanvasImageSource;
  helmetSide: CanvasImageSource;
  helmetBack: CanvasImageSource;
  torsoFront: CanvasImageSource;
  torsoSide: CanvasImageSource;
  torsoBack: CanvasImageSource;
  shoulder: CanvasImageSource;
  armUpper: CanvasImageSource;
  forearm: CanvasImageSource;
  pelvis: CanvasImageSource;
  thigh: CanvasImageSource;
  shinBoot: CanvasImageSource;
}

let cachedPbrSuit: IronManSuit | null = null;
let pbrLoadPromise: Promise<IronManSuit> | null = null;
let cachedFallbackSuit: IronManSuit | null = null;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load Iron Man asset: ${src}`));
    img.src = src;
  });
}

/** Preloads (and caches) photorealistic PBR Iron Man armor PNG layers. */
export function loadIronManAssets(): Promise<IronManSuit> {
  if (cachedPbrSuit) return Promise.resolve(cachedPbrSuit);
  if (pbrLoadPromise) return pbrLoadPromise;

  pbrLoadPromise = Promise.all([
    loadImage('/ironman/helmet-front.png'),
    loadImage('/ironman/helmet-side.png'),
    loadImage('/ironman/helmet-back.png'),
    loadImage('/ironman/torso-front.png'),
    loadImage('/ironman/torso-side.png'),
    loadImage('/ironman/torso-back.png'),
    loadImage('/ironman/shoulder.png'),
    loadImage('/ironman/arm-upper.png'),
    loadImage('/ironman/forearm.png'),
    loadImage('/ironman/pelvis.png'),
    loadImage('/ironman/thigh.png'),
    loadImage('/ironman/shin-boot.png'),
  ])
    .then(
      ([
        helmetFront,
        helmetSide,
        helmetBack,
        torsoFront,
        torsoSide,
        torsoBack,
        shoulder,
        armUpper,
        forearm,
        pelvis,
        thigh,
        shinBoot,
      ]) => {
        cachedPbrSuit = {
          helmetFront,
          helmetSide,
          helmetBack,
          torsoFront,
          torsoSide,
          torsoBack,
          shoulder,
          armUpper,
          forearm,
          pelvis,
          thigh,
          shinBoot,
        };
        return cachedPbrSuit;
      },
    )
    .catch((err) => {
      pbrLoadPromise = null;
      throw err;
    });

  return pbrLoadPromise;
}

export function getLoadedIronManAssets(): IronManSuit | null {
  return cachedPbrSuit;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for Iron Man fallback.');
  return [c, ctx];
}

function drawAngularPlate(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fill: string | CanvasGradient,
  stroke = 'rgba(255,214,148,0.35)',
) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function metalGrad(ctx: CanvasRenderingContext2D, w: number, h: number, kind: 'red' | 'gold' | 'dark') {
  const g = ctx.createLinearGradient(0, 0, w, h);
  if (kind === 'red') {
    g.addColorStop(0, '#c42428');
    g.addColorStop(0.45, '#8c1218');
    g.addColorStop(1, '#340509');
  } else if (kind === 'gold') {
    g.addColorStop(0, '#ebd088');
    g.addColorStop(0.5, '#b6873b');
    g.addColorStop(1, '#4d320d');
  } else {
    g.addColorStop(0, '#3a424a');
    g.addColorStop(1, '#101418');
  }
  return g;
}

/** Lightweight zero-circle angular fallback used only before PBR PNGs resolve. */
export function forgeIronManSuit(): IronManSuit {
  if (cachedPbrSuit) return cachedPbrSuit;
  if (cachedFallbackSuit) return cachedFallbackSuit;

  const makeHelmet = (mode: 'front' | 'side' | 'back') => {
    const [c, ctx] = makeCanvas(440, 520);
    const r = metalGrad(ctx, 440, 520, 'red');
    const g = metalGrad(ctx, 440, 520, 'gold');
    drawAngularPlate(
      ctx,
      [
        [220, 32],
        [330, 86],
        [360, 210],
        [324, 340],
        [258, 412],
        [182, 412],
        [116, 340],
        [80, 210],
        [110, 86],
      ],
      r,
    );
    if (mode !== 'back') {
      drawAngularPlate(
        ctx,
        [
          [220, 74],
          [300, 128],
          [308, 224],
          [270, 346],
          [220, 382],
          [170, 346],
          [132, 224],
          [140, 128],
        ],
        g,
      );
      drawAngularPlate(
        ctx,
        [
          [144, 206],
          [202, 200],
          [204, 220],
          [148, 228],
        ],
        '#d9f8ff',
        '#ffffff',
      );
      if (mode === 'front') {
        drawAngularPlate(
          ctx,
          [
            [296, 206],
            [238, 200],
            [236, 220],
            [292, 228],
          ],
          '#d9f8ff',
          '#ffffff',
        );
      }
    }
    return c;
  };

  const makeTorso = (front: boolean) => {
    const [c, ctx] = makeCanvas(560, 640);
    const r = metalGrad(ctx, 560, 640, 'red');
    const g = metalGrad(ctx, 560, 640, 'gold');
    drawAngularPlate(
      ctx,
      [
        [210, 26],
        [350, 26],
        [520, 118],
        [496, 268],
        [422, 442],
        [430, 594],
        [130, 594],
        [138, 442],
        [64, 268],
        [40, 118],
      ],
      r,
    );
    if (front) {
      drawAngularPlate(
        ctx,
        [
          [280, 174],
          [344, 194],
          [332, 286],
          [280, 326],
          [228, 286],
          [216, 194],
        ],
        '#dcf9ff',
        '#9deeff',
      );
      drawAngularPlate(
        ctx,
        [
          [160, 344],
          [220, 322],
          [212, 488],
          [156, 496],
        ],
        g,
      );
      drawAngularPlate(
        ctx,
        [
          [400, 344],
          [340, 322],
          [348, 488],
          [404, 496],
        ],
        g,
      );
    }
    return c;
  };

  const makeLimb = (w: number, h: number, goldTrim: boolean) => {
    const [c, ctx] = makeCanvas(w, h);
    drawAngularPlate(
      ctx,
      [
        [w * 0.16, 10],
        [w * 0.84, 10],
        [w * 0.92, h * 0.4],
        [w * 0.78, h - 14],
        [w * 0.22, h - 14],
        [w * 0.08, h * 0.4],
      ],
      metalGrad(ctx, w, h, 'red'),
    );
    if (goldTrim) {
      drawAngularPlate(
        ctx,
        [
          [w * 0.22, h * 0.2],
          [w * 0.46, h * 0.2],
          [w * 0.44, h * 0.68],
          [w * 0.24, h * 0.68],
        ],
        metalGrad(ctx, w, h, 'gold'),
      );
    }
    return c;
  };

  const [pelvis, pCtx] = makeCanvas(380, 200);
  drawAngularPlate(
    pCtx,
    [
      [18, 22],
      [362, 22],
      [338, 128],
      [230, 96],
      [212, 186],
      [168, 186],
      [150, 96],
      [42, 128],
    ],
    metalGrad(pCtx, 380, 200, 'gold'),
  );

  cachedFallbackSuit = {
    helmetFront: makeHelmet('front'),
    helmetSide: makeHelmet('side'),
    helmetBack: makeHelmet('back'),
    torsoFront: makeTorso(true),
    torsoSide: makeTorso(true),
    torsoBack: makeTorso(false),
    shoulder: makeLimb(240, 240, true),
    armUpper: makeLimb(190, 300, true),
    forearm: makeLimb(190, 390, true),
    pelvis,
    thigh: makeLimb(220, 340, true),
    shinBoot: makeLimb(210, 460, true),
  };
  return cachedFallbackSuit;
}

export function preloadIronManSuit() {
  void loadIronManAssets().catch(() => {});
}
