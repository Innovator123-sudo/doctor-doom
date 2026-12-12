import type { Garment } from '@/types';

/* ──────────────────────────────────────────────────────────────────────────
   SNAPSTYLE atelier illustration system
   Every garment is drawn in the same 480 × 820 body coordinate space.
   The same source powers the stage, catalogue cards and the try-on canvas.
   ────────────────────────────────────────────────────────────────────────── */

const GOLD = '#E8C77B';
const STEEL = '#AEB8BE';
const STEEL_LIGHT = '#D6DEE1';
const DARK = '#19151F';
const SKIN = '#B77D60';

function clampChannel(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function shade(hex: string, amount: number) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const value = Number.parseInt(full, 16);
  if (Number.isNaN(value)) return hex;
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  const mixChannel = (channel: number) =>
    amount >= 0
      ? clampChannel(channel + (255 - channel) * (amount / 100))
      : clampChannel(channel * (1 + amount / 100));
  return `#${[mixChannel(r), mixChannel(g), mixChannel(b)]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

export function rgba(hex: string, alpha: number) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const value = Number.parseInt(full, 16);
  if (Number.isNaN(value)) return `rgba(255,255,255,${alpha})`;
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`;
}

function gradient(prefix: string, color: string, options?: { angle?: number; reverse?: boolean }) {
  const id = `${prefix}-fabric`;
  const from = options?.reverse ? shade(color, -38) : shade(color, 32);
  const mid = color;
  const to = options?.reverse ? shade(color, 30) : shade(color, -34);
  return {
    id,
    defs: `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/>
      <stop offset=".43" stop-color="${mid}"/>
      <stop offset=".72" stop-color="${to}"/>
      <stop offset="1" stop-color="${shade(color, weAreLucky(options?.angle) ? 12 : -12)}"/>
    </linearGradient>`,
  };
}

function weAreLucky(angle?: number) {
  return typeof angle === 'number' && angle > 45;
}

function sheen(prefix: string, color: string) {
  return `<linearGradient id="${prefix}-sheen" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="${shade(color, 45)}" stop-opacity="0"/>
    <stop offset=".38" stop-color="${shade(color, 70)}" stop-opacity=".05"/>
    <stop offset=".52" stop-color="#ffffff" stop-opacity=".36"/>
    <stop offset=".68" stop-color="${shade(color, 60)}" stop-opacity=".06"/>
    <stop offset="1" stop-color="${shade(color, 45)}" stop-opacity="0"/>
  </linearGradient>`;
}

function metalGradient(prefix: string) {
  return `<linearGradient id="${prefix}-metal" x1="0" y1="0" x2="1" y2=".3">
    <stop offset="0" stop-color="#7C878E"/>
    <stop offset=".22" stop-color="#E8EEF0"/>
    <stop offset=".45" stop-color="#AAB4BA"/>
    <stop offset=".62" stop-color="#F4F7F8"/>
    <stop offset=".84" stop-color="#8C979E"/>
    <stop offset="1" stop-color="#D2DADF"/>
  </linearGradient>`;
}

function goldGradient(prefix: string) {
  return `<linearGradient id="${prefix}-gold" x1="0" y1="0" x2="1" y2=".4">
    <stop offset="0" stop-color="#8E6D2D"/>
    <stop offset=".24" stop-color="#E8C77B"/>
    <stop offset=".48" stop-color="#FFF4C9"/>
    <stop offset=".72" stop-color="#C6A25A"/>
    <stop offset="1" stop-color="#8F6C30"/>
  </linearGradient>`;
}

function tulle(prefix: string, color: string) {
  return `<pattern id="${prefix}-tulle" width="10" height="10" patternUnits="userSpaceOnUse">
      <path d="M0 5H10M5 0V10" stroke="${shade(color, 48)}" stroke-width=".5" opacity=".38"/>
      <circle cx="5" cy="5" r=".9" fill="${shade(color, 55)}" opacity=".5"/>
    </pattern>`;
}

function sequin(prefix: string, color: string) {
  return `<pattern id="${prefix}-sequin" width="13" height="13" patternUnits="userSpaceOnUse">
    <circle cx="4" cy="4" r="1.6" fill="${shade(color, 42)}" opacity=".5"/>
    <circle cx="10" cy="9" r="1" fill="${shade(color, 62)}" opacity=".35"/>
  </pattern>`;
}

function embroidery(prefix: string, color: string) {
  return `<pattern id="${prefix}-embroidery" width="48" height="48" patternUnits="userSpaceOnUse">
    <path d="M24 4l4 16 16 4-16 4-4 16-4-16-16-4 16-4z" fill="none" stroke="${rgba(shade(color, 50), 0.45)}" stroke-width=".8"/>
    <circle cx="24" cy="24" r="2" fill="${rgba(shade(color, 55), 0.48)}"/>
  </pattern>`;
}

function definition(prefix: string, color: string) {
  const fabric = gradient(prefix, color);
  return `<defs>
    ${fabric.defs}
    ${sheen(prefix, color)}
    ${metalGradient(prefix)}
    ${goldGradient(prefix)}
    ${tulle(prefix, color)}
    ${sequin(prefix, color)}
    ${embroidery(prefix, color)}
    <filter id="${prefix}-shadow" x="-30%" y="-20%" width="160%" height="160%">
      <feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#07050B" flood-opacity=".32"/>
    </filter>
    <clipPath id="${prefix}-torso-clip">
      <path d="M192 224 C214 214 266 214 288 224 L327 250 C334 292 322 338 310 385 L304 470 C270 484 210 484 176 470 L170 385 C158 338 146 292 153 250 Z"/>
    </clipPath>
  </defs>`;
}

const goldButton = (x: number, y: number, r = 5) => `
  <circle cx="${x}" cy="${y}" r="${r}" fill="url(#{{P}}-gold)" stroke="#6E5427" stroke-width="1"/>
  <circle cx="${x - 1}" cy="${y - 1}" r="${r * 0.28}" fill="#FFF7D6" opacity=".8"/>`;

interface ArtContext {
  item: Garment;
  color: string;
  prefix: string;
}

type Renderer = (ctx: ArtContext) => string;

const topBase = (ctx: ArtContext) => {
  const { color, prefix } = ctx;
  return `<path d="M188 226 C208 216 272 216 292 226 L324 250 C333 289 324 337 313 378 L304 464 C269 479 211 479 176 464 L167 378 C156 337 147 289 156 250 Z"
      fill="url(#${prefix}-fabric)" filter="url(#${prefix}-shadow)"/>`;
};

const shirt: Renderer = ({ color, prefix }) => `
  <g>
    <path d="M167 246 C144 257 136 285 128 322 L108 404 C106 419 121 427 132 414 L157 356 L161 470 L319 470 L323 356 L348 414 C359 427 374 419 372 404 L352 322 C344 285 336 257 313 246 L292 224 C274 217 264 230 240 230 C216 230 206 217 188 224 Z"
      fill="url(#${prefix}-fabric)" filter="url(#${prefix}-shadow)"/>
    <path d="M202 224 L240 253 L278 224 L299 234 L280 260 L240 288 L200 260 L181 234 Z" fill="${shade(color, -12)}" opacity=".8"/>
    <path d="M229 275 L246 265 L264 278 L252 291 L233 290 Z" fill="${shade(color, -42)}" opacity=".35"/>
    <path d="M83 388 C100 388 115 399 124 414 L111 421 C101 407 91 400 77 399 Z" fill="${shade(color, -25)}"/>
    <path d="M240 267 V470" stroke="${rgba(shade(color, -46), 0.5)}" stroke-width="1.2"/>
    <g fill="${shade(color, -25)}" stroke="${rgba(shade(color, -55), 0.5)}" stroke-width=".8">
      <circle cx="240" cy="312" r="2.6"/>
      <circle cx="240" cy="354" r="2.6"/>
      <circle cx="240" cy="396" r="2.6"/>
      <circle cx="240" cy="438" r="2.6"/>
    </g>
    <path d="M170 314 C194 326 286 326 310 314" fill="none" stroke="${rgba(shade(color, -35), 0.25)}" stroke-width="1"/>
    <path d="M164 442 C192 454 288 454 316 442" fill="none" stroke="${rgba(shade(color, -38), 0.32)}" stroke-width="1.1"/>
    <path d="M172 255 C185 352 189 410 190 469 M308 255 C295 352 291 410 290 469"
      fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1"/>
    <path d="M124 386 C139 397 149 409 155 424 C145 428 133 425 124 417 Z" fill="${shade(color, -10)}" opacity=".8"/>
    <path d="M356 388 C341 399 331 409 325 424 C335 428 347 425 356 417 Z" fill="${shade(color, -10)}" opacity=".8"/>
  </g>`;

