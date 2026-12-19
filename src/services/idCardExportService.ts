import { jsPDF } from 'jspdf';
import { writePsd, type Layer } from 'ag-psd';
import QRCode from 'qrcode';
import { SCHOOL_CREST_URL } from '../constants/assets';
import { formatClassDisplay } from '../constants/classes';
import type { Language, SchoolSettings, Student } from '../types/attendance';

const TEAL = '#067E9C';
const GOLD = '#F8CB08';

// Exact A4 & CR80-matched portrait ID card dimensions (54 × 86 mm has the exact 270:430 ratio)
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const CARD_WIDTH_MM = 54;
export const CARD_HEIGHT_MM = 86;
export const CARDS_PER_A4_PAGE = 3;

export const CARD_DESIGN_W = 270;
export const CARD_DESIGN_H = 430;

// Spacing on A4 Portrait (3 rows × [Front | Back])
const SHEET_SIDE_GAP_MM = 10;
const SHEET_ROW_GAP_MM = 8;
const SHEET_ROW_W_MM = CARD_WIDTH_MM * 2 + SHEET_SIDE_GAP_MM; // 118 mm
const SHEET_START_X_MM = (A4_WIDTH_MM - SHEET_ROW_W_MM) / 2; // 46 mm
const SHEET_TOTAL_CARDS_H_MM =
  CARDS_PER_A4_PAGE * CARD_HEIGHT_MM + (CARDS_PER_A4_PAGE - 1) * SHEET_ROW_GAP_MM; // 274 mm
const SHEET_START_Y_MM = (A4_HEIGHT_MM - SHEET_TOTAL_CARDS_H_MM) / 2; // 11.5 mm

// 300 DPI conversion (1 inch = 25.4 mm)
const DPI_300 = 300;
const MM_TO_PX_300 = DPI_300 / 25.4;

function mmToPx(mm: number, dpi = DPI_300): number {
  return Math.round((mm * dpi) / 25.4);
}

export function chunkStudentsForA4<T>(items: T[], perPage = CARDS_PER_A4_PAGE): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < items.length; i += perPage) {
    pages.push(items.slice(i, i + perPage));
  }
  return pages;
}

function formatDobDisplay(dob?: string): string {
  if (!dob || !dob.trim()) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim());
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  return dob.trim();
}

function getSafeFileName(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 60) || 'student_id_card';
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rTopLeft: number,
  rTopRight: number,
  rBottomRight: number,
  rBottomLeft: number
) {
  ctx.beginPath();
  ctx.moveTo(x + rTopLeft, y);
  ctx.lineTo(x + w - rTopRight, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rTopRight);
  ctx.lineTo(x + w, y + h - rBottomRight);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rBottomRight, y + h);
  ctx.lineTo(x + rBottomLeft, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rBottomLeft);
  ctx.lineTo(x, y + rTopLeft);
  ctx.quadraticCurveTo(x, y, x + rTopLeft, y);
  ctx.closePath();
}

function drawHexagonPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number
) {
  const hw = w / 2;
  const hh = h / 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy - hh * 0.5);
  ctx.lineTo(cx + hw, cy + hh * 0.5);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy + hh * 0.5);
  ctx.lineTo(cx - hw, cy - hh * 0.5);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

interface CardAssets {
  schoolName: string;
  schoolAddress: string;
  schoolEmail: string;
  sessionLabel: string;
  departmentText: string;
  crestImg: HTMLImageElement | null;
  photoImg: HTMLImageElement | null;
  qrImg: HTMLImageElement | null;
}

