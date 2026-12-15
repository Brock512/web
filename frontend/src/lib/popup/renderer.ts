// TikTok follow pop-up renderer. Every number below was measured frame-by-frame from the
// reference video (1400x1200 @ 30fps, 151 frames). Units are reference pixels; frame
// numbers in the keyframe tables are 1-based like the extracted reference frames.

export const CANVAS_W = 1400;
export const CANVAS_H = 1200;
export const FPS = 30;
export const FRAME_COUNT = 151;
export const DURATION = FRAME_COUNT / FPS;

export type ButtonMode = "animate" | "follow" | "following";
export type Anchor = "left" | "center";
export type Background = "green" | "black" | "transparent";

export interface PopupSettings {
  username: string;
  followText: string;
  followingText: string;
  showPlus: boolean;
  buttonMode: ButtonMode;
  pfpSize: number; // circle diameter
  pfpOffsetX: number;
  pfpOffsetY: number;
  pfpZoom: number; // image zoom inside the circle
  pfpPanX: number; // -100..100 (% of the free travel)
  pfpPanY: number;
  widthAdjust: number; // extra px between username and separator
  height: number; // pill height
  scale: number;
  posX: number;
  posY: number;
  anchor: Anchor;
  background: Background;
}

export const DEFAULT_SETTINGS: PopupSettings = {
  username: "arreezona",
  followText: "Follow",
  followingText: "Following",
  showPlus: true,
  buttonMode: "animate",
  pfpSize: 73,
  pfpOffsetX: 0,
  pfpOffsetY: 0,
  pfpZoom: 1,
  pfpPanX: 0,
  pfpPanY: 0,
  widthAdjust: 0,
  height: 118,
  scale: 1,
  posX: 0,
  posY: 0,
  anchor: "left",
  background: "green",
};

// ---- measured reference geometry ----
const REF = {
  pillLeft: 396,
  centerY: 1023.5,
  centerX: 700,
  radius: 29,
  pfpCx: 86, // from pill left
  textLeft: 153,
  textGap: 37, // username right -> separator
  sepW: 4,
  sepH: 36,
  sepGap: 18, // separator -> button
  btnW: 204,
  btnH: 63,
  btnRadius: 5,
  rightPad: 29,
  logoH: 133, // black glyph height
  logoFinalX: -29.5, // logo centre relative to pill left
  logoOffset: 7, // cyan (-,-) / red (+,+) logo copies, x
  logoOffsetY: 8,
  usernamePx: 31,
  usernameWeight: 700,
  usernameRefWidth: 163, // "@arreezona" in the reference
  buttonWeight: 700,
  followingRefWidth: 132, // "Following" in the reference
  plusW: 29,
  plusGap: 16,
};

export const COLORS = {
  green: "#00FF00",
  black: "#000000",
  red: "#FC004D",
  cyan: "#00F6ED",
  button: "#FD2956",
  white: "#FFFFFF",
  followingText: "#000000",
};

export const FONT_FAMILY = "Arimo";

type KF = ReadonlyArray<readonly [number, number]>;
function kf(table: KF, f: number): number {
  if (f <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [f1, v1] = table[i];
    if (f <= f1) {
      const [f0, v0] = table[i - 1];
      return v0 + ((v1 - v0) * (f - f0)) / (f1 - f0);
    }
  }
  return table[table.length - 1][1];
}