const cami: Renderer = ({ color, prefix }) => `
  <g>
    <path d="M198 224 C209 211 222 207 229 226 L235 260 L245 260 L251 226 C258 207 271 211 282 224"
      fill="none" stroke="${shade(color, 5)}" stroke-width="3.2" stroke-linecap="round" opacity=".96"/>
    <path d="M185 258 C207 247 273 247 295 258 C304 298 301 351 294 386 L285 429 C263 438 217 438 195 429 L186 386 C179 351 176 298 185 258 Z"
      fill="url(#${prefix}-fabric)" filter="url(#${prefix}-shadow)"/>
    <path d="M194 258 C211 274 226 281 240 281 C254 281 269 274 286 258 C277 294 263 311 240 311 C217 311 203 294 194 258 Z" fill="${shade(color, -20)}" opacity=".42"/>
    <path d="M195 267 C216 279 264 279 285 267" fill="none" stroke="#fff" stroke-opacity=".32" stroke-width="1.2"/>
    <path d="M197 409 C218 422 262 422 283 409" fill="none" stroke="${rgba(shade(color, -32), 0.3)}" stroke-width="1"/>
    <path d="M196 266 L191 432 M285 266 L289 432" fill="none" stroke="#fff" stroke-opacity=".15"/>
    <path d="M192 285 C211 299 225 349 207 391" fill="none" stroke="${shade(color, 35)}" stroke-opacity=".17" stroke-width="6"/>
    <path d="M198 430 Q240 444 282 430" fill="none" stroke="${shade(color, 42)}" stroke-opacity=".36"/>
  </g>`;

const mesh: Renderer = ({ color, prefix }) => `
  <g opacity=".92">
    <path d="M189 220 C167 231 154 255 145 293 L126 384 C123 402 142 407 149 390 L171 323 L157 474 C201 490 279 490 323 474 L309 323 L331 390 C338 407 357 402 354 384 L335 293 C326 255 313 231 291 220 C240 233 240 233 189 220 Z"
      fill="url(#${prefix}-tulle)" stroke="${shade(color, 22)}" stroke-width=".8" filter="url(#${prefix}-shadow)"/>
    <path d="M190 222 C215 239 265 239 290 222 L305 238 L240 283 L175 238 Z" fill="${shade(color, -28)}" opacity=".7"/>
    <path d="M173 239 C146 309 142 390 156 474 M307 239 C334 309 338 390 324 474"
      fill="none" stroke="${rgba(shade(color, 34), 0.55)}" stroke-width=".8"/>
    <path d="M167 314 C200 326 280 326 313 314 M163 390 C200 401 280 401 317 390 M161 446 C205 458 275 458 319 446"
      fill="none" stroke="${rgba(shade(color, 38), 0.3)}" stroke-width=".7"/>
    <g fill="${rgba(shade(color, 54), 0.45)}">
      <circle cx="195" cy="342" r="1.2"/><circle cx="216" cy="373" r=".8"/><circle cx="286" cy="352" r="1"/>
      <circle cx="255" cy="410" r=".9"/><circle cx="221" cy="423" r=".7"/><circle cx="311" cy="303" r=".7"/>
    </g>
  </g>`;

const tunic: Renderer = ({ color, prefix }) => `
  <g>
    <path d="M184 228 L159 245 L133 270 L145 318 L167 345 L171 479 C209 496 271 496 309 479 L313 345 L335 318 L347 270 L321 245 L296 228 L272 237 L241 279 L208 237 Z"
      fill="url(#${prefix}-fabric)" filter="url(#${prefix}-shadow)"/>
    <path d="M184 228 L241 279 L208 237 Z" fill="${shade(color, -22)}"/>
    <path d="M296 228 L241 279 L272 237 Z" fill="${shade(color, -18)}"/>
    <path d="M148 266 L181 248 L199 270 L167 294 Z M332 266 L299 248 L281 270 L313 294 Z" fill="${shade(color, 12)}" opacity=".82"/>
    <path d="M159 406 L321 406 L324 436 L155 436 Z" fill="#593A2A"/>
    <path d="M159 414 L321 414 L320 421 L158 421 Z" fill="#8E6A4A" opacity=".45"/>
    <rect x="211" y="399" width="58" height="44" rx="4" fill="none" stroke="url(#${prefix}-gold)" stroke-width="4"/>
    <rect x="221" y="409" width="38" height="24" rx="2" fill="${shade(color, -35)}"/>
    <path d="M168 448 L312 448 M172 470 L308 470" stroke="${rgba(shade(color, -45), 0.35)}" stroke-width="1.2"/>
    ${goldButton(181, 269, 8)}
    ${goldButton(299, 269, 8)}
    <path d="M192 303 L240 364 L288 303" fill="none" stroke="${rgba(shade(color, 28), 0.45)}" stroke-width="1.4"/>
    <path d="M170 310 C180 374 179 431 181 474 M310 310 C300 374 301 431 299 474" stroke="${rgba(shade(color, -48), 0.3)}" fill="none"/>
    <path d="M184 244 L196 459" stroke="#fff" stroke-opacity=".12"/>
  </g>`;

const corset: Renderer = ({ color, prefix }) => `
  <g>
    <path d="M180 253 C205 234 275 234 300 253 C310 290 306 350 297 392 L286 441 C260 450 220 450 194 441 L183 392 C174 350 170 290 180 253 Z"
      fill="url(#${prefix}-fabric)" filter="url(#${prefix}-shadow)"/>
    <path d="M183 264 C208 281 272 281 297 264 C295 284 278 302 240 308 C202 302 185 284 183 264 Z" fill="${shade(color, -25)}" opacity=".5"/>
    <path d="M181 254 C200 269 217 276 240 276 C263 276 280 269 299 254" fill="none" stroke="${rgba(shade(color, 45), 0.45)}" stroke-width="1.3"/>
    <g stroke="${rgba(shade(color, -45), 0.4)}" stroke-width="1.2" fill="none">
      <path d="M194 326 L286 326"/><path d="M191 362 L289 362"/><path d="M190 398 L290 398"/>
      <path d="M215 303 C210 356 210 408 216 444"/><path d="M265 303 C270 356 270 408 264 444"/>
    </g>
    <g fill="url(#${prefix}-gold)">
      <circle cx="194" cy="326" r="1.8"/><circle cx="286" cy="326" r="1.8"/>
      <circle cx="191" cy="362" r="1.8"/><circle cx="289" cy="362" r="1.8"/>
      <circle cx="190" cy="398" r="1.8"/><circle cx="290" cy="398" r="1.8"/>
    </g>
    <path d="M202 260 C194 319 196 382 205 430" stroke="#fff" stroke-opacity=".2" stroke-width="1.3"/>
    <path d="M199 264 C220 250 260 250 281 264" fill="none" stroke="${rgba(shade(color, 38), 0.25)}" stroke-width="8"/>
    <path d="M240 438 L240 450" stroke="${rgba(shade(color, -45), 0.45)}" stroke-width="2"/>
  </g>`;

const trousers: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M170 438 L310 438 L315 472 L304 503 L297 773 L249 773 L246 555 L236 555 L230 773 L180 773 L166 503 L165 472 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M168 452 L312 452 L313 469 L166 469 Z" fill="${shade(color, -24)}"/>
    <path d="M166 465 C200 474 280 474 314 465" fill="none" stroke="${rgba(shade(color, 25), 0.3)}" stroke-width="1"/>
    <path d="M240 476 L242 531 L236 553 M196 480 C192 566 190 673 188 770 M284 480 C288 566 290 673 292 770"
      fill="none" stroke="${rgba(shade(color, -45), 0.34)}" stroke-width="1.2"/>
    <path d="M171 468 C160 565 160 693 166 758 M309 468 C318 565 320 693 314 758" fill="none" stroke="${rgba(shade(color, 38), 0.16)}" stroke-width="7"/>
    <path d="M186 746 L228 746 M253 746 L294 746" stroke="${rgba(shade(color, -45), 0.3)}" stroke-width="1"/>
    <rect x="220" y="492" width="13" height="2.5" rx="1" fill="${rgba(shade(color, 48), 0.35)}"/>
  </g>`;

const wideLeg: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M164 438 L314 438 L324 472 L341 773 L266 773 L248 557 L231 557 L213 773 L138 773 L155 472 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M164 450 L316 450 L317 469 L162 469 Z" fill="${shade(color, -28)}"/>
    <path d="M169 462 C205 473 275 473 313 462" stroke="${rgba(shade(color, 58), 0.5)}" stroke-width="1.2" fill="none"/>
    <g stroke="${rgba(shade(color, 54), 0.5)}" fill="none" stroke-width="1">
      <path d="M158 481 C151 606 146 701 143 764"/>
      <path d="M318 481 C327 606 332 701 338 764"/>
      <path d="M184 504 L213 504 M297 504 L323 504"/>
      <path d="M176 586 L204 586 M306 584 L329 584"/>
      <path d="M169 673 L200 673 M313 673 L333 673"/>
    </g>
    <path d="M243 470 L245 545 L235 558 M177 515 C197 497 218 504 222 538 M303 515 C283 497 262 504 258 538" fill="none" stroke="${rgba(shade(color, -30), 0.35)}" stroke-width="1.1"/>
    <path d="M175 749 L219 762 M305 749 L262 762" stroke="${rgba(shade(color, -35), 0.3)}" stroke-width="2"/>
    <path d="M176 475 C170 605 164 709 160 766" stroke="#fff" stroke-opacity=".12" stroke-width="5"/>
  </g>`;

