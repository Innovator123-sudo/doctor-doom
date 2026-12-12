/**
 * A locally drawn editorial portrait used by the “demo portrait” path.
 * It intentionally isn’t a photograph: it demonstrates the silhouette /
 * tinted fallback when no camera or upload is available, and it gives the
 * cinematic a subject even on a desktop with no webcam.
 */
export function createDemoPortrait(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('A canvas is required to draw the demo portrait.');

  // ── set: warm studio haze ──────────────────────────────────────────────
  const background = ctx.createLinearGradient(0, 0, 700, 1200);
  background.addColorStop(0, '#3A2C3D');
  background.addColorStop(0.38, '#241B2D');
  background.addColorStop(1, '#0E0B13');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 900, 1200);

  const glow = ctx.createRadialGradient(620, 210, 20, 620, 210, 650);
  glow.addColorStop(0, 'rgba(255, 140, 120, .34)');
  glow.addColorStop(0.5, 'rgba(196, 77, 255, .12)');
  glow.addColorStop(1, 'rgba(196, 77, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 900, 1200);

  const sideLight = ctx.createLinearGradient(0, 0, 330, 0);
  sideLight.addColorStop(0, 'rgba(232, 199, 123, .13)');
  sideLight.addColorStop(1, 'rgba(232, 199, 123, 0)');
  ctx.fillStyle = sideLight;
  ctx.fillRect(0, 0, 330, 1200);

  // floor
  const floor = ctx.createLinearGradient(0, 960, 0, 1200);
  floor.addColorStop(0, 'rgba(15, 10, 20, 0)');
  floor.addColorStop(1, 'rgba(9, 6, 13, .8)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 960, 900, 240);

  ctx.save();
  ctx.filter = 'blur(24px)';
  ctx.fillStyle = 'rgba(5, 3, 8, .62)';
  ctx.beginPath();
  ctx.ellipse(450, 1136, 230, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // ── materials ──────────────────────────────────────────────────────────
  const skin = ctx.createLinearGradient(300, 180, 620, 1140);
  skin.addColorStop(0, '#D6A181');
  skin.addColorStop(0.44, '#B77D60');
  skin.addColorStop(1, '#8E5B46');

  const skinLight = ctx.createLinearGradient(280, 260, 640, 700);
  skinLight.addColorStop(0, '#E4B494');
  skinLight.addColorStop(0.6, '#C58D6D');
  skinLight.addColorStop(1, '#A46C53');

  const hair = ctx.createLinearGradient(330, 90, 590, 420);
  hair.addColorStop(0, '#35242C');
  hair.addColorStop(0.45, '#1C141C');
  hair.addColorStop(1, '#0C090E');

  const silk = ctx.createLinearGradient(320, 330, 600, 780);
  silk.addColorStop(0, '#F2E9DD');
  silk.addColorStop(0.45, '#DED0C0');
  silk.addColorStop(1, '#A99480');

  const lip = ctx.createLinearGradient(405, 250, 500, 300);
  lip.addColorStop(0, '#8A3F48');
  lip.addColorStop(1, '#5E2630');

  // ── hair behind ────────────────────────────────────────────────────────
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.moveTo(352, 196);
  ctx.bezierCurveTo(332, 100, 370, 52, 450, 48);
  ctx.bezierCurveTo(535, 44, 584, 100, 556, 206);
  ctx.bezierCurveTo(574, 300, 582, 420, 548, 515);
  ctx.bezierCurveTo(540, 542, 506, 534, 502, 502);
  ctx.bezierCurveTo(518, 408, 512, 330, 500, 286);
  ctx.bezierCurveTo(476, 330, 424, 330, 400, 286);
  ctx.bezierCurveTo(386, 340, 384, 420, 400, 506);
  ctx.bezierCurveTo(396, 538, 358, 544, 350, 514);
  ctx.bezierCurveTo(318, 414, 330, 296, 352, 196);
  ctx.closePath();
  ctx.fill();

  // ── legs ───────────────────────────────────────────────────────────────
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.moveTo(394, 600);
  ctx.bezierCurveTo(372, 706, 364, 812, 356, 930);
  ctx.bezierCurveTo(352, 1004, 346, 1068, 338, 1115);
  ctx.bezierCurveTo(344, 1131, 380, 1133, 396, 1118);
  ctx.bezierCurveTo(410, 1048, 424, 938, 432, 842);
  ctx.bezierCurveTo(438, 760, 444, 682, 448, 614);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(506, 600);
  ctx.bezierCurveTo(528, 706, 536, 812, 544, 930);
  ctx.bezierCurveTo(548, 1004, 554, 1068, 562, 1115);
  ctx.bezierCurveTo(556, 1131, 520, 1133, 504, 1118);
  ctx.bezierCurveTo(490, 1048, 476, 938, 468, 842);
  ctx.bezierCurveTo(462, 760, 456, 682, 452, 614);
  ctx.closePath();
  ctx.fill();

  // knees + shin light
  ctx.strokeStyle = 'rgba(244, 199, 167, .2)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(382, 844);
  ctx.quadraticCurveTo(400, 868, 418, 846);
  ctx.moveTo(518, 844);
  ctx.quadraticCurveTo(500, 868, 482, 846);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 205, 176, .12)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(368, 930);
  ctx.quadraticCurveTo(384, 1000, 372, 1082);
  ctx.moveTo(532, 930);
  ctx.quadraticCurveTo(516, 1000, 528, 1082);
  ctx.stroke();

  // feet
  ctx.fillStyle = '#9A654D';
  ctx.beginPath();
  ctx.ellipse(370, 1122, 34, 17, -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(530, 1122, 34, 17, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // ── arms ───────────────────────────────────────────────────────────────
  ctx.fillStyle = skinLight;
  ctx.beginPath();
  ctx.moveTo(340, 350);
  ctx.bezierCurveTo(306, 396, 294, 474, 286, 558);
  ctx.bezierCurveTo(280, 626, 268, 684, 258, 718);
  ctx.bezierCurveTo(268, 736, 296, 736, 304, 718);
  ctx.bezierCurveTo(318, 668, 330, 604, 340, 544);
  ctx.bezierCurveTo(348, 476, 366, 410, 378, 372);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(560, 350);
  ctx.bezierCurveTo(594, 396, 606, 474, 614, 558);
  ctx.bezierCurveTo(620, 626, 632, 684, 642, 718);
  ctx.bezierCurveTo(632, 736, 604, 736, 596, 718);
  ctx.bezierCurveTo(582, 668, 570, 604, 560, 544);
  ctx.bezierCurveTo(552, 476, 534, 410, 522, 372);
  ctx.closePath();
  ctx.fill();

  // hands
  ctx.fillStyle = '#B77D60';
  ctx.beginPath();
  ctx.ellipse(280, 728, 17, 28, 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(620, 728, 17, 28, -0.24, 0, Math.PI * 2);
  ctx.fill();

  // ── torso + neck ───────────────────────────────────────────────────────
  ctx.fillStyle = skinLight;
  ctx.beginPath();
  ctx.moveTo(408, 276);
  ctx.bezierCurveTo(408, 310, 400, 330, 372, 342);
  ctx.bezierCurveTo(336, 356, 316, 384, 310, 436);
  ctx.bezierCurveTo(302, 506, 318, 566, 338, 610);
  ctx.bezierCurveTo(368, 638, 532, 638, 562, 610);
  ctx.bezierCurveTo(582, 566, 598, 506, 590, 436);
  ctx.bezierCurveTo(584, 384, 564, 356, 528, 342);
  ctx.bezierCurveTo(500, 330, 492, 310, 492, 276);
  ctx.closePath();
  ctx.fill();

  // collarbone
  ctx.strokeStyle = 'rgba(244, 203, 171, .3)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(386, 382);
  ctx.quadraticCurveTo(420, 400, 450, 396);
  ctx.quadraticCurveTo(480, 400, 514, 382);
  ctx.stroke();

  // neck shadow
  ctx.fillStyle = 'rgba(129, 78, 58, .35)';
  ctx.beginPath();
  ctx.ellipse(450, 330, 48, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // ── slip (base garment) ────────────────────────────────────────────────
  ctx.fillStyle = silk;
  ctx.beginPath();
  ctx.moveTo(372, 388);
  ctx.bezierCurveTo(404, 408, 496, 408, 528, 388);
  ctx.bezierCurveTo(548, 430, 556, 540, 556, 628);
  ctx.bezierCurveTo(526, 654, 372, 654, 344, 628);
  ctx.bezierCurveTo(344, 540, 352, 430, 372, 388);
  ctx.closePath();
  ctx.fill();

  // slip shadow + sheen
  const slipShade = ctx.createLinearGradient(340, 400, 570, 660);
  slipShade.addColorStop(0, 'rgba(255,255,255,0)');
  slipShade.addColorStop(0.58, 'rgba(255,255,255,.15)');
  slipShade.addColorStop(1, 'rgba(122, 94, 78, .22)');
  ctx.fillStyle = slipShade;
  ctx.beginPath();
  ctx.moveTo(372, 388);
  ctx.bezierCurveTo(404, 408, 496, 408, 528, 388);
  ctx.bezierCurveTo(548, 430, 556, 540, 556, 628);
  ctx.bezierCurveTo(526, 654, 372, 654, 344, 628);
  ctx.bezierCurveTo(344, 540, 352, 430, 372, 388);
  ctx.closePath();
  ctx.fill();

  // neckline shadow
  ctx.strokeStyle = 'rgba(98, 70, 58, .28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(372, 388);
  ctx.bezierCurveTo(404, 408, 496, 408, 528, 388);
  ctx.stroke();

  // straps
  ctx.strokeStyle = 'rgba(241, 231, 218, .9)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(380, 392);
  ctx.quadraticCurveTo(374, 340, 392, 318);
  ctx.moveTo(520, 392);
  ctx.quadraticCurveTo(526, 340, 508, 318);
  ctx.stroke();

  // waist seams
  ctx.strokeStyle = 'rgba(255, 249, 239, .28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(360, 520);
  ctx.quadraticCurveTo(450, 544, 540, 520);
  ctx.moveTo(350, 606);
  ctx.quadraticCurveTo(450, 632, 550, 606);
  ctx.stroke();

  // ── head ───────────────────────────────────────────────────────────────
  const face = ctx.createRadialGradient(430, 180, 20, 450, 210, 120);
  face.addColorStop(0, '#E5B494');
  face.addColorStop(0.65, '#C98D6C');
  face.addColorStop(1, '#A66C53');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.ellipse(450, 208, 71, 89, 0, 0, Math.PI * 2);
  ctx.fill();

  // ears
  ctx.fillStyle = '#B77D60';
  ctx.beginPath();
  ctx.ellipse(382, 220, 13, 25, -0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(518, 220, 13, 25, 0.16, 0, Math.PI * 2);
  ctx.fill();

  // jaw shadow
  ctx.fillStyle = 'rgba(141, 88, 66, .18)';
  ctx.beginPath();
  ctx.ellipse(450, 272, 46, 24, 0, 0, Math.PI * 2);
  ctx.fill();

  // ears / earrings
  ctx.fillStyle = '#E8C77B';
  ctx.beginPath();
  ctx.arc(378, 246, 4, 0, Math.PI * 2);
  ctx.arc(522, 246, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 199, 123, .85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(378, 250);
  ctx.lineTo(376, 266);
  ctx.moveTo(522, 250);
  ctx.lineTo(524, 266);
  ctx.stroke();

  // hairline + brows
  ctx.fillStyle = '#211820';
  ctx.beginPath();
  ctx.moveTo(378, 198);
  ctx.bezierCurveTo(384, 130, 420, 112, 450, 112);
  ctx.bezierCurveTo(492, 112, 522, 138, 524, 200);
  ctx.bezierCurveTo(505, 176, 482, 164, 450, 166);
  ctx.bezierCurveTo(418, 164, 396, 176, 378, 198);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#3A2528';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(405, 196);
  ctx.quadraticCurveTo(424, 188, 440, 194);
  ctx.moveTo(460, 194);
  ctx.quadraticCurveTo(478, 188, 495, 196);
  ctx.stroke();

  // eyes
  ctx.fillStyle = '#F5E9DD';
  ctx.beginPath();
  ctx.ellipse(422, 214, 15, 8.5, 0, 0, Math.PI * 2);
  ctx.ellipse(478, 214, 15, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2A1A17';
  ctx.beginPath();
  ctx.arc(424, 214, 6.4, 0, Math.PI * 2);
  ctx.arc(476, 214, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  ctx.beginPath();
  ctx.arc(421.4, 211.6, 1.7, 0, Math.PI * 2);
  ctx.arc(473.4, 211.6, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // lash line
  ctx.strokeStyle = 'rgba(30, 18, 20, .75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(407, 210);
  ctx.quadraticCurveTo(422, 202, 437, 210);
  ctx.moveTo(463, 210);
  ctx.quadraticCurveTo(478, 202, 493, 210);
  ctx.stroke();

  // nose
  ctx.strokeStyle = 'rgba(133, 79, 60, .8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(450, 214);
  ctx.bezierCurveTo(447, 234, 442, 245, 438, 250);
  ctx.quadraticCurveTo(449, 256, 460, 250);
  ctx.stroke();

  // lips
  ctx.fillStyle = lip;
  ctx.beginPath();
  ctx.moveTo(418, 270);
  ctx.quadraticCurveTo(438, 260, 450, 264);
  ctx.quadraticCurveTo(462, 260, 482, 270);
  ctx.quadraticCurveTo(462, 286, 450, 287);
  ctx.quadraticCurveTo(438, 286, 418, 270);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(72, 28, 34, .55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(421, 271);
  ctx.quadraticCurveTo(450, 277, 479, 271);
  ctx.stroke();

  // blush / contour
  ctx.fillStyle = 'rgba(196, 98, 84, .13)';
  ctx.beginPath();
  ctx.ellipse(402, 244, 20, 10, 0.16, 0, Math.PI * 2);
  ctx.ellipse(498, 244, 20, 10, -0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 219, 190, .22)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(396, 174);
  ctx.quadraticCurveTo(392, 220, 408, 258);
  ctx.moveTo(504, 174);
  ctx.quadraticCurveTo(508, 220, 492, 258);
  ctx.stroke();

  // hair front pieces
  ctx.fillStyle = 'rgba(19, 13, 18, .92)';
  ctx.beginPath();
  ctx.moveTo(376, 196);
  ctx.bezierCurveTo(366, 140, 380, 102, 410, 88);
  ctx.bezierCurveTo(396, 144, 396, 178, 400, 220);
  ctx.bezierCurveTo(388, 214, 380, 206, 376, 196);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(524, 196);
  ctx.bezierCurveTo(534, 140, 520, 102, 490, 88);
  ctx.bezierCurveTo(504, 144, 504, 178, 500, 220);
  ctx.bezierCurveTo(512, 214, 520, 206, 524, 196);
  ctx.closePath();
  ctx.fill();

  // ── light pass ─────────────────────────────────────────────────────────
  const key = ctx.createLinearGradient(280, 120, 660, 640);
  key.addColorStop(0, 'rgba(255, 226, 196, .16)');
  key.addColorStop(0.45, 'rgba(255, 226, 196, 0)');
  key.addColorStop(1, 'rgba(26, 16, 30, .22)');
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, 900, 1200);

  // dust motes
  for (let i = 0; i < 46; i += 1) {
    const x = 140 + Math.random() * 620;
    const y = 80 + Math.random() * 760;
    const radius = 0.8 + Math.random() * 2.1;
    ctx.fillStyle = `rgba(255, 230, 198, ${0.08 + Math.random() * 0.22})`;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // grain
  const grain = ctx.getImageData(0, 0, 900, 1200);
  const data = grain.data;
  for (let i = 0; i < data.length; i += 28) {
    const noise = (Math.random() - 0.5) * 14;
    data[i] = Math.max(0, Math.min(255, data[i] + noise));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
  }
  ctx.putImageData(grain, 0, 0);

  // vignette
  const vignette = ctx.createRadialGradient(450, 520, 260, 450, 600, 860);
  vignette.addColorStop(0, 'rgba(8, 5, 12, 0)');
  vignette.addColorStop(0.72, 'rgba(8, 5, 12, .24)');
  vignette.addColorStop(1, 'rgba(8, 5, 12, .82)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, 900, 1200);

  return canvas.toDataURL('image/jpeg', 0.9);
}