// Pill width (reference px, ref final width 608).
const PILL_W_IN: KF = [[3, 0], [4, 2], [5, 5], [6, 10], [7, 19], [8, 31], [9, 47], [10, 74], [11, 118], [12, 236], [13, 463], [14, 520], [15, 551], [16, 571], [17, 585], [18, 595], [19, 599], [20, 603], [21, 608]];
const PILL_W_OUT: KF = [[128, 608], [129, 603], [130, 599], [131, 585], [132, 571], [133, 551], [134, 521], [135, 466], [136, 245], [137, 118], [138, 60], [139, 0]];
const PILL_H_IN: KF = [[3, 0], [4, 104], [5, 118]];
// Logo scale + horizontal squash (the flip at the end).
const LOGO_S_IN: KF = [[11, 0], [12, 0.045], [13, 0.07], [14, 0.1], [15, 0.19], [16, 0.27], [17, 0.47], [18, 0.69], [19, 0.78], [20, 0.84], [21, 0.88], [22, 0.91], [23, 0.93], [24, 0.95], [26, 0.97], [28, 0.985], [32, 1]];
const LOGO_S_OUT: KF = [[136, 1], [137, 0.96], [138, 0.95], [139, 0.92], [140, 0.89], [141, 0.85], [142, 0.87], [143, 0.87], [144, 0.8], [145, 0.11], [146, 0.07], [147, 0.045], [148, 0.03], [149, 0.02], [150, 0]];
const LOGO_SX_OUT: KF = [[140, 1], [141, 0.93], [142, 0.72], [143, 0.34], [144, 0.22], [144.5, 0.22], [145, 1]];
// Logo travel: 1 = pill centre, 0 = final spot at the left.
const LOGO_P_IN: KF = [[28, 1], [30, 0.997], [31, 0.991], [32, 0.982], [33, 0.97], [34, 0.954], [35, 0.933], [36, 0.903], [37, 0.86], [38, 0.799], [39, 0.729], [40, 0.432], [41, 0.243], [42, 0.155], [43, 0.109], [44, 0.076], [45, 0.055], [46, 0.036], [47, 0.024], [48, 0.015], [49, 0.006], [50, 0.003], [51, 0]];
const LOGO_P_OUT: KF = [[119, 0], [120, 0.006], [121, 0.012], [122, 0.018], [123, 0.03], [124, 0.049], [125, 0.073], [126, 0.103], [127, 0.152], [128, 0.237], [129, 0.426], [130, 0.726], [131, 0.796], [132, 0.857], [133, 0.9], [134, 0.93], [135, 0.954], [136, 0.97], [137, 0.982], [138, 0.997], [139, 1]];
// Content (pfp, separator, button) slides out from behind the logo.
const CONTENT_IN: KF = [[34, -253], [35, -246], [36, -236], [37, -223], [38, -202], [39, -149], [40, -101], [41, -69], [42, -47], [43, -32], [44, -22], [45, -15], [46, -10], [47, -7], [48, -5], [49, -3], [50, -2], [52, -1], [54, 0]];
const CONTENT_OUT: KF = [[118, 0], [119, -1], [120, -3], [121, -5], [122, -8], [123, -12], [124, -18], [125, -25], [126, -36], [127, -51], [128, -74], [129, -114], [130, -167], [131, -202], [132, -223], [133, -236], [134, -246], [135, -253], [136, -260]];
const PFP_S: KF = [[39, 0], [41, 0.3], [43, 0.85], [45, 1], [121, 1], [123, 0.7], [125, 0]];
// Username slides left out of the separator (offset in px, ref text width 163).
const TEXT_IN: KF = [[44, 200], [45, 188], [46, 177], [47, 167], [48, 150], [49, 113], [50, 80], [51, 57], [52, 41], [53, 30], [54, 21], [55, 13], [56, 9], [57, 6], [58, 3], [59, 2], [60, 1], [61, 0]];
const TEXT_OUT: KF = [[108, 0], [109, 1], [110, 2], [111, 3], [112, 5], [113, 8], [114, 13], [115, 22], [116, 32], [117, 46], [118, 65], [119, 162], [120, 240]];
// Follow button press + crossfade to Following.
const BTN_S: KF = [[56, 1], [57, 0.9], [58, 0.775], [63, 0.775], [64, 0.8], [65, 0.88], [66, 0.94], [67, 0.98], [68, 1]];
const BTN_MIX: KF = [[63, 0], [64, 0.15], [65, 0.45], [66, 0.7], [67, 0.88], [68, 0.95], [70, 1]];
// Pill red/cyan offset orbit (degrees) + magnitude.
const ORBIT: KF = [[48, 0], [56, 10], [58, 20], [60, 25], [62, 35], [64, 50], [66, 70], [68, 90], [70, 115], [72, 160], [74, 190], [76, 315], [78, 370], [80, 420], [81, 450], [82, 465], [84, 520], [86, 545], [88, 570], [90, 630], [92, 655], [94, 675], [98, 685], [102, 700], [108, 720]];
const ORBIT_MAG: KF = [[46, 1], [50, 1.15], [56, 1.2], [92, 1.2], [100, 1.1], [108, 1]];
const RED_BASE = { x: 0, y: -10 };
const CYAN_BASE = { x: 8, y: 8 };