async function loadCardAssets(
  student: Student,
  settings: SchoolSettings
): Promise<CardAssets> {
  const schoolName = (settings.schoolName || settings.schoolNameBn || 'School Name').trim();
  const schoolAddress = (settings.schoolAddress || '').trim();
  const schoolEmail = (settings.schoolEmail || '').trim();
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;
  const sessionLabel = settings.academicSession
    ? `SESSION ${settings.academicSession}`
    : 'SESSION 2026';
  const departmentText = formatClassDisplay(student.className, student.section);

  const [crestImg, photoImg, qrUrl] = await Promise.all([
    loadImage(logoSrc),
    loadImage(student.photoUrl),
    QRCode.toDataURL(student.studentId, {
      width: 420,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#0f172a', light: '#ffffff' },
    }),
  ]);
  const qrImg = await loadImage(qrUrl);

  return {
    schoolName,
    schoolAddress,
    schoolEmail,
    sessionLabel,
    departmentText,
    crestImg,
    photoImg,
    qrImg,
  };
}

function createScaledCanvas(
  w: number,
  h: number,
  targetW: number,
  targetH: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(targetW / w, targetH / h);
  return { canvas, ctx };
}

function drawCardBackground(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  rounded = true
) {
  ctx.save();
  if (rounded) {
    drawRoundedRectPath(ctx, ox, oy, CARD_DESIGN_W, CARD_DESIGN_H, 12, 12, 12, 12);
    ctx.clip();
  }
  const grad = ctx.createRadialGradient(
    ox + CARD_DESIGN_W * 0.5,
    oy + CARD_DESIGN_H * 0.48,
    20,
    ox + CARD_DESIGN_W * 0.5,
    oy + CARD_DESIGN_H * 0.48,
    CARD_DESIGN_H * 0.65
  );
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.58, '#eaeef2');
  grad.addColorStop(1, '#d6dce2');
  ctx.fillStyle = grad;
  ctx.fillRect(ox, oy, CARD_DESIGN_W, CARD_DESIGN_H);
  ctx.restore();
}

function drawFrontShapes(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
  // Top-right gold ribbon
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(ox + 150, oy + 115);
  ctx.lineTo(ox + 270, oy + 74);
  ctx.lineTo(ox + 270, oy + 98);
  ctx.lineTo(ox + 150, oy + 139);
  ctx.closePath();
  ctx.fill();

  // Main top teal polygon
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox + 270, oy);
  ctx.lineTo(ox + 270, oy + 76);
  ctx.lineTo(ox + 28, oy + 167);
  ctx.lineTo(ox, oy + 98);
  ctx.closePath();
  ctx.fill();

  // Top-left gold crest tab
  ctx.fillStyle = GOLD;
  drawRoundedRectPath(ctx, ox + 6, oy, 50, 62, 0, 0, 8, 8);
  ctx.fill();

  // Crest white box
  ctx.fillStyle = '#ffffff';
  drawRoundedRectPath(ctx, ox + 11, oy + 10, 40, 44, 5, 5, 5, 5);
  ctx.fill();

  // Bottom footer band
  ctx.fillStyle = TEAL;
  ctx.fillRect(ox, oy + 393, CARD_DESIGN_W, 37);

  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(ox, oy + 393);
  ctx.lineTo(ox + 77, oy + 393);
  ctx.lineTo(ox + 52, oy + 430);
  ctx.lineTo(ox, oy + 430);
  ctx.closePath();
  ctx.fill();
}

function drawFrontLogoAndHeader(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  assets: CardAssets
) {
  if (assets.crestImg) {
    ctx.drawImage(assets.crestImg, ox + 14, oy + 13, 34, 38);
  }

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 10.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  const nameLines = wrapTextLines(ctx, assets.schoolName.toUpperCase(), 196, 2);
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, ox + 162, oy + 21 + idx * 13);
  });
  if (assets.schoolAddress) {
    ctx.font = '600 7.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(
      assets.schoolAddress.toUpperCase().slice(0, 44),
      ox + 162,
      oy + 21 + nameLines.length * 13 + 1
    );
  }
  ctx.textAlign = 'left';
}

