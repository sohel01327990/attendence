import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { SCHOOL_CREST_URL } from '../constants/assets';
import { formatClassDisplay } from '../constants/classes';
import { getT } from '../i18n/translations';
import type { Language, SchoolSettings, Student } from '../types/attendance';

interface StudentIdCardProps {
  student: Student;
  settings: SchoolSettings;
  lang: Language;
  compact?: boolean;
}

const TEAL = '#067E9C';
const GOLD = '#F8CB08';
const HEX_CLIP = 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)';

function formatDobDisplay(dob?: string): string {
  if (!dob || !dob.trim()) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim());
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  return dob.trim();
}

export function StudentIdCard({ student, settings, lang }: StudentIdCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const t = getT(lang);
  const schoolName = (settings.schoolName || settings.schoolNameBn || 'School Name').trim();
  const schoolAddress = (settings.schoolAddress || '').trim();
  const schoolEmail = (settings.schoolEmail || '').trim();
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;
  const sessionLabel = settings.academicSession ? `Session ${settings.academicSession}` : 'Session 2026';
  const departmentText = formatClassDisplay(student.className, student.section);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(student.studentId, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [student.studentId]);

  const detailRows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: 'STUDENT NAME', value: student.name },
    { label: 'DEPARTMENT', value: departmentText },
    { label: "FATHER'S NAME", value: student.fatherName },
    { label: 'DOB', value: formatDobDisplay(student.dob), mono: true },
    { label: 'BLOOD GROUP', value: student.bloodGroup || '—' },
    { label: 'MOBILE', value: student.guardianPhone, mono: true },
  ];

  const initials = student.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="print-break-inside-avoid print-exact flex flex-col sm:flex-row items-center justify-center gap-5 select-none">
      {/* FRONT SIDE */}
      <div className="flex flex-col items-center gap-1.5">
        <span className="no-print text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          {t.students.idCardFront}
        </span>

        <div
          className="print-exact relative w-[270px] h-[430px] rounded-xl overflow-hidden border border-slate-300 shadow-sm text-slate-950 shrink-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, #f8fafc 0%, #eaeef2 58%, #d6dce2 100%)',
          }}
        >
          {/* Template Geometric SVG Backdrop */}
          <svg
            viewBox="0 0 270 430"
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="none"
          >
            {/* Top-right gold diagonal ribbon */}
            <polygon points="150,115 270,74 270,98 150,139" fill={GOLD} />
            {/* Main top teal polygon */}
            <polygon points="0,0 270,0 270,76 28,167 0,98" fill={TEAL} />
            {/* Top-left gold crest tab */}
            <path
              d="M 6,0 H 56 V 54 A 8,8 0 0 1 48,62 H 14 A 8,8 0 0 1 6,54 Z"
              fill={GOLD}
            />
            {/* Bottom teal band */}
            <rect x="0" y="393" width="270" height="37" fill={TEAL} />
            {/* Bottom-left gold wedge */}
            <polygon points="0,393 77,393 52,430 0,430" fill={GOLD} />
          </svg>

          {/* Top-Left Crest Box */}
          <div className="absolute top-[10px] left-[11px] w-[40px] h-[44px] rounded-[5px] bg-white p-[2.5px] flex items-center justify-center shadow-2xs z-10 overflow-hidden">
            <img
              src={logoSrc}
              alt={schoolName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>

          {/* Top-Right School Name & Address */}
          <div className="absolute top-[9px] left-[61px] right-[8px] z-10 text-center text-white">
            <div className="text-[11px] font-extrabold leading-[1.2] tracking-tight uppercase line-clamp-2 drop-shadow-2xs">
              {schoolName}
            </div>
            {schoolAddress && (
              <div className="text-[7.5px] font-semibold leading-[1.2] tracking-wide uppercase text-white/95 mt-[2px] truncate">
                {schoolAddress}
              </div>
            )}
          </div>

          {/* Center Hexagonal Photo Frame */}
          <div
            className="absolute top-[60px] left-1/2 -translate-x-1/2 w-[124px] h-[136px] z-10 drop-shadow-xs"
            style={{ clipPath: HEX_CLIP, backgroundColor: '#ffffff' }}
          >
            <div
              className="w-full h-full p-[4px]"
              style={{ clipPath: HEX_CLIP, backgroundColor: '#ffffff' }}
            >
              <div
                className="w-full h-full overflow-hidden flex items-center justify-center bg-slate-100"
                style={{ clipPath: HEX_CLIP }}
              >
                {student.photoUrl ? (
                  <img
                    src={student.photoUrl}
                    alt={student.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <span className="text-2xl font-extrabold text-[#067E9C] tracking-wider">
                    {initials || 'ST'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* ID NO Gold Pill */}
          <div
            className="absolute top-[205px] left-1/2 -translate-x-1/2 w-[172px] h-[29px] rounded-lg z-10 flex items-center px-3 shadow-2xs"
            style={{ backgroundColor: GOLD }}
          >
            <span className="text-[12px] font-extrabold text-slate-950 tracking-tight font-mono-tabular uppercase truncate">
              ID NO: {student.studentId}
            </span>
          </div>

          {/* Student Details List */}
          <div className="absolute top-[252px] left-[16px] right-[12px] z-10 space-y-[4px]">
            {detailRows.map((row) => (
              <div
                key={row.label}
                className="grid grid-cols-[93px_8px_1fr] items-baseline text-[10.5px] leading-[1.28]"
              >
                <span className="font-extrabold text-slate-950 tracking-tight">
                  {row.label}
                </span>
                <span className="font-extrabold text-slate-950">:</span>
                <span
                  className={`font-bold text-slate-900 truncate ${
                    row.mono ? 'font-mono-tabular' : ''
                  }`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          {/* Bottom-Right Principal Signature Label */}
          <div className="absolute bottom-[9px] right-[18px] z-10 text-white text-[12px] font-extrabold tracking-wide">
            Principal
          </div>
        </div>
      </div>

      {/* BACK SIDE (QR CODE) */}
      <div className="flex flex-col items-center gap-1.5">
        <span className="no-print text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          {t.students.idCardBack}
        </span>

        <div
          className="print-exact relative w-[270px] h-[430px] rounded-xl overflow-hidden border border-slate-300 shadow-sm text-slate-950 shrink-0 flex flex-col justify-between"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, #f8fafc 0%, #eaeef2 58%, #d6dce2 100%)',
          }}
        >
          {/* Bottom Footer Geometric Band */}
          <svg
            viewBox="0 0 270 430"
            className="absolute inset-0 w-full h-full pointer-events-none"
            preserveAspectRatio="none"
          >
            {/* Bottom teal band */}
            <rect x="0" y="393" width="270" height="37" fill={TEAL} />
            {/* Bottom-left gold wedge */}
            <polygon points="0,393 77,393 52,430 0,430" fill={GOLD} />
          </svg>

          {/* Center QR Code Area */}
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 pt-6">
            <div className="w-[182px] h-[182px] rounded-2xl bg-white p-3 border-2 border-[#067E9C]/30 shadow-xs flex items-center justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR ${student.studentId}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-xs text-slate-400">QR</div>
              )}
            </div>
          </div>

          {/* Return & Scan Notice */}
          <div className="relative z-10 px-4 pb-14 text-center space-y-1">
            <div className="text-[9px] font-extrabold uppercase tracking-wide text-[#067E9C]">
              If found, please return to:
            </div>
            <div className="text-[9.5px] font-bold text-slate-900 leading-tight line-clamp-1">
              {schoolName}
            </div>
            {schoolAddress && (
              <div className="text-[8.5px] text-slate-600 leading-tight line-clamp-1">
                {schoolAddress}
              </div>
            )}
            {schoolEmail && (
              <div className="text-[8.5px] font-medium text-slate-600 leading-tight truncate">
                {schoolEmail}
              </div>
            )}
            <div className="text-[8px] font-semibold text-slate-500 pt-1">
              Scan this QR code at school gate for attendance
            </div>
          </div>

          {/* Back Bottom-Right Session */}
          <div className="absolute bottom-[10px] right-[16px] z-10 text-white text-[10px] font-bold tracking-wide uppercase">
            {sessionLabel}
          </div>
        </div>
      </div>
    </div>
  );
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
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

export async function downloadIdCardPng(
  student: Student,
  settings: SchoolSettings,
  _lang: Language
): Promise<void> {
  const schoolName = (settings.schoolName || settings.schoolNameBn || 'School Name').trim();
  const schoolAddress = (settings.schoolAddress || '').trim();
  const schoolEmail = (settings.schoolEmail || '').trim();
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;
  const sessionLabel = settings.academicSession
    ? `SESSION ${settings.academicSession}`
    : 'SESSION 2026';
  const departmentText = formatClassDisplay(student.className, student.section);

  const cardW = 270;
  const cardH = 430;
  const gap = 24;
  const pad = 16;
  const totalW = pad * 2 + cardW * 2 + gap;
  const totalH = pad * 2 + cardH;

  const scale = 3;
  const canvas = document.createElement('canvas');
  canvas.width = totalW * scale;
  canvas.height = totalH * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);

  // Sheet background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, totalW, totalH);

  const [crestImg, photoImg, qrUrl] = await Promise.all([
    loadImage(logoSrc),
    loadImage(student.photoUrl),
    QRCode.toDataURL(student.studentId, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'H',
      color: { dark: '#0f172a', light: '#ffffff' },
    }),
  ]);
  const qrImg = await loadImage(qrUrl);

  const drawCardBackground = (ox: number, oy: number) => {
    ctx.save();
    drawRoundedRectPath(ctx, ox, oy, cardW, cardH, 12, 12, 12, 12);
    ctx.clip();

    const grad = ctx.createRadialGradient(
      ox + cardW * 0.5,
      oy + cardH * 0.48,
      20,
      ox + cardW * 0.5,
      oy + cardH * 0.48,
      cardH * 0.65
    );
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(0.58, '#eaeef2');
    grad.addColorStop(1, '#d6dce2');
    ctx.fillStyle = grad;
    ctx.fillRect(ox, oy, cardW, cardH);
    ctx.restore();
  };

  // ==================== FRONT SIDE ====================
  const fx = pad;
  const fy = pad;
  drawCardBackground(fx, fy);

  ctx.save();
  drawRoundedRectPath(ctx, fx, fy, cardW, cardH, 12, 12, 12, 12);
  ctx.clip();

  // Top-right gold ribbon
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(fx + 150, fy + 115);
  ctx.lineTo(fx + 270, fy + 74);
  ctx.lineTo(fx + 270, fy + 98);
  ctx.lineTo(fx + 150, fy + 139);
  ctx.closePath();
  ctx.fill();

  // Main top teal polygon
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(fx + 270, fy);
  ctx.lineTo(fx + 270, fy + 76);
  ctx.lineTo(fx + 28, fy + 167);
  ctx.lineTo(fx, fy + 98);
  ctx.closePath();
  ctx.fill();

  // Top-left gold crest tab
  ctx.fillStyle = GOLD;
  drawRoundedRectPath(ctx, fx + 6, fy, 50, 62, 0, 0, 8, 8);
  ctx.fill();

  // Crest white box
  ctx.fillStyle = '#ffffff';
  drawRoundedRectPath(ctx, fx + 11, fy + 10, 40, 44, 5, 5, 5, 5);
  ctx.fill();
  if (crestImg) {
    ctx.drawImage(crestImg, fx + 14, fy + 13, 34, 38);
  }

  // School Name & Address
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '800 10.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  const nameLines = wrapTextLines(ctx, schoolName.toUpperCase(), 196, 2);
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, fx + 162, fy + 21 + idx * 13);
  });
  if (schoolAddress) {
    ctx.font = '600 7.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(
      schoolAddress.toUpperCase().slice(0, 44),
      fx + 162,
      fy + 21 + nameLines.length * 13 + 1
    );
  }
  ctx.textAlign = 'left';

  // Hexagonal Photo Frame
  const hexCx = fx + cardW / 2;
  const hexCy = fy + 128;
  ctx.fillStyle = '#ffffff';
  drawHexagonPath(ctx, hexCx, hexCy, 124, 136);
  ctx.fill();

  ctx.save();
  drawHexagonPath(ctx, hexCx, hexCy, 116, 128);
  ctx.clip();
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(hexCx - 60, hexCy - 66, 120, 132);
  if (photoImg) {
    const targetW = 116;
    const targetH = 128;
    const ratio = Math.max(targetW / photoImg.width, targetH / photoImg.height);
    const dw = photoImg.width * ratio;
    const dh = photoImg.height * ratio;
    ctx.drawImage(photoImg, hexCx - dw / 2, hexCy - targetH / 2, dw, dh);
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

  // ID NO Gold Pill
  ctx.fillStyle = GOLD;
  drawRoundedRectPath(ctx, fx + 49, fy + 205, 172, 29, 8, 8, 8, 8);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.font = '800 11.5px "JetBrains Mono", monospace';
  ctx.fillText(`ID NO: ${student.studentId}`.slice(0, 24), fx + 60, fy + 224);

  // Student Details List
  const rows: Array<{ label: string; value: string }> = [
    { label: 'STUDENT NAME', value: student.name },
    { label: 'DEPARTMENT', value: departmentText },
    { label: "FATHER'S NAME", value: student.fatherName },
    { label: 'DOB', value: formatDobDisplay(student.dob) },
    { label: 'BLOOD GROUP', value: student.bloodGroup || '—' },
    { label: 'MOBILE', value: student.guardianPhone },
  ];

  rows.forEach((row, idx) => {
    const ry = fy + 263 + idx * 19;
    ctx.fillStyle = '#020617';
    ctx.font = '800 10px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(row.label, fx + 16, ry);
    ctx.fillText(':', fx + 109, ry);
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 10px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(row.value.slice(0, 24), fx + 118, ry);
  });

  // Bottom Footer Band
  ctx.fillStyle = TEAL;
  ctx.fillRect(fx, fy + 393, cardW, 37);

  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(fx, fy + 393);
  ctx.lineTo(fx + 77, fy + 393);
  ctx.lineTo(fx + 52, fy + 430);
  ctx.lineTo(fx, fy + 430);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Principal', fx + cardW - 18, fy + 416);
  ctx.textAlign = 'left';

  ctx.restore();

  // Front border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, fx + 0.5, fy + 0.5, cardW - 1, cardH - 1, 12, 12, 12, 12);
  ctx.stroke();

  // ==================== BACK SIDE (QR CODE) ====================
  const bx = pad + cardW + gap;
  const by = pad;
  drawCardBackground(bx, by);

  ctx.save();
  drawRoundedRectPath(ctx, bx, by, cardW, cardH, 12, 12, 12, 12);
  ctx.clip();

  // Center QR Box
  ctx.fillStyle = '#ffffff';
  drawRoundedRectPath(ctx, bx + 44, by + 62, 182, 182, 16, 16, 16, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(6, 126, 156, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (qrImg) {
    ctx.drawImage(qrImg, bx + 56, by + 74, 158, 158);
  }

  // Return instructions
  ctx.textAlign = 'center';
  ctx.fillStyle = TEAL;
  ctx.font = '800 9px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('IF FOUND, PLEASE RETURN TO:', bx + cardW / 2, by + 298);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 9.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.fillText(schoolName.slice(0, 38), bx + cardW / 2, by + 314);

  if (schoolAddress) {
    ctx.fillStyle = '#475569';
    ctx.font = '500 8.5px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    ctx.fillText(schoolAddress.slice(0, 42), bx + cardW / 2, by + 328);
  }
  if (schoolEmail) {
    ctx.fillStyle = '#475569';
    ctx.font = '500 8.5px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(schoolEmail.slice(0, 42), bx + cardW / 2, by + 342);
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Scan this QR code at school gate for attendance', bx + cardW / 2, by + 362);
  ctx.textAlign = 'left';

  // Bottom Footer Band
  ctx.fillStyle = TEAL;
  ctx.fillRect(bx, by + 393, cardW, 37);

  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(bx, by + 393);
  ctx.lineTo(bx + 77, by + 393);
  ctx.lineTo(bx + 52, by + 430);
  ctx.lineTo(bx, by + 430);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'right';
  ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(sessionLabel, bx + cardW - 16, by + 415);
  ctx.textAlign = 'left';

  ctx.restore();

  // Back border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  drawRoundedRectPath(ctx, bx + 0.5, by + 0.5, cardW - 1, cardH - 1, 12, 12, 12, 12);
  ctx.stroke();

  const link = document.createElement('a');
  link.download = `${student.studentId}_ID_Card.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
