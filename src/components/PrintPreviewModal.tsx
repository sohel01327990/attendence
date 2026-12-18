import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Printer,
  X,
} from 'lucide-react';
import {
  buildPrintableHtmlDocument,
  sanitizePrintFileName,
  type PrintJobOptions,
  type PrintOrientation,
} from '../services/printService';
import type { Language } from '../types/attendance';

interface PrintPreviewModalProps {
  job: PrintJobOptions;
  lang: Language;
  onClose: () => void;
}

export function PrintPreviewModal({
  job,
  lang,
  onClose,
}: PrintPreviewModalProps) {
  const [orientation, setOrientation] = useState<PrintOrientation>(
    job.orientation ?? 'portrait'
  );
  const [blobUrl, setBlobUrl] = useState<string>('');

  const { previewHtml, standaloneHtml } = useMemo(() => {
    const resolved: PrintJobOptions = { ...job, orientation };
    return {
      previewHtml: buildPrintableHtmlDocument(resolved, 'preview'),
      standaloneHtml: buildPrintableHtmlDocument(resolved, 'standalone'),
    };
  }, [job, orientation]);

  useEffect(() => {
    const blob = new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [standaloneHtml]);

  const fileName = sanitizePrintFileName(job.fileName || job.title);

  return (
    <div
      className="no-print fixed inset-0 z-[100] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={job.title}
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-6xl h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Printer className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {job.title}
              </h2>
              <p className="text-[11px] text-slate-500">
                {lang === 'bn'
                  ? 'প্রিন্ট প্রিভিউ ও পিডিএফ/প্রিন্ট এক্সপোর্ট'
                  : 'Print Preview & Printable Sheet Export'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Orientation Switch */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                  orientation === 'portrait'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {lang === 'bn' ? 'লম্বালম্বি' : 'Portrait'}
              </button>
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                  orientation === 'landscape'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {lang === 'bn' ? 'আড়াআড়ি' : 'Landscape'}
              </button>
            </div>

            {/* Download Printable HTML (Auto-launches Print Dialog on Open) */}
            {blobUrl && (
              <a
                href={blobUrl}
                download={fileName}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {lang === 'bn'
                    ? 'প্রিন্ট ফাইল ডাউনলোড'
                    : 'Download & Print'}
                </span>
              </a>
            )}

            {/* Open in New Tab */}
            {blobUrl && (
              <a
                href={blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-700" />
                <span>
                  {lang === 'bn' ? 'নতুন ট্যাবে প্রিন্ট' : 'Open Print Tab'}
                </span>
              </a>
            )}

            {/* Native Browser Print Button */}
            <button
              type="button"
              onClick={() => {
                try {
                  window.print();
                } catch {
                  // blocked inside sandboxed iframe
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সরাসরি প্রিন্ট' : 'Direct Print'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Helpful Info Banner */}
        <div className="px-4 sm:px-6 py-2.5 bg-amber-50 border-b border-amber-200/80 flex items-center gap-2.5 text-xs text-amber-950">
          <FileText className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            {lang === 'bn'
              ? 'প্রিভিউ ফ্রেম থেকে সরাসরি প্রিন্ট পপ-আপ ব্লক থাকলে "প্রিন্ট ফাইল ডাউনলোড" বাটনে ক্লিক করে ফাইলটি ওপেন করুন অথবা "নতুন ট্যাবে প্রিন্ট" ব্যবহার করুন — সাথে সাথেই প্রিন্ট/PDF ডায়ালগ চালু হবে।'
              : 'If the preview browser blocks the direct print dialog, click "Download & Print" and open the file (or use "Open Print Tab") to immediately launch Print / Save as PDF.'}
          </span>
        </div>

        {/* Live Print Preview Document */}
        <div className="flex-1 bg-slate-200/70 p-3 sm:p-5 overflow-hidden">
          <iframe
            title={job.title}
            srcDoc={previewHtml}
            className="w-full h-full bg-white rounded-xl border border-slate-300 shadow-sm"
          />
        </div>
      </div>
    </div>
  );
}