function drawFrontHexPhoto(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  student: Student,
  assets: CardAssets
) {
  const hexCx = ox + CARD_DESIGN_W / 2;
  const hexCy = oy + 128;

  ctx.fillStyle = '#ffffff';
  drawHexagonPath(ctx, hexCx, hexCy, 124, 136);
  ctx.fill();

  ctx.save();
  drawHexagonPath(ctx, hexCx, hexCy, 116, 128);
  ctx.clip();
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(hexCx - 60, hexCy - 66, 120, 132);
  if (assets.photoImg) {
    const targetW = 116;
    const targetH = 128;
    const ratio = Math.max(
      targetW / assets.photoImg.width,
      targetH / assets.photoImg.height
    );
    const dw = assets.photoImg.width * ratio;
    const dh = assets.photoImg.height * ratio;
    ctx.drawImage(assets.photoImg, hexCx - dw / 2, hexCy - targetH / 2, dw, dh);
  } else {
    const initials = student.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
    ctx.fillStyle = TEAL;
    ctx.textAlign = 'center';
    ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(initials || 'ST', hexCx, hexCy + 9);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function drawFrontDetails(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  student: Student,
  assets: CardAssets
) {
  // ID NO Gold Pill
  ctx.fillStyle = GOLD;
  drawRoundedRectPath(ctx, ox + 49, oy + 205, 172, 29, 8, 8, 8, 8);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.font = '800 11.5px "JetBrains Mono", monospace';
  ctx.fillText(`ID NO: ${student.studentId}`.slice(0, 24), ox + 60, oy + 224);

  // Student Details List
  const rows: Array<{ label: string; value: string }> = [
    { label: 'STUDENT NAME', value: student.name },
    { label: 'DEPARTMENT', value: assets.departmentText },
    { label: "FATHER'S NAME", value: student.fatherName },
    { label: 'DOB', value: formatDobDisplay(student.dob) },
    { label: 'BLOOD GROUP', value: student.bloodGroup || '—' },
    { label: 'MOBILE', value: student.guardianPhone },
  ];

  rows.forEach((row, idx) => {
    const ry = oy + 263 + idx * 19;
    ctx.fillStyle = '#020617';
    ctx.font = '800 10px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(row.label, ox + 16, ry);
    ctx.fillText(':', ox + 109, ry);
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 10px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(row.value.slice(0, 24), ox + 118, ry);
  });

  // Principal label
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Principal', ox + CARD_DESIGN_W - 18, oy + 416);
  ctx.textAlign = 'left';
}

function drawBackShapes(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
  ctx.fillStyle = TEAL;
  ctx.fillRect(ox, oy + 393, CARD_DESIGN_W, 37);

  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(ox, oy + 393);
  ctx.lineTo(ox + 77, oy + 393);
  ctx.lineTo(ox + 52, oy + 430);
  ctx.lineTo(ox, oy + 430);
  ctx.closePath();
  ctx.fill();
}

function drawBackQrBox(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  assets: CardAssets
) {
  ctx.fillStyle = '#ffffff';
  drawRoundedRectPath(ctx, ox + 44, oy + 62, 182, 182, 16, 16, 16, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(6, 126, 156, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (assets.qrImg) {
    ctx.drawImage(assets.qrImg, ox + 56, oy + 74, 158, 158);
  }
}

function drawBackReturnText(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  assets: CardAssets
) {
  ctx.textAlign = 'center';
  ctx.fillStyle = TEAL;
  ctx.font = '800 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('IF FOUND, PLEASE RETURN TO:', ox + CARD_DESIGN_W / 2, oy + 298);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 9.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.fillText(assets.schoolName.slice(0, 38), ox + CARD_DESIGN_W / 2, oy + 314);

  if (assets.schoolAddress) {
    ctx.fillStyle = '#475569';
    ctx.font = '500 8.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(assets.schoolAddress.slice(0, 42), ox + CARD_DESIGN_W / 2, oy + 328);
  }
  if (assets.schoolEmail) {
    ctx.fillStyle = '#475569';
    ctx.font = '500 8.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(assets.schoolEmail.slice(0, 42), ox + CARD_DESIGN_W / 2, oy + 342);
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Scan this QR code at school gate for attendance',
    ox + CARD_DESIGN_W / 2,
    oy + 362
  );

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(assets.sessionLabel, ox + CARD_DESIGN_W - 16, oy + 415);
  ctx.textAlign = 'left';
}

function renderCardSideCanvas(
  side: 'front' | 'back',
  student: Student,
  assets: CardAssets,
  targetW: number,
  targetH: number,
  includeBorder = true
): HTMLCanvasElement {
  const { canvas, ctx } = createScaledCanvas(
    CARD_DESIGN_W,
    CARD_DESIGN_H,
    targetW,
    targetH
  );

  drawCardBackground(ctx, 0, 0, true);
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, CARD_DESIGN_W, CARD_DESIGN_H, 12, 12, 12, 12);
  ctx.clip();

  if (side === 'front') {
    drawFrontShapes(ctx, 0, 0);
    drawFrontLogoAndHeader(ctx, 0, 0, assets);
    drawFrontHexPhoto(ctx, 0, 0, student, assets);
    drawFrontDetails(ctx, 0, 0, student, assets);
  } else {
    drawBackShapes(ctx, 0, 0);
    drawBackQrBox(ctx, 0, 0, assets);
    drawBackReturnText(ctx, 0, 0, assets);
  }
  ctx.restore();

  if (includeBorder) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    drawRoundedRectPath(
      ctx,
      0.5,
      0.5,
      CARD_DESIGN_W - 1,
      CARD_DESIGN_H - 1,
      12,
      12,
      12,
      12
    );
    ctx.stroke();
  }

  return canvas;
}

/**
 * 1) High-resolution PNG export for a single student (Front + Back side-by-side)
 */
export async function downloadIdCardPng(
  student: Student,
  settings: SchoolSettings,
  _lang: Language
): Promise<void> {
  const assets = await loadCardAssets(student, settings);
  const gap = 24;
  const pad = 16;
  const totalW = pad * 2 + CARD_DESIGN_W * 2 + gap;
  const totalH = pad * 2 + CARD_DESIGN_H;
  const scale = 3;

  const { canvas, ctx } = createScaledCanvas(
    totalW,
    totalH,
    totalW * scale,
    totalH * scale
  );
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, totalW, totalH);

  const frontCanvas = renderCardSideCanvas(
    'front',
    student,
    assets,
    CARD_DESIGN_W * scale,
    CARD_DESIGN_H * scale
  );
  const backCanvas = renderCardSideCanvas(
    'back',
    student,
    assets,
    CARD_DESIGN_W * scale,
    CARD_DESIGN_H * scale
  );

  ctx.drawImage(frontCanvas, pad, pad, CARD_DESIGN_W, CARD_DESIGN_H);
  ctx.drawImage(
    backCanvas,
    pad + CARD_DESIGN_W + gap,
    pad,
    CARD_DESIGN_W,
    CARD_DESIGN_H
  );

  const link = document.createElement('a');
  link.download = `${getSafeFileName(student.studentId)}_ID_Card.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/**
 * 2) Exact A4 PDF export (3 ID cards per A4 page, Front + Back side-by-side at 54×86mm CR80 size)
 */
export async function downloadIdCardsA4Pdf(
  students: Student[],
  settings: SchoolSettings,
  fileNameBase = 'Student_ID_Cards_A4'
): Promise<void> {
  if (students.length === 0) return;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pages = chunkStudentsForA4(students, CARDS_PER_A4_PAGE);
  const cardPxW = mmToPx(CARD_WIDTH_MM, 300); // 638 px
  const cardPxH = mmToPx(CARD_HEIGHT_MM, 300); // 1016 px
  const schoolName = (settings.schoolName || settings.schoolNameBn || '').trim();

  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    if (pIdx > 0) pdf.addPage();
    const pageStudents = pages[pIdx];

    // Subtle A4 Header & Footer Metadata
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    if (schoolName) {
      pdf.text(schoolName, 12, 7.5);
    }
    pdf.text(
      `A4 ID Sheet  •  Page ${pIdx + 1} / ${pages.length}  •  3 Cards / Page (54×86mm)`,
      A4_WIDTH_MM - 12,
      7.5,
      { align: 'right' }
    );

    for (let rIdx = 0; rIdx < pageStudents.length; rIdx++) {
      const stu = pageStudents[rIdx];
      const assets = await loadCardAssets(stu, settings);
      const y = SHEET_START_Y_MM + rIdx * (CARD_HEIGHT_MM + SHEET_ROW_GAP_MM);
      const frontX = SHEET_START_X_MM;
      const backX = SHEET_START_X_MM + CARD_WIDTH_MM + SHEET_SIDE_GAP_MM;

      const frontCanvas = renderCardSideCanvas(
        'front',
        stu,
        assets,
        cardPxW,
        cardPxH,
        false
      );
      const backCanvas = renderCardSideCanvas(
        'back',
        stu,
        assets,
        cardPxW,
        cardPxH,
        false
      );

      // Dashed outer cut guide + fold guide between Front & Back
      pdf.setDrawColor(148, 163, 184);
      pdf.setLineWidth(0.25);
      pdf.setLineDashPattern([1.6, 1.4], 0);
      pdf.rect(frontX - 1.5, y - 1.5, SHEET_ROW_W_MM + 3, CARD_HEIGHT_MM + 3);
      pdf.line(
        frontX + CARD_WIDTH_MM + SHEET_SIDE_GAP_MM / 2,
        y - 1.5,
        frontX + CARD_WIDTH_MM + SHEET_SIDE_GAP_MM / 2,
        y + CARD_HEIGHT_MM + 1.5
      );
      pdf.setLineDashPattern([], 0);

      pdf.addImage(
        frontCanvas.toDataURL('image/png'),
        'PNG',
        frontX,
        y,
        CARD_WIDTH_MM,
        CARD_HEIGHT_MM,
        undefined,
        'FAST'
      );
      pdf.addImage(
        backCanvas.toDataURL('image/png'),
        'PNG',
        backX,
        y,
        CARD_WIDTH_MM,
        CARD_HEIGHT_MM,
        undefined,
        'FAST'
      );

      // Crisp card edge hairline for clean scissor cutting
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(0.2);
      pdf.roundedRect(frontX, y, CARD_WIDTH_MM, CARD_HEIGHT_MM, 2.4, 2.4);
      pdf.roundedRect(backX, y, CARD_WIDTH_MM, CARD_HEIGHT_MM, 2.4, 2.4);

      // Subtle student caption outside card crop line
      pdf.setFontSize(6.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `${stu.studentId} — ${stu.name}`,
        frontX,
        y + CARD_HEIGHT_MM + 3.8
      );
      pdf.text('FRONT / BACK', backX + CARD_WIDTH_MM, y + CARD_HEIGHT_MM + 3.8, {
        align: 'right',
      });
    }
  }

  pdf.save(`${getSafeFileName(fileNameBase)}.pdf`);
}

/**
 * 3) Layered Photoshop PSD export for a single student ID card (300 DPI)
 * Each visual component (Background, Shapes, Logo/Header, Photo, ID/Text, QR, Footer) is a separate editable layer!
 */
export async function downloadSingleIdCardPsd(
  student: Student,
  settings: SchoolSettings
): Promise<void> {
  const assets = await loadCardAssets(student, settings);
  const gapPx = 80;
  const padPx = 60;
  const cardPxW = mmToPx(CARD_WIDTH_MM, 300); // 638 px
  const cardPxH = mmToPx(CARD_HEIGHT_MM, 300); // 1016 px
  const docW = padPx * 2 + cardPxW * 2 + gapPx;
  const docH = padPx * 2 + cardPxH;

  const makeFrontLayer = (
    name: string,
    drawFn: (ctx: CanvasRenderingContext2D) => void
  ): Layer => {
    const { canvas, ctx } = createScaledCanvas(
      CARD_DESIGN_W,
      CARD_DESIGN_H,
      cardPxW,
      cardPxH
    );
    ctx.save();
    drawRoundedRectPath(ctx, 0, 0, CARD_DESIGN_W, CARD_DESIGN_H, 12, 12, 12, 12);
    ctx.clip();
    drawFn(ctx);
    ctx.restore();
    return { name, left: padPx, top: padPx, canvas };
  };

  const makeBackLayer = (
    name: string,
    drawFn: (ctx: CanvasRenderingContext2D) => void
  ): Layer => {
    const { canvas, ctx } = createScaledCanvas(
      CARD_DESIGN_W,
      CARD_DESIGN_H,
      cardPxW,
      cardPxH
    );
    ctx.save();
    drawRoundedRectPath(ctx, 0, 0, CARD_DESIGN_W, CARD_DESIGN_H, 12, 12, 12, 12);
    ctx.clip();
    drawFn(ctx);
    ctx.restore();
    return { name, left: padPx + cardPxW + gapPx, top: padPx, canvas };
  };

  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = docW;
  bgCanvas.height = docH;
  const bgCtx = bgCanvas.getContext('2d')!;
  bgCtx.fillStyle = '#ffffff';
  bgCtx.fillRect(0, 0, docW, docH);

  const psdBuffer = writePsd({
    width: docW,
    height: docH,
    children: [
      { name: 'White Background', canvas: bgCanvas },
      {
        name: `Front Side - ${student.name}`,
        opened: true,
        children: [
          makeFrontLayer('Card Base Gradient', (ctx) =>
            drawCardBackground(ctx, 0, 0, false)
          ),
          makeFrontLayer('Template Shapes (Teal & Gold)', (ctx) =>
            drawFrontShapes(ctx, 0, 0)
          ),
          makeFrontLayer('School Crest & Title', (ctx) =>
            drawFrontLogoAndHeader(ctx, 0, 0, assets)
          ),
          makeFrontLayer('Student Photo (Hexagon)', (ctx) =>
            drawFrontHexPhoto(ctx, 0, 0, student, assets)
          ),
          makeFrontLayer('ID Pill, Details & Principal', (ctx) =>
            drawFrontDetails(ctx, 0, 0, student, assets)
          ),
        ],
      },
      {
        name: `Back Side (QR) - ${student.studentId}`,
        opened: true,
        children: [
          makeBackLayer('Card Base Gradient', (ctx) =>
            drawCardBackground(ctx, 0, 0, false)
          ),
          makeBackLayer('Footer Band (Teal & Gold)', (ctx) =>
            drawBackShapes(ctx, 0, 0)
          ),
          makeBackLayer('QR Code', (ctx) => drawBackQrBox(ctx, 0, 0, assets)),
          makeBackLayer('Return Notice & Session', (ctx) =>
            drawBackReturnText(ctx, 0, 0, assets)
          ),
        ],
      },
    ],
  });

  triggerBlobDownload(
    new Blob([psdBuffer], { type: 'image/vnd.adobe.photoshop' }),
    `${getSafeFileName(student.studentId)}_ID_Card.psd`
  );
}

/**
 * 4) Layered A4 Photoshop PSD export containing up to 3 ID cards (300 DPI, 2480 × 3508 px)
 */
export async function downloadA4SheetPsd(
  pageStudents: Student[],
  settings: SchoolSettings,
  pageNumber = 1,
  totalPages = 1,
  fileNameBase = 'ID_Cards_A4_Page'
): Promise<void> {
  if (pageStudents.length === 0) return;

  const docW = mmToPx(A4_WIDTH_MM, 300); // 2480 px
  const docH = mmToPx(A4_HEIGHT_MM, 300); // 3508 px
  const cardPxW = mmToPx(CARD_WIDTH_MM, 300); // 638 px
  const cardPxH = mmToPx(CARD_HEIGHT_MM, 300); // 1016 px

  // Background layer
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = docW;
  bgCanvas.height = docH;
  const bgCtx = bgCanvas.getContext('2d')!;
  bgCtx.fillStyle = '#ffffff';
  bgCtx.fillRect(0, 0, docW, docH);

  // Guides layer (cut lines + fold lines + header)
  const guideCanvas = document.createElement('canvas');
  guideCanvas.width = docW;
  guideCanvas.height = docH;
  const gCtx = guideCanvas.getContext('2d')!;
  const schoolName = (settings.schoolName || settings.schoolNameBn || '').trim();

  gCtx.fillStyle = '#64748b';
  gCtx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  if (schoolName) {
    gCtx.fillText(schoolName, Math.round(12 * MM_TO_PX_300), Math.round(8 * MM_TO_PX_300));
  }
  gCtx.textAlign = 'right';
  gCtx.fillText(
    `A4 Sheet • Page ${pageNumber}/${totalPages} • 3 Cards/Page (54×86mm)`,
    docW - Math.round(12 * MM_TO_PX_300),
    Math.round(8 * MM_TO_PX_300)
  );
  gCtx.textAlign = 'left';

  const cardGroups: Layer[] = [];
  const slice = pageStudents.slice(0, CARDS_PER_A4_PAGE);

  for (let rIdx = 0; rIdx < slice.length; rIdx++) {
    const stu = slice[rIdx];
    const assets = await loadCardAssets(stu, settings);

    const topPx = Math.round(
      (SHEET_START_Y_MM + rIdx * (CARD_HEIGHT_MM + SHEET_ROW_GAP_MM)) * MM_TO_PX_300
    );
    const frontLeftPx = Math.round(SHEET_START_X_MM * MM_TO_PX_300);
    const backLeftPx = Math.round(
      (SHEET_START_X_MM + CARD_WIDTH_MM + SHEET_SIDE_GAP_MM) * MM_TO_PX_300
    );
    const rowW = Math.round((SHEET_ROW_W_MM + 3) * MM_TO_PX_300);
    const rowH = Math.round((CARD_HEIGHT_MM + 3) * MM_TO_PX_300);
    const padPx = Math.round(1.5 * MM_TO_PX_300);

    // Draw dashed crop + center fold guide
    gCtx.save();
    gCtx.strokeStyle = '#94a3b8';
    gCtx.lineWidth = 3;
    gCtx.setLineDash([18, 14]);
    gCtx.strokeRect(frontLeftPx - padPx, topPx - padPx, rowW, rowH);
    const foldX = Math.round(
      (SHEET_START_X_MM + CARD_WIDTH_MM + SHEET_SIDE_GAP_MM / 2) * MM_TO_PX_300
    );
    gCtx.beginPath();
    gCtx.moveTo(foldX, topPx - padPx);
    gCtx.lineTo(foldX, topPx + cardPxH + padPx);
    gCtx.stroke();
    gCtx.restore();

    gCtx.fillStyle = '#64748b';
    gCtx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    gCtx.fillText(
      `${stu.studentId} — ${stu.name}`,
      frontLeftPx,
      topPx + cardPxH + Math.round(4.2 * MM_TO_PX_300)
    );

    const frontCanvas = renderCardSideCanvas(
      'front',
      stu,
      assets,
      cardPxW,
      cardPxH,
      true
    );
    const backCanvas = renderCardSideCanvas(
      'back',
      stu,
      assets,
      cardPxW,
      cardPxH,
      true
    );

    cardGroups.push({
      name: `Card ${rIdx + 1} - ${stu.name} (${stu.studentId})`,
      opened: true,
      children: [
        {
          name: `${stu.studentId} Front`,
          left: frontLeftPx,
          top: topPx,
          canvas: frontCanvas,
        },
        {
          name: `${stu.studentId} Back (QR)`,
          left: backLeftPx,
          top: topPx,
          canvas: backCanvas,
        },
      ],
    });
  }

  const psdBuffer = writePsd({
    width: docW,
    height: docH,
    children: [
      { name: 'A4 White Background', canvas: bgCanvas },
      { name: 'Cut & Fold Guides', canvas: guideCanvas },
      ...cardGroups,
    ],
  });

  triggerBlobDownload(
    new Blob([psdBuffer], { type: 'image/vnd.adobe.photoshop' }),
    `${getSafeFileName(`${fileNameBase}_${pageNumber}`)}.psd`
  );
}
