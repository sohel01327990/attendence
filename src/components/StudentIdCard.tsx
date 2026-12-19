import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { SCHOOL_CREST_URL } from '../constants/assets';
import { formatClassDisplay } from '../constants/classes';
import { getT } from '../i18n/translations';
import {
  CARD_DESIGN_H,
  CARD_DESIGN_W,
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
} from '../services/idCardExportService';
import type { Language, SchoolSettings, Student } from '../types/attendance';

export {
  CARDS_PER_A4_PAGE,
  chunkStudentsForA4,
  downloadA4SheetPsd,
  downloadIdCardPng,
  downloadIdCardsA4Pdf,
  downloadSingleIdCardPsd,
} from '../services/idCardExportService';

interface StudentIdCardProps {
  student: Student;
  settings: SchoolSettings;
  lang: Language;
  /** 'cr80' renders at exact 54×86mm physical print size (3 cards fit per A4 page). */
  printSize?: 'preview' | 'cr80';
}

const TEAL = '#067E9C';
const GOLD = '#F8CB08';
const HEX_CLIP = 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)';

// 54mm at 96 CSS DPI = 204.094px; 204.094 / 270 = 0.7559
const CR80_SCALE = (CARD_WIDTH_MM * (96 / 25.4)) / CARD_DESIGN_W;

function formatDobDisplay(dob?: string): string {
  if (!dob || !dob.trim()) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim());
  if (match) {
    return `${match[3]}-${match[2]}-${match[1]}`;
  }
  return dob.trim();
}

export function StudentIdCard({
  student,
  settings,
  lang,
  printSize = 'preview',
}: StudentIdCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const t = getT(lang);
  const schoolName = (settings.schoolName || settings.schoolNameBn || 'School Name').trim();
  const schoolAddress = (settings.schoolAddress || '').trim();
  const schoolEmail = (settings.schoolEmail || '').trim();
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;
  const sessionLabel = settings.academicSession
    ? `Session ${settings.academicSession}`
    : 'Session 2026';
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

  const frontFace = (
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
        <polygon points="150,115 270,74 270,98 150,139" fill={GOLD} />
        <polygon points="0,0 270,0 270,76 28,167 0,98" fill={TEAL} />
        <path
          d="M 6,0 H 56 V 54 A 8,8 0 0 1 48,62 H 14 A 8,8 0 0 1 6,54 Z"
          fill={GOLD}
        />
        <rect x="0" y="393" width="270" height="37" fill={TEAL} />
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
  );

  const backFace = (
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
        <rect x="0" y="393" width="270" height="37" fill={TEAL} />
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
  );

  // Exact CR80 (54×86mm) layout used inside A4 3-Card Sheets
  if (printSize === 'cr80') {
    const scaledWrapperStyle = {
      width: `${CARD_WIDTH_MM}mm`,
      height: `${CARD_HEIGHT_MM}mm`,
    };
    const innerTransformStyle = {
      width: `${CARD_DESIGN_W}px`,
      height: `${CARD_DESIGN_H}px`,
      transform: `scale(${CR80_SCALE})`,
      transformOrigin: 'top left',
    };

    return (
      <div className="print-break-inside-avoid print-exact select-none">
        <div
          className="relative flex items-center justify-center border border-dashed border-slate-400 rounded-md"
          style={{ gap: '10mm', padding: '1mm 1.5mm' }}
        >
          <div className="relative overflow-hidden shrink-0" style={scaledWrapperStyle}>
            <div style={innerTransformStyle}>{frontFace}</div>
          </div>

          {/* Center fold / cut dashed guide */}
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 border-l border-dashed border-slate-400 pointer-events-none"
          />

          <div className="relative overflow-hidden shrink-0" style={scaledWrapperStyle}>
            <div style={innerTransformStyle}>{backFace}</div>
          </div>
        </div>
        <div className="flex items-center justify-between px-1 pt-[0.5mm] text-[6px] leading-tight font-medium text-slate-500 font-mono-tabular">
          <span className="truncate max-w-[78mm]">
            {student.studentId} — {student.name}
          </span>
          <span>54×86mm · FRONT / BACK</span>
        </div>
      </div>
    );
  }

  return (
    <div className="print-break-inside-avoid print-exact flex flex-col sm:flex-row items-center justify-center gap-5 select-none">
      {/* FRONT SIDE */}
      <div className="flex flex-col items-center gap-1.5">
        <span className="no-print text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          {t.students.idCardFront}
        </span>
        {frontFace}
      </div>

      {/* BACK SIDE (QR CODE) */}
      <div className="flex flex-col items-center gap-1.5">
        <span className="no-print text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          {t.students.idCardBack}
        </span>
        {backFace}
      </div>
    </div>
  );
}