const satinSkirt: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M173 438 L307 438 L321 476 C347 522 357 573 353 637 C340 659 316 673 287 679 C259 684 229 683 202 675 C171 666 146 653 130 637 C130 575 143 519 160 476 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M171 451 L309 451 L312 468 L169 468 Z" fill="${shade(color, -22)}"/>
    <path d="M169 455 C205 470 280 470 313 455" fill="none" stroke="${rgba(shade(color, 60), 0.5)}"/>
    <path d="M194 466 C173 531 153 602 136 636 M226 468 C214 548 211 606 208 678 M258 468 C263 547 268 606 273 681 M287 465 C305 529 329 592 347 632"
      fill="none" stroke="${rgba(shade(color, -38), 0.26)}" stroke-width="1.2"/>
    <path d="M326 477 C339 538 347 592 345 634" stroke="#fff" stroke-opacity=".28" stroke-width="6"/>
    <path d="M146 625 C210 663 298 663 346 623" fill="none" stroke="${rgba(shade(color, 48), 0.25)}"/>
  </g>`;

const miniSkirt: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M173 441 L307 441 L335 564 C302 587 176 587 145 564 Z" fill="url(#${prefix}-fabric)"/>
    <path d="M173 451 L307 451 L308 468 L172 468 Z" fill="${shade(color, -25)}"/>
    <path d="M216 469 L207 576 M240 469 L240 584 M264 469 L273 576" stroke="${rgba(shade(color, -42), 0.3)}" fill="none"/>
    <path d="M170 454 C210 469 271 469 311 454" fill="none" stroke="${rgba(shade(color, 48), 0.4)}"/>
    <path d="M157 563 C210 578 274 578 324 563" fill="none" stroke="${rgba(shade(color, -40), 0.22)}"/>
    <path d="M310 457 C321 503 328 539 333 564" stroke="#fff" stroke-opacity=".2" stroke-width="4"/>
  </g>`;

const slip: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M204 225 C209 211 214 208 220 221 L226 251 L254 251 L260 221 C266 208 271 211 276 225"
      fill="none" stroke="${shade(color, 12)}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M186 251 C213 241 267 241 294 251 L302 303 C305 342 297 385 289 422 L305 530 C322 600 333 653 327 694 C278 723 202 723 153 694 C147 650 157 597 175 530 L191 422 C183 385 175 342 178 303 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M186 255 C207 278 273 278 294 255 C288 296 266 314 240 314 C214 314 192 296 186 255 Z" fill="${shade(color, -25)}" opacity=".34"/>
    <path d="M178 312 C195 324 285 324 303 312 M172 430 C211 442 269 442 307 430" fill="none" stroke="${rgba(shade(color, 55), 0.24)}"/>
    <path d="M215 436 C194 510 174 597 161 688 M232 440 C222 531 213 615 208 714 M265 440 C276 534 289 627 300 714 M290 435 C311 515 327 596 337 683"
      fill="none" stroke="${rgba(shade(color, -38), 0.25)}"/>
    <path d="M294 255 C314 380 323 516 326 693" stroke="#fff" stroke-opacity=".2" stroke-width="5"/>
    <path d="M162 691 C211 718 273 719 329 692" fill="none" stroke="${rgba(shade(color, 65), 0.25)}" stroke-width="1.2"/>
  </g>`;

const gown: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M167 258 C186 236 204 230 240 252 C276 230 294 236 313 258 L328 287 C312 311 296 327 279 338 L288 384 L303 491 C323 577 347 652 356 710 C309 738 171 740 119 706 C137 635 153 561 176 489 L194 383 L202 337 C185 326 168 310 152 287 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M180 264 C205 287 275 287 300 264 C293 317 270 338 240 338 C210 338 187 317 180 264 Z" fill="${shade(color, -30)}" opacity=".45"/>
    <path d="M167 336 C199 354 281 354 313 336" fill="none" stroke="${rgba(shade(color, 60), 0.3)}" stroke-width="1.2"/>
    <path d="M202 344 C209 390 209 421 203 455 M278 344 C271 390 271 421 277 455" fill="none" stroke="${rgba(shade(color, -38), 0.35)}"/>
    <path d="M167 360 C204 377 276 377 313 360 M196 425 C213 439 267 439 284 425" fill="none" stroke="${rgba(shade(color, -36), 0.25)}"/>
    <path d="M213 434 C187 524 170 622 152 702 M232 440 C216 549 205 646 200 731 M264 440 C280 546 291 646 294 733 M287 434 C315 525 330 613 344 704"
      fill="none" stroke="${rgba(shade(color, -42), 0.28)}" stroke-width="1.2"/>
    <path d="M279 267 C310 373 332 525 354 709" stroke="#fff" stroke-opacity=".18" stroke-width="8"/>
    <path d="M122 703 C194 737 312 738 352 707" fill="none" stroke="${rgba(shade(color, 50), 0.25)}"/>
    <g fill="${rgba(shade(color, 55), 0.3)}">
      <circle cx="190" cy="502" r="1.4"/><circle cx="225" cy="568" r="1"/><circle cx="302" cy="610" r="1.2"/>
      <circle cx="260" cy="676" r="1"/><circle cx="170" cy="648" r=".8"/>
    </g>
  </g>`;

const biasGown: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M173 235 C198 220 282 220 307 235 C318 254 312 279 295 294 C283 305 265 315 240 330 C215 315 197 305 185 294 C168 279 162 254 173 235 Z"
      fill="${shade(color, 12)}"/>
    <path d="M184 262 C217 282 263 282 296 262" fill="none" stroke="${rgba(shade(color, 55), 0.3)}" stroke-width="1.2"/>
    <path d="M185 290 C211 305 269 305 295 290 L303 346 L288 421 L312 523 C329 600 341 662 337 704 C288 731 192 731 143 704 C139 662 151 600 168 523 L192 421 L177 346 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M183 297 C211 318 269 318 297 297" fill="none" stroke="${rgba(shade(color, 45), 0.35)}" stroke-width="1"/>
    <path d="M175 345 C210 359 270 359 305 345 M166 525 C213 545 267 545 314 525" fill="none" stroke="${rgba(shade(color, -35), 0.25)}"/>
    <path d="M211 356 C189 459 172 580 158 697 M232 360 C221 479 212 596 208 723 M264 360 C277 484 286 604 292 723 M290 355 C313 457 329 573 341 695"
      fill="none" stroke="${rgba(shade(color, -42), 0.25)}" stroke-width="1.2"/>
    <path d="M286 353 C311 462 327 580 338 700" stroke="#fff" stroke-opacity=".32" stroke-width="6"/>
    <path d="M149 697 C205 724 276 725 333 695" fill="none" stroke="${rgba(shade(color, 52), 0.3)}"/>
  </g>`;

const blazer: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M171 238 C153 246 144 273 138 308 L121 397 C118 415 135 423 145 407 L163 350 L158 461 L220 480 L218 296 L200 242 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M309 238 C327 246 336 273 342 308 L359 397 C362 415 345 423 335 407 L317 350 L322 461 L260 480 L262 296 L280 242 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M196 240 L220 295 L240 259 L260 295 L284 240 L300 248 L286 315 L262 363 L240 326 L218 363 L194 315 L180 248 Z"
      fill="${shade(color, -18)}"/>
    <path d="M196 240 L220 295 L218 363 L181 297 Z" fill="${shade(color, 22)}" opacity=".62"/>
    <path d="M284 240 L260 295 L262 363 L299 297 Z" fill="${shade(color, 22)}" opacity=".62"/>
    <path d="M181 297 L218 363 L199 405 L163 350 Z" fill="${rgba(shade(color, -58), 0.85)}" opacity=".56"/>
    <path d="M299 297 L262 363 L281 405 L317 350 Z" fill="${rgba(shade(color, -58), 0.85)}" opacity=".56"/>
    <path d="M181 297 L218 363 L175 326 Z M299 297 L262 363 L305 326 Z" fill="${rgba(shade(color, 50), 0.14)}"/>
    <path d="M146 429 L224 454 M334 429 L256 454" stroke="${rgba(shade(color, 48), 0.23)}" fill="none"/>
    <path d="M139 397 C146 399 153 394 156 386 M341 397 C334 399 327 394 324 386" stroke="${rgba(shade(color, 35), 0.35)}" fill="none"/>
    <circle cx="240" cy="427" r="3" fill="url(#${prefix}-gold)" stroke="#6A5030" stroke-width=".8"/>
    <path d="M185 251 L192 461" stroke="#fff" stroke-opacity=".13"/>
  </g>`;

const capeShape = (color: string, prefix: string) => `
  <path d="M166 218 C143 238 129 275 122 326 L78 694 C73 719 91 731 114 723 L240 681 L366 723 C389 731 407 719 402 694 L358 326 C351 275 337 238 314 218 C300 228 281 236 240 236 C199 236 180 228 166 218 Z"
    fill="url(#${prefix}-fabric)" filter="url(#${prefix}-shadow)"/>
  <path d="M166 218 C188 270 202 340 207 411 L195 703 L129 718 C112 723 100 717 103 702 L145 341 C150 288 155 249 166 218 Z" fill="${shade(color, -28)}" opacity=".62"/>
  <path d="M314 218 C292 270 278 340 273 411 L285 703 L351 718 C368 723 380 717 377 702 L335 341 C330 288 325 249 314 218 Z" fill="${shade(color, -22)}" opacity=".45"/>
  <path d="M192 255 C194 408 189 572 183 712 M219 273 C220 438 217 568 212 708 M261 273 C260 438 263 568 268 708 M288 255 C286 408 291 572 297 712"
    fill="none" stroke="${rgba(shade(color, 48), 0.2)}" stroke-width="1.3"/>`;