// simple-icons TikTok glyph (24x24 viewBox).
const TIKTOK_PATH =
  "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z";
// Glyph bounds inside the viewBox (measured once from the path data).
const LOGO_BOX = { x0: 1.03, x1: 22.43, y0: 0, y1: 24 };

let logoPath: Path2D | null = null;
function getLogoPath(): Path2D {
  if (!logoPath) logoPath = new Path2D(TIKTOK_PATH);
  return logoPath;
}

export interface Layout {
  width: number; // pill width (local px)
  textWidth: number;
  label: string;
  btnW: number;
  sepX: number; // separator left (local)
  btnX: number;
  originX: number; // canvas x of local x=0 (pill left)
  originY: number;
  scale: number; // effective scale (may be reduced to stay inside the frame)
  autoFit: boolean;
  textShift: number; // how far the username travels to hide (local px)
  contentK: number; // content slide multiplier for wider pills
}

// Calibrated once the font has loaded so text widths match the reference exactly.
const CAL = { tracking: -1.2, buttonPx: 27.5 };

function usernameFont() {
  return `${REF.usernameWeight} ${REF.usernamePx}px ${FONT_FAMILY}, Arial, Helvetica, sans-serif`;
}
function buttonFont() {
  return `${REF.buttonWeight} ${CAL.buttonPx}px ${FONT_FAMILY}, Arial, Helvetica, sans-serif`;
}

/** Width of text drawn with per-glyph tracking (the reference username is tightly tracked). */
function trackedWidth(ctx: CanvasRenderingContext2D, text: string, tracking: number): number {
  const chars = Array.from(text);
  return ctx.measureText(text).width + tracking * Math.max(0, chars.length - 1);
}
function fillTracked(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, tracking: number) {
  let prefix = "";
  for (const ch of Array.from(text)) {
    // Position from the measured prefix so kerning pairs are preserved.
    ctx.fillText(ch, x + ctx.measureText(prefix).width + tracking * Array.from(prefix).length, y);
    prefix += ch;
  }
}

function calibrate() {
  const c = document.createElement("canvas").getContext("2d");
  if (!c) return;
  c.font = usernameFont();
  const w = c.measureText("@arreezona").width;
  CAL.tracking = (REF.usernameRefWidth - w) / 9;
  c.font = `${REF.buttonWeight} 100px ${FONT_FAMILY}, Arial, Helvetica, sans-serif`;
  CAL.buttonPx = (100 * REF.followingRefWidth) / c.measureText("Following").width;
}