const cape: Renderer = ({ color, prefix }) => `
  <g>
    ${capeShape(color, prefix)}
    <path d="M172 226 C194 196 216 176 240 168 C264 176 286 196 308 226 C298 260 282 281 240 290 C198 281 182 260 172 226 Z"
      fill="${rgba(shade(color, -32), 0.92)}" stroke="${rgba(shade(color, 26), 0.4)}"/>
    <path d="M176 224 C197 243 218 255 240 258 C262 255 283 243 304 224" fill="none" stroke="${rgba(shade(color, 48), 0.32)}" stroke-width="1.2"/>
    <circle cx="241" cy="258" r="6.5" fill="url(#${prefix}-gold)" stroke="#6F5224" stroke-width="1"/>
    <path d="M240 264 L240 302" stroke="${GOLD}" stroke-width="1.2"/>
    <path d="M180 238 C195 288 201 356 203 418" stroke="#fff" stroke-opacity=".13" stroke-width="4"/>
    <path d="M301 238 C286 288 280 356 278 418" stroke="#fff" stroke-opacity=".1" stroke-width="2"/>
  </g>`;

const armorCape: Renderer = ({ color, prefix }) => `
  <g>
    ${capeShape(shade(color, -6), prefix)}
    <path d="M164 228 C184 205 207 187 240 181 C273 187 296 205 316 228 C304 265 283 292 240 301 C197 292 176 265 164 228 Z"
      fill="${shade(color, -18)}" stroke="${rgba(shade(color, 28), 0.4)}"/>
    <path d="M170 228 C192 245 215 257 240 260 C265 257 288 245 310 228" fill="none" stroke="${rgba(shade(color, 48), 0.3)}"/>
    <g>
      <circle cx="184" cy="276" r="13" fill="url(#${prefix}-gold)" stroke="#765B29" stroke-width="1.4"/>
      <circle cx="184" cy="276" r="8" fill="${shade(color, -38)}"/>
      <circle cx="181" cy="272" r="2.5" fill="#FFF5CE" opacity=".7"/>
      <circle cx="296" cy="276" r="13" fill="url(#${prefix}-gold)" stroke="#765B29" stroke-width="1.4"/>
      <circle cx="296" cy="276" r="8" fill="${shade(color, -38)}"/>
      <circle cx="293" cy="272" r="2.5" fill="#FFF5CE" opacity=".7"/>
    </g>
    <path d="M172 303 C196 344 202 410 206 488 M308 303 C284 344 278 410 274 488" stroke="${rgba(shade(color, 38), 0.22)}" fill="none"/>
  </g>`;

const heels: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M150 707 C164 696 193 692 211 704 L218 731 C211 750 197 762 178 766 L145 759 C139 749 142 724 150 707 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M150 725 C166 716 196 717 213 729 L211 741 C194 733 170 734 151 743 Z" fill="${shade(color, 24)}" opacity=".55"/>
    <path d="M177 761 L180 783 L187 783 L188 758 Z" fill="${shade(color, -34)}"/>
    <path d="M145 759 C157 771 194 771 208 753" fill="none" stroke="${rgba(shade(color, -45), 0.4)}"/>
    <path d="M212 714 C225 710 239 715 242 728 C244 741 231 751 213 747" fill="none" stroke="${shade(color, -18)}" stroke-width="2.4"/>
    <path d="M246 707 C260 696 289 692 307 704 L314 731 C307 750 293 762 274 766 L241 759 C235 749 238 724 246 707 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M246 725 C262 716 292 717 309 729 L307 741 C290 733 266 734 247 743 Z" fill="${shade(color, 24)}" opacity=".55"/>
    <path d="M273 761 L276 783 L283 783 L284 758 Z" fill="${shade(color, -34)}"/>
    <path d="M241 759 C253 771 290 771 304 753" fill="none" stroke="${rgba(shade(color, -45), 0.4)}"/>
    <path d="M308 714 C321 710 335 715 338 728 C340 741 327 751 309 747" fill="none" stroke="${shade(color, -18)}" stroke-width="2.4"/>
    <path d="M160 711 C169 723 181 730 193 735" fill="none" stroke="#fff" stroke-opacity=".3"/>
    <path d="M256 711 C265 723 277 730 289 735" fill="none" stroke="#fff" stroke-opacity=".3"/>
  </g>`;

const platforms: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M147 681 C157 664 193 660 212 676 L220 736 C218 756 201 770 172 772 L137 762 L133 731 Z" fill="url(#${prefix}-fabric)"/>
    <path d="M135 739 L218 739 L220 762 L136 767 Z" fill="${shade(color, -38)}"/>
    <path d="M140 760 L220 753 L220 776 L140 779 Z" fill="${shade(color, -48)}"/>
    <path d="M151 689 C162 679 191 680 206 691 L211 725 C195 738 164 739 144 730 Z" fill="${shade(color, 16)}" opacity=".38"/>
    <path d="M165 700 L169 733 M192 699 L190 735" stroke="${rgba(shade(color, 45), 0.3)}" stroke-width="1"/>
    <path d="M245 681 C255 664 291 660 310 676 L318 736 C316 756 299 770 270 772 L235 762 L231 731 Z" fill="url(#${prefix}-fabric)"/>
    <path d="M233 739 L316 739 L318 762 L234 767 Z" fill="${shade(color, -38)}"/>
    <path d="M238 760 L318 753 L318 776 L238 779 Z" fill="${shade(color, -48)}"/>
    <path d="M249 689 C260 679 289 680 304 691 L309 725 C293 738 262 739 242 730 Z" fill="${shade(color, 16)}" opacity=".38"/>
    <path d="M263 700 L267 733 M290 699 L288 735" stroke="${rgba(shade(color, 45), 0.3)}" stroke-width="1"/>
    <path d="M146 747 L218 743 M246 747 L318 743" stroke="${rgba(shade(color, 32), 0.35)}" stroke-width="1.2"/>
  </g>`;

const armorBoots: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M178 594 C186 580 225 578 236 594 L236 718 L240 745 C221 758 193 761 166 749 L171 710 L166 635 Z" fill="url(#${prefix}-metal)"/>
    <path d="M151 745 C173 735 220 736 244 751 L247 772 L154 779 C146 766 143 754 151 745 Z" fill="url(#${prefix}-metal)"/>
    <path d="M180 604 L233 604 M175 637 L235 637 M172 672 L236 672 M171 707 L237 707" stroke="${rgba(shade(color, -45), 0.55)}" stroke-width="3"/>
    <path d="M184 587 C193 596 224 598 233 588" fill="none" stroke="#E9EFF1" stroke-opacity=".55" stroke-width="2"/>
    <path d="M245 594 C254 580 291 578 303 594 L309 635 L304 710 L310 749 C282 761 255 758 237 745 L241 718 L237 635 Z" fill="url(#${prefix}-metal)"/>
    <path d="M234 745 C257 736 304 735 326 751 L318 779 L225 772 C225 761 227 752 234 745 Z" fill="url(#${prefix}-metal)"/>
    <path d="M248 604 L301 604 M246 637 L305 637 M243 672 L306 672 M241 707 L306 707" stroke="${rgba(shade(color, -45), 0.55)}" stroke-width="3"/>
    <path d="M246 587 C255 596 292 598 301 588" fill="none" stroke="#E9EFF1" stroke-opacity=".55" stroke-width="2"/>
    <path d="M180 604 C183 656 178 698 171 744 M301 604 C298 656 303 698 309 744" stroke="#fff" stroke-opacity=".28" stroke-width="1.4"/>
    <path d="M151 762 C193 752 232 758 247 770 M225 770 C258 754 296 750 325 762" stroke="${rgba(shade(color, -50), 0.4)}" stroke-width="1.4"/>
  </g>`;

const fascinator: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <ellipse cx="248" cy="86" rx="93" ry="26" transform="rotate(-14 248 86)" fill="url(#${prefix}-fabric)" stroke="${shade(color, 22)}" stroke-width="1"/>
    <ellipse cx="248" cy="82" rx="88" ry="19" transform="rotate(-14 248 82)" fill="${shade(color, 13)}" opacity=".65"/>
    <path d="M261 73 C280 35 313 12 336 20 C312 30 297 55 286 82" fill="${rgba(shade(color, 18), 0.85)}" stroke="${shade(color, 30)}" stroke-width=".6"/>
    <path d="M276 67 C307 41 326 39 340 40 C319 48 304 61 291 81" fill="${rgba(shade(color, 45), 0.5)}"/>
    <path d="M250 62 C270 20 286 6 305 8 C291 20 283 40 276 67" fill="${shade(color, 20)}" opacity=".8"/>
    <path d="M197 96 C213 105 282 105 298 94" fill="none" stroke="${rgba(shade(color, 45), 0.5)}"/>
    <path d="M172 93 C201 113 291 114 314 89" fill="none" stroke="${shade(color, -38)}" stroke-width="1"/>
    <path d="M195 82 C197 64 235 54 250 66 L245 79 C225 70 208 76 207 87 Z" fill="${rgba(shade(color, 42), 0.4)}"/>
    <circle cx="244" cy="87" r="4" fill="url(#${prefix}-gold)"/>
  </g>`;

const helm: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M164 142 C160 105 174 67 202 47 C220 33 260 33 278 47 C306 67 320 105 316 142 L323 195 C306 226 285 245 240 254 C195 245 174 226 157 195 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M170 146 C173 96 193 63 240 52 C287 63 307 96 310 146 L302 192 C282 217 261 232 240 238 C219 232 198 217 178 192 Z"
      fill="${shade(color, -38)}" opacity=".78"/>
    <path d="M193 130 C207 115 225 107 240 107 C255 107 273 115 287 130 L288 192 C280 218 260 234 240 240 C220 234 200 218 192 192 Z"
      fill="url(#${prefix}-metal)" stroke="#43484D" stroke-width="1.5"/>
    <path d="M193 147 L222 143 L226 162 L197 165 Z M258 143 L287 147 L283 165 L254 162 Z" fill="#181A1E"/>
    <path d="M197 152 L220 149 M260 149 L283 152" stroke="#DDE6E8" stroke-opacity=".45" stroke-width="1"/>
    <path d="M240 150 L236 184 L246 188" fill="none" stroke="#656D72" stroke-width="1.5"/>
    <path d="M216 196 L264 196 M222 206 L258 206" stroke="#545B60" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M198 180 L218 186 M282 180 L262 186" stroke="#6C7479" stroke-width="1.5"/>
    <path d="M193 132 C218 118 262 118 287 132" fill="none" stroke="#F4F8F9" stroke-opacity=".4"/>
    <path d="M198 137 C193 171 201 208 219 230 M282 137 C287 171 279 208 261 230" stroke="${rgba(shade(color, -32), 0.4)}" fill="none"/>
    <path d="M177 187 C188 211 207 231 240 244" fill="none" stroke="${rgba(shade(color, 40), 0.2)}"/>
  </g>`;

const collar: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M193 205 C204 261 276 261 287 205" fill="none" stroke="url(#${prefix}-metal)" stroke-width="8" stroke-linecap="round"/>
    <path d="M181 218 C196 288 284 288 299 218" fill="none" stroke="url(#${prefix}-gold)" stroke-width="5" stroke-linecap="round"/>
    <path d="M165 239 C183 322 297 322 315 239" fill="none" stroke="url(#${prefix}-gold)" stroke-width="3" stroke-linecap="round" opacity=".9"/>
    <g fill="url(#${prefix}-gold)" stroke="${shade(color, -38)}" stroke-width=".7">
      <circle cx="240" cy="281" r="8"/><circle cx="204" cy="274" r="5"/><circle cx="276" cy="274" r="5"/>
      <circle cx="181" cy="256" r="4"/><circle cx="299" cy="256" r="4"/>
    </g>
    <circle cx="240" cy="281" r="4.5" fill="${rgba(shade(color, 28), 0.7)}"/>
    <path d="M240 289 L240 310" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M235 309 L245 309 L242 330 L238 330 Z" fill="url(#${prefix}-gold)"/>
  </g>`;

const gloves: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M154 254 C134 287 117 349 107 413 L103 510 C103 526 119 531 127 516 L146 444 L159 469 C165 480 176 477 176 463 L166 394 C178 349 184 300 193 260 Z"
      fill="url(#${prefix}-fabric)" opacity=".97"/>
    <path d="M326 254 C346 287 363 349 373 413 L377 510 C377 526 361 531 353 516 L334 444 L321 469 C315 480 304 477 304 463 L314 394 C302 349 296 300 287 260 Z"
      fill="url(#${prefix}-fabric)" opacity=".97"/>
    <path d="M104 510 C95 518 94 538 102 551 C112 566 128 566 137 552 L139 522 Z" fill="${shade(color, -8)}"/>
    <path d="M376 510 C385 518 386 538 378 551 C368 566 352 566 343 552 L341 522 Z" fill="${shade(color, -8)}"/>
    <path d="M112 432 C121 438 133 438 143 431 M337 432 C347 438 359 438 368 431" fill="none" stroke="${rgba(shade(color, 40), 0.4)}"/>
    <path d="M118 300 C124 352 118 402 108 466 M362 300 C356 352 362 402 372 466" stroke="#fff" stroke-opacity=".2" stroke-width="2"/>
    <path d="M112 509 C120 518 132 519 140 511 M340 509 C348 518 360 519 368 511" fill="none" stroke="${rgba(shade(color, -40), 0.4)}"/>
  </g>`;

const gauntlets: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M153 259 C132 293 119 351 108 414 L104 508 C104 523 119 529 127 515 L146 443 L159 469 C165 480 176 477 176 463 L166 394 C178 349 184 300 192 262 Z"
      fill="${shade(color, -42)}" opacity=".9"/>
    <path d="M327 259 C348 293 361 351 372 414 L376 508 C376 523 361 529 353 515 L334 443 L321 469 C315 480 304 477 304 463 L314 394 C302 349 296 300 288 262 Z"
      fill="${shade(color, -42)}" opacity=".9"/>
    <g>
      <path d="M150 271 C137 300 127 340 120 382 L143 391 L168 290 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1.2"/>
      <path d="M168 296 C160 342 155 384 151 420 L171 429 L190 307 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M164 397 L182 405" stroke="#373F43" stroke-width="4"/>
      <path d="M146 431 L163 441 C153 456 145 479 141 499 L113 500 C120 471 132 447 146 431 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M106 500 C100 514 106 527 118 529 C131 530 138 518 136 504 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M330 271 C343 300 353 340 360 382 L337 391 L312 290 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1.2"/>
      <path d="M312 296 C320 342 325 384 329 420 L309 429 L290 307 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M316 397 L298 405" stroke="#373F43" stroke-width="4"/>
      <path d="M334 431 L317 441 C327 456 335 479 339 499 L367 500 C360 471 348 447 334 431 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M374 500 C380 514 374 527 362 529 C349 530 342 518 344 504 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
    </g>
    <path d="M152 282 L158 287 M328 282 L322 287 M110 515 L118 520 M370 515 L362 520" stroke="#F4F8F9" stroke-opacity=".55" stroke-width="1.3"/>
  </g>`;

const earrings: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M197 161 C193 174 195 184 201 191" fill="none" stroke="url(#${prefix}-gold)" stroke-width="2"/>
    <path d="M283 161 C287 174 285 184 279 191" fill="none" stroke="url(#${prefix}-gold)" stroke-width="2"/>
    <circle cx="201" cy="162" r="4.5" fill="url(#${prefix}-gold)" stroke="#735B2A" stroke-width=".6"/>
    <circle cx="279" cy="162" r="4.5" fill="url(#${prefix}-gold)" stroke="#735B2A" stroke-width=".6"/>
    <path d="M201 191 C193 201 194 214 201 220 C208 214 209 201 201 191 Z" fill="url(#${prefix}-metal)" opacity=".78"/>
    <path d="M279 191 C271 201 272 214 279 220 C286 214 287 201 279 191 Z" fill="url(#${prefix}-metal)" opacity=".78"/>
    <circle cx="201" cy="225" r="6" fill="${rgba(shade(color, 30), 0.9)}" stroke="${shade(color, -25)}"/>
    <circle cx="279" cy="225" r="6" fill="${rgba(shade(color, 30), 0.9)}" stroke="${shade(color, -25)}"/>
    <circle cx="199" cy="223" r="2" fill="#fff" opacity=".55"/>
    <circle cx="277" cy="223" r="2" fill="#fff" opacity=".55"/>
    <path d="M201 182 L201 189 M279 182 L279 189" stroke="#7B5D24" stroke-width="1"/>
  </g>`;

const belt: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M176 382 C201 371 279 371 304 382 L300 438 C270 451 210 451 180 438 Z" fill="url(#${prefix}-fabric)" stroke="${rgba(shade(color, -42), 0.35)}" stroke-width="1"/>
    <path d="M178 393 C208 402 272 402 302 393 M180 426 C211 436 269 436 300 426" fill="none" stroke="${rgba(shade(color, 40), 0.24)}"/>
    <rect x="218" y="381" width="44" height="55" rx="5" fill="none" stroke="url(#${prefix}-gold)" stroke-width="6"/>
    <rect x="230" y="395" width="20" height="26" rx="2" fill="${shade(color, -38)}" stroke="#694F25" stroke-width="1"/>
    <path d="M240 421 L240 436" stroke="url(#${prefix}-gold)" stroke-width="3"/>
  </g>`;

const scarf: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M185 217 C209 233 271 233 295 217 C313 231 312 263 299 278 C277 300 262 323 259 364 L280 470 C256 481 230 462 225 428 L211 337 C197 318 178 301 172 277 C164 253 169 230 185 217 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M190 224 C217 246 263 244 289 223" fill="none" stroke="${rgba(shade(color, 48), 0.42)}" stroke-width="1.2"/>
    <path d="M183 237 C211 263 269 261 298 234 M178 254 C212 280 270 279 304 249" fill="none" stroke="${rgba(shade(color, -40), 0.25)}"/>
    <path d="M248 301 C238 355 233 405 238 459" stroke="${rgba(shade(color, -42), 0.25)}" fill="none"/>
    <path d="M225 457 C233 472 248 480 258 472 M264 467 C254 476 247 474 243 468" fill="none" stroke="${rgba(shade(color, -38), 0.3)}"/>
    <path d="M230 268 C253 281 273 282 296 268" fill="none" stroke="#fff" stroke-opacity=".2"/>
    <g opacity=".5" fill="${rgba(shade(color, 55), 0.5)}">
      <circle cx="210" cy="286" r="1"/><circle cx="274" cy="300" r="1.2"/><circle cx="241" cy="329" r=".8"/>
    </g>
  </g>`;

const underArmor = (color: string, prefix: string) => `
  <g opacity=".95">
    <path d="M186 467 L238 467 L236 718 L240 756 L173 756 L178 694 L173 588 L181 520 Z" fill="url(#${prefix}-metal)"/>
    <path d="M242 467 L294 467 L300 588 L296 694 L305 756 L243 756 L246 714 Z" fill="url(#${prefix}-metal)"/>
    <path d="M180 522 L234 522 M178 566 L232 566 M176 630 L234 630 M244 522 L298 522 M246 566 L300 566 M246 630 L300 630"
      stroke="${rgba(shade(color, -45), 0.35)}" stroke-width="2"/>
    <path d="M171 756 C186 747 219 747 241 757 L246 779 L158 782 C154 770 158 762 171 756 Z" fill="url(#${prefix}-metal)"/>
    <path d="M239 757 C262 747 296 747 313 756 L326 780 L240 783 Z" fill="url(#${prefix}-metal)"/>
  </g>`;

const doomCostume: Renderer = ({ color, prefix }) => `
  <g>
    ${capeShape(color, prefix)}
    <path d="M164 226 C184 199 205 183 240 176 C275 183 296 199 316 226 C304 263 284 291 240 301 C196 291 176 263 164 226 Z"
      fill="${shade(color, 4)}" stroke="${rgba(shade(color, 32), 0.45)}"/>
    ${underArmor(color, prefix)}
    <path d="M178 226 L137 258 L153 332 L171 476 C209 493 271 493 309 476 L327 332 L343 258 L302 226 L273 235 L240 277 L207 235 Z"
      fill="url(#${prefix}-fabric)" filter="url(#${prefix}-shadow)"/>
    <path d="M178 226 L240 277 L207 235 Z M302 226 L240 277 L273 235 Z" fill="${shade(color, -22)}"/>
    <path d="M137 258 L171 246 L190 275 L154 303 Z M343 258 L309 246 L290 275 L326 303 Z" fill="url(#${prefix}-metal)"/>
    <path d="M152 404 L328 404 L328 437 L152 437 Z" fill="#593A2A"/>
    <rect x="208" y="397" width="64" height="47" rx="4" fill="none" stroke="url(#${prefix}-gold)" stroke-width="4.5"/>
    <path d="M151 288 L168 269 L188 296 L172 319 Z M348 288 L332 269 L312 296 L328 319 Z" fill="${rgba(shade(color, -38), 0.8)}"/>
    ${goldButton(182, 271, 11)}
    ${goldButton(298, 271, 11)}
    <path d="M193 305 L240 357 L287 305" fill="none" stroke="${rgba(shade(color, 34), 0.45)}" stroke-width="1.4"/>
    <path d="M158 269 C136 291 123 344 112 405 L104 505 C104 520 119 525 127 512 L148 445 L156 469 C162 480 174 477 174 463 L166 388 C178 341 186 295 196 259 Z" fill="${shade(color, -38)}"/>
    <path d="M322 269 C344 291 357 344 368 405 L376 505 C376 520 361 525 353 512 L332 445 L324 469 C318 480 306 477 306 463 L314 388 C302 341 294 295 284 259 Z" fill="${shade(color, -38)}"/>
    <g>
      <path d="M153 286 C137 317 127 354 119 395 L143 405 L171 300 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M159 345 L181 354" stroke="#3A4145" stroke-width="4"/>
      <path d="M148 426 L166 438 C157 451 149 467 145 484 L118 487 C124 458 134 440 148 426 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M116 487 C106 504 112 520 127 522 C139 523 144 512 142 496 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M327 286 C343 317 353 354 361 395 L337 405 L309 300 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M321 345 L299 354" stroke="#3A4145" stroke-width="4"/>
      <path d="M332 426 L314 438 C323 451 331 467 335 484 L362 487 C356 458 346 440 332 426 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
      <path d="M364 487 C374 504 368 520 353 522 C341 523 336 512 338 496 Z" fill="url(#${prefix}-metal)" stroke="#4F585E" stroke-width="1"/>
    </g>
    <path d="M171 146 C173 98 193 63 240 51 C287 63 307 98 309 146 L301 193 C281 218 260 232 240 238 C220 232 199 218 179 193 Z"
      fill="${shade(color, -40)}" opacity=".82"/>
    <path d="M192 130 C206 115 224 107 240 107 C256 107 274 115 288 130 L289 192 C281 217 260 234 240 240 C220 234 199 217 191 192 Z"
      fill="url(#${prefix}-metal)" stroke="#43484D" stroke-width="1.5"/>
    <path d="M192 148 L222 144 L225 163 L196 166 Z M258 144 L288 148 L284 166 L255 163 Z" fill="#181A1E"/>
    <path d="M240 151 L236 185 L246 189" fill="none" stroke="#656D72" stroke-width="1.5"/>
    <path d="M217 197 L263 197 M223 207 L257 207" stroke="#545B60" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M198 180 L218 186 M282 180 L262 186" stroke="#6C7479" stroke-width="1.5"/>
    <path d="M199 137 C195 172 203 209 220 231 M281 137 C285 172 277 209 260 231" fill="none" stroke="${rgba(shade(color, -32), 0.38)}"/>
    <path d="M166 146 C174 203 196 243 240 258 C284 243 306 203 314 146" fill="none" stroke="${rgba(shade(color, 28), 0.25)}"/>
    ${goldButton(184, 276, 11)}
    ${goldButton(296, 276, 11)}
  </g>`;

const oracleCostume: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M160 127 C164 75 198 42 240 38 C282 42 316 75 320 127 C332 200 336 284 330 340 L378 698 C330 734 150 734 102 698 L150 340 C144 284 148 200 160 127 Z"
      fill="url(#${prefix}-fabric)" opacity=".95"/>
    <path d="M158 128 C180 89 209 64 240 60 C271 64 300 89 322 128 L309 178 C294 202 268 218 240 224 C212 218 186 202 171 178 Z"
      fill="${shade(color, -35)}" stroke="${rgba(shade(color, 28), 0.3)}"/>
    <path d="M193 121 C208 103 226 96 240 96 C254 96 272 103 287 121 L286 180 C276 198 258 211 240 217 C222 211 204 198 194 180 Z" fill="${rgba('#07050C', 0.65)}"/>
    <path d="M197 144 C205 137 220 134 227 139 C221 147 213 152 205 150 Z M283 144 C275 137 260 134 253 139 C259 147 267 152 275 150 Z" fill="${shade(color, 45)}" opacity=".55"/>
    <path d="M195 171 C213 188 267 188 285 171 C271 205 209 205 195 171 Z" fill="#3A152A" opacity=".8"/>
    <path d="M240 224 C244 308 244 420 240 520" stroke="${rgba(shade(color, 40), 0.15)}" fill="none"/>
    <path d="M186 229 L150 344 L183 493 C206 533 199 628 183 690 M294 229 L330 344 L297 493 C274 533 281 628 297 690"
      fill="none" stroke="${rgba(shade(color, 30), 0.28)}"/>
    <path d="M240 250 L298 434 L240 516 L182 434 Z" fill="${rgba(shade(color, 28), 0.12)}" stroke="${rgba(shade(color, 44), 0.25)}"/>
    <g fill="${rgba(GOLD, 0.4)}">
      <circle cx="206" cy="351" r="1.2"/><circle cx="276" cy="397" r="1.5"/><circle cx="221" cy="459" r="1"/>
      <circle cx="286" cy="482" r=".9"/><circle cx="202" cy="554" r="1.2"/><circle cx="274" cy="598" r=".8"/>
      <circle cx="231" cy="633" r="1.1"/><circle cx="187" cy="416" r=".8"/><circle cx="305" cy="349" r="1"/>
    </g>
    <path d="M158 225 C174 245 206 260 240 267 C274 260 306 245 322 225" fill="none" stroke="${rgba(GOLD, 0.35)}"/>
    <path d="M240 519 C260 541 287 539 302 520" fill="none" stroke="${rgba(GOLD, 0.25)}"/>
    <path d="M220 260 C182 372 142 508 112 690 M260 260 C298 372 338 508 368 690" fill="none" stroke="${rgba(shade(color, 45), 0.12)}" stroke-width="8"/>
    <g fill="url(#${prefix}-gold)">
      <circle cx="178" cy="443" r="3"/><circle cx="302" cy="443" r="3"/>
    </g>
  </g>`;

const gildedCostume: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M164 220 C154 254 154 301 164 346 L172 406 L158 517 C146 595 136 672 130 729 C188 753 292 753 350 729 C344 672 334 595 322 517 L308 406 L316 346 C326 301 326 254 316 220 C286 236 194 236 164 220 Z"
      fill="${rgba(color, 0.35)}" stroke="${rgba(shade(color, 20), 0.4)}"/>
    <path d="M174 239 C205 259 275 259 306 239 L316 286 C292 321 188 321 164 286 Z" fill="url(#${prefix}-gold)"/>
    <path d="M199 259 C219 275 261 275 281 259 L268 302 L240 320 L212 302 Z" fill="${shade(color, -35)}" opacity=".75"/>
    <path d="M164 284 C196 307 284 307 316 284 L318 335 L302 392 L240 409 L178 392 L162 335 Z" fill="url(#${prefix}-gold)"/>
    <path d="M192 302 C207 317 222 324 240 324 C258 324 273 317 288 302 M180 347 C209 365 271 365 300 347" fill="none" stroke="${shade(color, -35)}" opacity=".5"/>
    <path d="M181 400 C207 414 273 414 299 400 L307 462 C275 480 205 480 173 462 Z" fill="${shade(color, -22)}"/>
    <path d="M178 461 C206 479 274 479 302 461 L316 520 C334 589 344 664 348 724 C292 748 188 748 132 724 C136 664 146 589 164 520 Z"
      fill="url(#${prefix}-fabric)" opacity=".72"/>
    <path d="M213 476 C184 563 170 652 160 723 M228 480 C218 576 212 662 210 743 M264 480 C276 576 282 662 286 743 M291 476 C318 563 332 652 342 723"
      fill="none" stroke="${rgba(shade(color, 40), 0.2)}"/>
    <path d="M192 247 C158 282 142 339 133 402 L120 521 C115 549 139 560 150 531 L171 440 L179 477 C186 492 202 486 201 470 L191 382 C199 336 200 288 211 250 Z"
      fill="url(#${prefix}-gold)"/>
    <path d="M288 247 C322 282 338 339 347 402 L360 521 C365 549 341 560 330 531 L309 440 L301 477 C294 492 278 486 279 470 L289 382 C281 336 280 288 269 250 Z"
      fill="url(#${prefix}-gold)"/>
    <path d="M130 515 C137 542 150 549 163 534 L167 489" fill="none" stroke="#FFF4C9" stroke-opacity=".4"/>
    <path d="M350 515 C343 542 330 549 317 534 L313 489" fill="none" stroke="#FFF4C9" stroke-opacity=".4"/>
    <path d="M194 129 C207 100 223 83 240 80 C257 83 273 100 286 129 L293 177 C281 213 260 234 240 240 C220 234 199 213 187 177 Z"
      fill="url(#${prefix}-gold)"/>
    <path d="M192 170 C188 144 200 118 215 102 L206 70 L228 82 L240 52 L252 82 L274 70 L265 102 C280 118 292 144 288 170 C275 192 259 204 240 208 C221 204 205 192 192 170 Z"
      fill="${rgba(shade(color, 20), 0.9)}"/>
    <path d="M206 146 C218 136 228 134 235 142 C228 151 218 154 209 152 Z M274 146 C262 136 252 134 245 142 C252 151 262 154 271 152 Z" fill="${shade(color, -45)}"/>
    <path d="M240 156 L236 183 L245 186" stroke="${shade(color, -42)}" fill="none" stroke-width="1.5"/>
    <path d="M226 192 C234 197 246 197 254 192" stroke="${shade(color, -40)}" fill="none" stroke-width="1.6"/>
    <path d="M194 314 C180 362 175 410 174 456 M286 314 C300 362 305 410 306 456" stroke="#FFF4C9" stroke-opacity=".28" stroke-width="1.2" fill="none"/>
    <circle cx="240" cy="349" r="7" fill="${shade(color, -47)}" stroke="${shade(color, 30)}" stroke-width="1"/>
    <path d="M240 356 L240 389" stroke="${shade(color, -40)}" stroke-width="1"/>
  </g>`;

const chromeCostume: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M163 234 C180 218 205 210 240 210 C275 210 300 218 317 234 L328 303 L305 365 L315 420 L295 483 L325 690 L240 730 L155 690 L185 483 L165 420 L175 365 L152 303 Z"
      fill="url(#${prefix}-metal)" opacity=".96"/>
    <path d="M183 247 C203 230 277 230 297 247 L307 290 C282 311 198 311 173 290 Z" fill="${rgba(shade(color, 25), 0.65)}" stroke="#EFF5F6" stroke-opacity=".35"/>
    <path d="M183 248 C207 268 273 268 297 248" fill="none" stroke="#F8FCFD" stroke-opacity=".55" stroke-width="2"/>
    <path d="M174 290 C205 309 275 309 306 290 L316 341 C286 361 194 361 164 341 Z" fill="${rgba(shade(color, -18), 0.85)}"/>
    <path d="M169 342 C203 364 277 364 311 342 L302 407 L240 435 L178 407 Z" fill="${rgba(shade(color, 28), 0.55)}"/>
    <path d="M189 403 C213 419 267 419 291 403 L306 475 C280 499 200 499 174 475 Z" fill="${rgba(shade(color, -22), 0.88)}"/>
    <path d="M177 461 C207 482 273 482 303 461 L286 561 C315 634 327 695 325 715 C289 742 191 742 155 715 C153 695 165 634 194 561 Z"
      fill="${rgba(shade(color, 10), 0.46)}" stroke="${rgba(color, 0.65)}"/>
    <path d="M195 481 C188 555 176 623 164 699 M216 484 C212 561 207 638 204 723 M264 484 C268 561 273 638 276 723 M285 481 C292 555 304 623 316 699"
      fill="none" stroke="${rgba(shade(color, 35), 0.18)}"/>
    <path d="M187 250 C156 283 141 338 132 396 L118 509 C115 531 134 538 143 516 L161 443 L171 477 C178 490 191 484 191 470 L184 389 C193 340 196 289 207 250 Z"
      fill="url(#${prefix}-metal)" opacity=".86"/>
    <path d="M293 250 C324 283 339 338 348 396 L362 509 C365 531 346 538 337 516 L319 443 L309 477 C302 490 289 484 289 470 L296 389 C287 340 284 289 273 250 Z"
      fill="url(#${prefix}-metal)" opacity=".86"/>
    <path d="M128 511 C135 532 148 539 160 524 L163 483" fill="none" stroke="#F4F8F9" stroke-opacity=".4"/>
    <path d="M352 511 C345 532 332 539 320 524 L317 483" fill="none" stroke="#F4F8F9" stroke-opacity=".4"/>
    <path d="M203 123 C202 96 218 77 240 74 C262 77 278 96 277 123 L288 168 C276 203 260 221 240 228 C220 221 204 203 192 168 Z"
      fill="url(#${prefix}-metal)"/>
    <path d="M193 151 C207 127 273 127 287 151 L281 181 C266 198 214 198 199 181 Z" fill="${rgba(shade(color, -35), 0.55)}"/>
    <path d="M202 153 C219 141 261 141 278 153" fill="none" stroke="#FFFFFF" stroke-opacity=".5" stroke-width="2"/>
    <path d="M240 76 L240 58 M226 70 L240 52 L254 70" stroke="${rgba(shade(color, 28), 0.7)}" fill="none"/>
    <path d="M205 195 C220 208 260 208 275 195" fill="none" stroke="${shade(color, -38)}" stroke-width="2"/>
    <path d="M182 606 C197 600 225 602 238 610 M298 606 C283 600 255 602 242 610" stroke="#fff" stroke-opacity=".3" fill="none"/>
    <path d="M178 295 C172 342 169 392 170 446 M302 295 C308 342 311 392 310 446" stroke="#fff" stroke-opacity=".3"/>
  </g>`;

const stormCostume: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M160 132 C164 79 199 43 240 40 C281 43 316 79 320 132 C333 228 337 349 330 457 L386 724 C329 754 151 754 94 724 L150 457 C143 349 147 228 160 132 Z"
      fill="url(#${prefix}-fabric)" opacity=".94"/>
    <path d="M158 130 C179 91 208 66 240 63 C272 66 301 91 322 130 L311 186 C292 211 267 225 240 230 C213 225 188 211 169 186 Z"
      fill="${shade(color, -42)}" stroke="${rgba(shade(color, 28), 0.25)}"/>
    <path d="M194 124 C209 106 225 98 240 98 C255 98 271 106 286 124 L285 181 C274 201 257 213 240 219 C223 213 206 201 195 181 Z" fill="${rgba('#08050B', 0.64)}"/>
    <path d="M202 148 C213 141 224 142 230 148 C224 155 214 157 205 155 Z M278 148 C267 141 256 142 250 148 C256 155 266 157 275 155 Z" fill="${shade(color, 44)}" opacity=".54"/>
    <path d="M199 173 C217 188 263 188 281 173 C269 203 211 203 199 173 Z" fill="#391421" opacity=".85"/>
    <path d="M170 224 C185 247 210 259 240 263 C270 259 295 247 310 224" fill="none" stroke="${rgba(GOLD, 0.25)}"/>
    <path d="M164 456 C205 479 275 479 316 456" fill="none" stroke="${rgba(GOLD, 0.28)}"/>
    <path d="M240 266 C241 336 240 397 240 455" stroke="${rgba(shade(color, 35), 0.2)}" fill="none"/>
    <path d="M184 266 C167 340 158 422 154 505 L141 673 M296 266 C313 340 322 422 326 505 L339 673"
      fill="none" stroke="${rgba(shade(color, 22), 0.25)}"/>
    <path d="M152 456 C156 542 161 618 166 715 M328 456 C324 542 319 618 314 715"
      fill="none" stroke="${rgba(shade(color, 42), 0.2)}" stroke-width="2"/>
    <path d="M170 260 C140 300 124 362 117 431 L104 538 C102 554 119 560 127 542 L148 469 L157 500 C163 514 177 509 177 495 L169 408 C178 352 184 296 196 261 Z"
      fill="${rgba(shade(color, 18), 0.85)}"/>
    <path d="M310 260 C340 300 356 362 363 431 L376 538 C378 554 361 560 353 542 L332 469 L323 500 C317 514 303 509 303 495 L311 408 C302 352 296 296 284 261 Z"
      fill="${rgba(shade(color, 18), 0.85)}"/>
    <path d="M169 409 C151 500 140 603 134 716 M311 409 C329 500 340 603 346 716" fill="none" stroke="#fff" stroke-opacity=".1"/>
    <path d="M202 442 C217 456 263 456 278 442" fill="none" stroke="${rgba(GOLD, 0.3)}"/>
    <path d="M240 508 L258 542 L240 579 L222 542 Z" fill="${rgba(GOLD, 0.16)}" stroke="${rgba(GOLD, 0.35)}"/>
    <g fill="${rgba(GOLD, 0.38)}">
      <circle cx="202" cy="341" r="1.2"/><circle cx="280" cy="392" r="1"/><circle cx="219" cy="597" r="1.2"/>
      <circle cx="287" cy="654" r=".9"/><circle cx="184" cy="482" r="1"/><circle cx="306" cy="518" r="1.1"/>
    </g>
    <path d="M177 693 C205 715 284 715 309 690" fill="none" stroke="${rgba(shade(color, 45), 0.15)}" stroke-width="3"/>
    <path d="M195 244 C172 299 159 368 157 438 M285 244 C308 299 321 368 323 438" fill="none" stroke="${rgba(shade(color, 35), 0.22)}"/>
  </g>`;

const oniCostume: Renderer = ({ color, prefix }) => `
  <g filter="url(#${prefix}-shadow)">
    <path d="M168 240 L126 277 L151 487 L143 724 L219 758 L240 674 L261 758 L337 724 L329 487 L354 277 L312 240 Z"
      fill="url(#${prefix}-fabric)"/>
    <path d="M183 262 C203 279 277 279 297 262 L310 322 C288 349 192 349 170 322 Z" fill="${shade(color, -42)}"/>
    <path d="M174 325 C204 348 276 348 306 325 L301 380 L240 402 L179 380 Z" fill="${rgba(shade(color, 25), 0.7)}"/>
    <path d="M181 399 C208 418 272 418 299 399 L316 473 L303 502 L177 502 L164 473 Z" fill="${shade(color, -35)}"/>
    <path d="M166 478 L151 580 L166 587 L187 503 Z M314 478 L329 580 L314 587 L293 503 Z" fill="${rgba(shade(color, 25), 0.8)}"/>
    <path d="M165 488 L188 500 L183 588 L143 724 L186 746 L213 620 L232 500 Z M315 488 L292 500 L297 588 L337 724 L294 746 L267 620 L248 500 Z"
      fill="${rgba(shade(color, -20), 0.9)}"/>
    <path d="M171 583 C180 597 204 598 216 583 M269 583 C281 598 305 597 314 583" fill="none" stroke="${rgba(color, 0.7)}" stroke-width="2"/>
    <path d="M191 655 L222 667 L211 700 L177 716 M289 655 L258 667 L269 700 L303 716" fill="none" stroke="${rgba(color, 0.4)}"/>
    <path d="M184 222 L135 272 L119 369 C120 397 145 403 151 376 L167 309 L178 477 C200 492 280 492 302 477 L313 309 L329 376 C335 403 360 397 361 369 L345 272 L296 222 Z"
      fill="${rgba(shade(color, -32), 0.95)}"/>
    <path d="M181 307 L167 352 L188 369 L208 339 L187 315 M299 307 L313 352 L292 369 L272 339 L293 315" fill="${rgba(color, 0.8)}"/>
    <path d="M173 386 C206 405 274 405 307 386" fill="none" stroke="${rgba(color, 0.8)}" stroke-width="2"/>
    <path d="M186 416 C220 431 260 431 294 416" fill="none" stroke="${rgba(color, 0.4)}" stroke-width="1"/>
    <path d="M164 249 C143 284 130 336 122 391 L113 500 C112 518 130 524 138 504 L158 434 L168 465 C174 478 188 473 188 458 L178 382 C186 336 194 290 205 252 Z"
      fill="${shade(color, -42)}"/>
    <path d="M316 249 C337 284 350 336 358 391 L367 500 C368 518 350 524 342 504 L322 434 L312 465 C306 478 292 473 292 458 L302 382 C294 336 286 290 275 252 Z"
      fill="${shade(color, -42)}"/>
    <path d="M173 270 C158 312 149 363 144 417 L165 439 L187 324 Z M307 270 C322 312 331 363 336 417 L315 439 L293 324 Z" fill="${rgba(color, 0.34)}" stroke="${rgba(color, 0.7)}"/>
    <path d="M153 451 L171 464 C162 480 155 495 151 510 L126 510 C132 487 142 467 153 451 Z M327 451 L309 464 C318 480 325 495 329 510 L354 510 C348 487 338 467 327 451 Z" fill="${shade(color, -22)}"/>
    <path d="M201 127 C202 96 218 76 240 72 C262 76 278 96 279 127 L287 168 C276 203 260 218 240 224 C220 218 204 203 193 168 Z"
      fill="${shade(color, -32)}"/>
    <path d="M193 150 C207 128 273 128 287 150 L281 177 C266 195 214 195 199 177 Z" fill="${rgba('#161222', 0.9)}"/>
    <path d="M201 152 C219 140 261 140 279 152" fill="none" stroke="${rgba(color, 0.9)}" stroke-width="2.2"/>
    <path d="M196 174 C218 184 262 184 284 174" fill="none" stroke="${rgba(color, 0.6)}" stroke-width="1"/>
    <path d="M198 118 C182 82 189 56 206 38 L219 84 L240 89 L261 84 L274 38 C291 56 298 82 282 118 L273 91 L240 104 L207 91 Z"
      fill="${rgba(shade(color, 30), 0.92)}" stroke="${rgba(color, 0.6)}" stroke-width="1"/>
    <path d="M239 94 L239 47 M225 60 L240 40 L255 60" stroke="${rgba(color, 0.7)}" fill="none" stroke-width="1.5"/>
    <path d="M194 214 C211 226 269 226 286 214" fill="none" stroke="${rgba(color, 0.7)}" stroke-width="1.4"/>
    <path d="M213 494 C225 510 255 510 267 494" fill="none" stroke="${rgba(color, 0.66)}" stroke-width="2"/>
    <g fill="${rgba(color, 0.7)}">
      <circle cx="206" cy="364" r="2"/><circle cx="274" cy="364" r="2"/><circle cx="240" cy="440" r="2"/>
      <circle cx="189" cy="620" r="1.6"/><circle cx="291" cy="620" r="1.6"/>
    </g>
    <path d="M240 406 L254 430 L240 454 L226 430 Z" fill="none" stroke="${rgba(color, 0.8)}"/>
    <path d="M111 508 C118 524 130 529 141 516 M369 508 C362 524 350 529 339 516" fill="none" stroke="${rgba(color, 0.5)}"/>
  </g>`;

const renderers: Record<Garment['template'], Renderer> = {
  shirt,
  cami,
  mesh,
  tunic,
  corset,
  trousers,
  'wide-leg': wideLeg,
  'satin-skirt': satinSkirt,
  'mini-skirt': miniSkirt,
  slip,
  gown,
  'bias-gown': biasGown,
  blazer,
  cape,
  'armor-cape': armorCape,
  heels,
  platforms,
  'armor-boots': armorBoots,
  fascinator,
  helm,
  collar,
  gloves,
  gauntlets,
  earrings,
  belt,
  scarf,
  'costume-doom': doomCostume,
  'costume-oracle': oracleCostume,
  'costume-gilded': gildedCostume,
  'costume-chrome': chromeCostume,
  'costume-storm': stormCostume,
  'costume-oni': oniCostume,
};

export function garmentArtInner(item: Garment, color: string, rawPrefix: string): string {
  const prefix = rawPrefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const ctx = { item, color, prefix };
  const body = renderers[item.template](ctx);
  return `${definition(prefix, color)}${body}`;
}

export function garmentArtSvg(
  item: Garment,
  color: string,
  rawPrefix: string,
  viewBox = '0 0 480 820',
): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="480" height="820" fill="none">${garmentArtInner(
    item,
    color,
    rawPrefix,
  )}</svg>`;
}

export function garmentArtDataUri(item: Garment, color: string, rawPrefix: string) {
  const svg = garmentArtSvg(item, color, rawPrefix, `${item.artBox.join(' ')}`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Unused export guards against tree-shaking the palette constants on the server. */
export const ATELIER_PALETTE = { GOLD, STEEL, STEEL_LIGHT, DARK, SKIN };