export function displayName(username: string): string {
  const clean = username.trim().replace(/^@+/, "");
  return `@${clean}`;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function measure(font: string, text: string, tracking = 0): number {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * 20;
  measureCtx.font = font;
  return trackedWidth(measureCtx, text, tracking);
}

const PLUS_W = REF.plusW;

export function computeLayout(s: PopupSettings): Layout {
  const label = displayName(s.username);
  const textWidth = Math.ceil(measure(usernameFont(), label, CAL.tracking));
  const followW = measure(buttonFont(), s.followText) + (s.showPlus ? PLUS_W + REF.plusGap : 0);
  const followingW = measure(buttonFont(), s.followingText);
  const btnW = Math.max(REF.btnW, Math.ceil(Math.max(followW, followingW) + 56));
  const gap = Math.max(12, REF.textGap + s.widthAdjust);
  const sepX = REF.textLeft + textWidth + gap;
  const btnX = sepX + REF.sepW + REF.sepGap;
  const width = btnX + btnW + REF.rightPad;

  // Extent of everything that is drawn, relative to the pill (logo overhang + shadows).
  const minX = REF.logoFinalX - 72;
  const maxX = width + 22;
  let scale = s.scale;
  let autoFit = false;
  const margin = 8;
  if ((maxX - minX) * scale > CANVAS_W - 2 * margin) {
    scale = (CANVAS_W - 2 * margin) / (maxX - minX);
    autoFit = true;
  }
  let originX = s.anchor === "center" ? REF.centerX + s.posX - (width * scale) / 2 : REF.pillLeft + s.posX;
  if (originX + minX * scale < margin) originX = margin - minX * scale;
  if (originX + maxX * scale > CANVAS_W - margin) originX = CANVAS_W - margin - maxX * scale;
  const originY = REF.centerY + s.posY;

  const refBtnX = REF.textLeft + 163 + REF.textGap + REF.sepW + REF.sepGap;
  const contentK = Math.max(1, (btnX - width / 2 + 253) / (refBtnX - 304 + 253));
  return {
    width, textWidth, label, btnW, sepX, btnX, originX, originY, scale, autoFit,
    textShift: (textWidth + gap) / (163 + REF.textGap), contentK,
  };
}

/** Canvas-space bounding box that contains every frame (used to crop exported frames). */
export function exportBounds(layout: Layout, s: PopupSettings) {
  const sc = layout.scale;
  const halfH = Math.max(REF.logoH / 2 + 20, s.height / 2 + 24, s.pfpSize / 2 + Math.abs(s.pfpOffsetY) + 10);
  const x0 = Math.floor(layout.originX + (REF.logoFinalX - 80) * sc);
  const x1 = Math.ceil(layout.originX + (layout.width + 30) * sc);
  const y0 = Math.floor(layout.originY - halfH * sc);
  const y1 = Math.ceil(layout.originY + halfH * sc);
  const cx0 = Math.max(0, Math.min(x0, CANVAS_W));
  const cy0 = Math.max(0, Math.min(y0, CANVAS_H));
  const cx1 = Math.max(cx0 + 2, Math.min(x1, CANVAS_W));
  const cy1 = Math.max(cy0 + 2, Math.min(y1, CANVAS_H));
  return { x: cx0, y: cy0, w: cx1 - cx0, h: cy1 - cy0 };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function drawLogo(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, scaleX: number) {
  if (scale <= 0.001) return;
  const path = getLogoPath();
  const k = (REF.logoH / (LOGO_BOX.y1 - LOGO_BOX.y0)) * scale;
  const gx = (LOGO_BOX.x0 + LOGO_BOX.x1) / 2;
  const gy = (LOGO_BOX.y0 + LOGO_BOX.y1) / 2;
  const o = REF.logoOffset * scale;
  const oy = REF.logoOffsetY * scale;
  const layers: Array<[string, number, number]> = [[COLORS.cyan, -o, -oy], [COLORS.red, o, oy], [COLORS.black, 0, 0]];
  for (const [color, off, offY] of layers) {
    ctx.save();
    ctx.translate(cx + off * scaleX, cy + offY);
    ctx.scale(k * scaleX, k);
    ctx.translate(-gx, -gy);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  }
}

function drawPfp(ctx: CanvasRenderingContext2D, img: CanvasImageSource | null, imgW: number, imgH: number,
  cx: number, cy: number, d: number, s: PopupSettings) {
  if (d <= 0.5) return;
  const r = d / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (img && imgW > 0 && imgH > 0) {
    // "cover" fit, then zoom + pan: never stretched, always circular.
    const cover = Math.max(d / imgW, d / imgH) * Math.max(1, s.pfpZoom);
    const dw = imgW * cover;
    const dh = imgH * cover;
    const freeX = (dw - d) / 2;
    const freeY = (dh - d) / 2;
    const dx = cx - dw / 2 - (s.pfpPanX / 100) * freeX;
    const dy = cy - dh / 2 - (s.pfpPanY / 100) * freeY;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = "#3a3a44";
    ctx.fillRect(cx - r, cy - r, d, d);
    ctx.fillStyle = "#8b8b98";
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.18, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.78, r * 0.68, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawButton(ctx: CanvasRenderingContext2D, x: number, cy: number, w: number, s: PopupSettings, F: number) {
  let sc = 1;
  let mix = 0;
  if (s.buttonMode === "animate") {
    sc = kf(BTN_S, F);
    mix = kf(BTN_MIX, F);
  } else if (s.buttonMode === "following") {
    mix = 1;
  }
  const bw = w * sc;
  const bh = REF.btnH * sc;
  const bx = x + (w - bw) / 2;
  const by = cy - bh / 2;
  ctx.fillStyle = mixHex(COLORS.button, COLORS.white, mix);
  roundRect(ctx, bx, by, bw, bh, REF.btnRadius * sc);
  ctx.fill();

  ctx.save();
  ctx.translate(x + w / 2, cy);
  ctx.scale(sc, sc);
  ctx.font = buttonFont();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const followTextW = ctx.measureText(s.followText).width;
  const total = followTextW + (s.showPlus ? PLUS_W + REF.plusGap : 0);
  if (mix < 1) {
    ctx.globalAlpha = 1 - mix;
    ctx.fillStyle = COLORS.white;
    let tx = -total / 2;
    if (s.showPlus) {
      const pw = 4.4;
      const pl = PLUS_W;
      ctx.fillRect(tx, -pw / 2 + 1, pl, pw);
      ctx.fillRect(tx + pl / 2 - pw / 2, -pl / 2 + 1, pw, pl);
      tx += PLUS_W + REF.plusGap;
    }
    ctx.fillText(s.followText, tx, 0);
  }
  if (mix > 0) {
    ctx.globalAlpha = mix;
    ctx.fillStyle = COLORS.followingText;
    ctx.textAlign = "center";
    ctx.fillText(s.followingText, 0, -0.5);
  }
  ctx.restore();
}

export interface PfpSource {
  img: CanvasImageSource | null;
  w: number;
  h: number;
}

/** Draw one sub-frame of the pop-up (no background) into ctx at canvas coordinates. */
function drawPopupSample(ctx: CanvasRenderingContext2D, F: number, s: PopupSettings, L: Layout, pfp: PfpSource) {
  if (F < 3.5 || F >= 150) return;
  ctx.save();
  ctx.translate(L.originX, L.originY);
  ctx.scale(L.scale, L.scale);

  const W = L.width;
  const mapW = (w: number) => (w <= 118 ? w : 118 + ((w - 118) * (W - 118)) / (608 - 118));
  const pillW = F < 100 ? mapW(kf(PILL_W_IN, F)) : mapW(kf(PILL_W_OUT, F));
  const pillH = (kf(PILL_H_IN, F) / 118) * s.height;
  const pillX = W / 2 - pillW / 2;
  const radius = REF.radius * (s.height / 118);

  // ---- pill with red/cyan offset copies ----
  if (pillW > 0.5 && pillH > 0.5) {
    const ang = (kf(ORBIT, F) * Math.PI) / 180;
    const mag = kf(ORBIT_MAG, F);
    const rot = (v: { x: number; y: number }) => ({
      x: (v.x * Math.cos(ang) - v.y * Math.sin(ang)) * mag,
      y: (v.x * Math.sin(ang) + v.y * Math.cos(ang)) * mag,
    });
    const red = rot(RED_BASE);
    const cyan = rot(CYAN_BASE);
    const shrink = Math.min(1, pillW / 40); // keep offsets proportional while the pill is a sliver
    for (const [color, off] of [[COLORS.cyan, cyan], [COLORS.red, red]] as const) {
      ctx.fillStyle = color;
      roundRect(ctx, pillX + off.x * shrink, -pillH / 2 + off.y, pillW, pillH, radius);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.black;
    roundRect(ctx, pillX, -pillH / 2, pillW, pillH, radius);
    ctx.fill();
  }

  // ---- logo position ----
  const logoP = F < 100 ? kf(LOGO_P_IN, F) : kf(LOGO_P_OUT, F);
  const logoX = REF.logoFinalX + (W / 2 - REF.logoFinalX) * logoP;
  const logoS = F < 100 ? kf(LOGO_S_IN, F) : kf(LOGO_S_OUT, F);
  const logoSX = F < 100 ? 1 : kf(LOGO_SX_OUT, F);

  // ---- content (pfp, username, separator, button), clipped to the pill and right of the logo ----
  if (F >= 34 && F < 136.5 && pillW > 0.5) {
    const co = (F < 100 ? kf(CONTENT_IN, F) : kf(CONTENT_OUT, F)) * L.contentK;
    ctx.save();
    roundRect(ctx, pillX, -pillH / 2, pillW, pillH, radius);
    ctx.clip();
    ctx.beginPath();
    ctx.rect(logoX, -400, W + 2000, 800);
    ctx.clip();

    const pfpScale = kf(PFP_S, F);
    drawPfp(ctx, pfp.img, pfp.w, pfp.h, REF.pfpCx + s.pfpOffsetX + co, s.pfpOffsetY, s.pfpSize * pfpScale, s);

    const sepX = L.sepX + co;
    // Username slides out of the separator.
    if (F >= 44 && F < 120) {
      const to = (F < 100 ? kf(TEXT_IN, F) : kf(TEXT_OUT, F)) * L.textShift;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-2000, -400, sepX + 2000, 800);
      ctx.clip();
      ctx.font = usernameFont();
      ctx.fillStyle = COLORS.white;
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      fillTracked(ctx, L.label, REF.textLeft + to + co, 8.5, CAL.tracking);
      ctx.restore();
    }
    if (F >= 39 && F < 125.5) {
      ctx.fillStyle = COLORS.white;
      roundRect(ctx, sepX, -REF.sepH / 2, REF.sepW, REF.sepH, 1);
      ctx.fill();
    }
    drawButton(ctx, L.btnX + co, 0, L.btnW, s, F);
    ctx.restore();
  }

  drawLogo(ctx, logoX, 0, logoS, logoSX);
  ctx.restore();
}

/** Renders frames with a short shutter (sub-frame averaging) for the reference's motion blur. */
export class PopupRenderer {
  private layer: HTMLCanvasElement;
  private tmp: HTMLCanvasElement;
  samples: number;

  constructor(samples = 5) {
    this.layer = document.createElement("canvas");
    this.tmp = document.createElement("canvas");
    this.samples = samples;
  }

  private ensure(c: HTMLCanvasElement, w: number, h: number) {
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
  }

  /** Draw frame `index` (0-based, may be fractional) of the pop-up onto ctx, without background. */
  drawPopup(ctx: CanvasRenderingContext2D, index: number, s: PopupSettings, L: Layout, pfp: PfpSource,
    region: { x: number; y: number; w: number; h: number }) {
    const F = index + 1;
    this.ensure(this.layer, region.w, region.h);
    this.ensure(this.tmp, region.w, region.h);
    const lctx = this.layer.getContext("2d")!;
    const tctx = this.tmp.getContext("2d")!;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, region.w, region.h);
    const n = Math.max(1, this.samples);
    const shutter = 0.5;
    for (let i = 0; i < n; i++) {
      const sf = n === 1 ? F : F - shutter / 2 + (shutter * i) / (n - 1);
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.clearRect(0, 0, region.w, region.h);
      tctx.translate(-region.x, -region.y);
      drawPopupSample(tctx, sf, s, L, pfp);
      lctx.globalAlpha = 1 / (i + 1);
      lctx.drawImage(this.tmp, 0, 0);
    }
    lctx.globalAlpha = 1;
    // Soft drop shadow under the whole pop-up, as in the reference.
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 14 * L.scale;
    ctx.shadowOffsetX = 2 * L.scale;
    ctx.shadowOffsetY = 5 * L.scale;
    ctx.drawImage(this.layer, region.x, region.y);
    ctx.restore();
  }

  /** Full 1400x1200 frame: background + pop-up. */
  drawFrame(ctx: CanvasRenderingContext2D, index: number, s: PopupSettings, L: Layout, pfp: PfpSource) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    if (s.background !== "transparent") {
      ctx.fillStyle = s.background === "green" ? COLORS.green : COLORS.black;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }
    this.drawPopup(ctx, index, s, L, pfp, exportBounds(L, s));
  }
}

let fontsReady: Promise<void> | null = null;
export function loadPopupFonts(): Promise<void> {
  if (!fontsReady) {
    fontsReady = (async () => {
      const faces = [
        new FontFace(FONT_FAMILY, "url(/fonts/arimo-600.woff2)", { weight: "600" }),
        new FontFace(FONT_FAMILY, "url(/fonts/arimo-700.woff2)", { weight: "700" }),
      ];
      await Promise.all(faces.map(async (f) => {
        try {
          document.fonts.add(await f.load());
        } catch {
          /* falls back to Arial/Helvetica */
        }
      }));
      await document.fonts.ready;
      calibrate();
    })();
  }
  return fontsReady;
}
