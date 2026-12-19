export type PrintOrientation = 'portrait' | 'landscape';

export interface PrintJobOptions {
  title: string;
  fileName?: string;
  element?: HTMLElement | null;
  orientation?: PrintOrientation;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function collectDocumentStyles(): string {
  const chunks: string[] = [];

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules;
      if (!rules) continue;
      const sheetCss: string[] = [];
      for (const rule of Array.from(rules)) {
        sheetCss.push(rule.cssText);
      }
      chunks.push(sheetCss.join('\n'));
    } catch {
      // Cross-origin stylesheet (e.g., Google Fonts) - keep via link tag below
    }
  }

  if (chunks.length === 0) {
    for (const styleEl of Array.from(document.querySelectorAll('style'))) {
      if (styleEl.textContent) {
        chunks.push(styleEl.textContent);
      }
    }
  }

  return chunks.join('\n');
}

function collectFontLinks(): string {
  const links: string[] = [];
  for (const linkEl of Array.from(document.querySelectorAll('link[rel="stylesheet"]'))) {
    const href = (linkEl as HTMLLinkElement).href;
    if (href && href.includes('fonts.googleapis.com')) {
      links.push(`<link rel="stylesheet" href="${escapeHtml(href)}" />`);
    }
  }
  return links.join('\n');
}

function clonePrintableNode(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;

  // Remove interactive/non-printable elements & decorative fixed overlays inside clone
  clone
    .querySelectorAll('.no-print, [aria-hidden="true"]')
    .forEach((el) => el.remove());

  // Make print-only sections visible on screen inside standalone preview/download
  clone.querySelectorAll('.print-only').forEach((el) => {
    el.classList.remove('hidden');
  });

  // Sync resolved <img> sources (handles base64 and relative URLs)
  const origImages = Array.from(source.querySelectorAll('img'));
  const cloneImages = Array.from(clone.querySelectorAll('img'));
  cloneImages.forEach((cloneImg, index) => {
    const origImg = origImages[index];
    if (origImg && origImg.src) {
      cloneImg.setAttribute('src', origImg.src);
    }
  });

  // Convert <canvas> elements to <img> snapshots
  const origCanvases = Array.from(source.querySelectorAll('canvas'));
  const cloneCanvases = Array.from(clone.querySelectorAll('canvas'));
  cloneCanvases.forEach((cloneCanvas, index) => {
    const origCanvas = origCanvases[index];
    if (!origCanvas) return;
    try {
      const img = document.createElement('img');
      img.src = origCanvas.toDataURL('image/png');
      img.className = cloneCanvas.className;
      cloneCanvas.replaceWith(img);
    } catch {
      // ignore tainted canvas
    }
  });

  // Replace <select> controls with crisp text badges so dropdown arrows don't print
  const origSelects = Array.from(source.querySelectorAll('select'));
  const cloneSelects = Array.from(clone.querySelectorAll('select'));
  cloneSelects.forEach((cloneSel, index) => {
    const origSel = origSelects[index];
    const selectedText =
      origSel?.options[origSel.selectedIndex]?.text ?? origSel?.value ?? '';
    const span = document.createElement('div');
    span.className =
      'px-3 py-1.5 text-sm font-semibold text-slate-900 border border-slate-200 rounded-lg bg-slate-50';
    span.textContent = selectedText;
    cloneSel.replaceWith(span);
  });

  // Replace <input> / <textarea> controls with readable text blocks
  const origInputs = Array.from(source.querySelectorAll('input'));
  const cloneInputs = Array.from(clone.querySelectorAll('input'));
  cloneInputs.forEach((cloneInp, index) => {
    const origInp = origInputs[index];
    if (!origInp) return;
    if (origInp.type === 'hidden') return;
    const div = document.createElement('div');
    div.className =
      'px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg bg-white min-h-[36px]';
    div.textContent = origInp.value || '—';
    cloneInp.replaceWith(div);
  });

  const origTextareas = Array.from(source.querySelectorAll('textarea'));
  const cloneTextareas = Array.from(clone.querySelectorAll('textarea'));
  cloneTextareas.forEach((cloneTa, index) => {
    const origTa = origTextareas[index];
    if (!origTa) return;
    const div = document.createElement('div');
    div.className =
      'px-3 py-2 text-sm text-slate-900 border border-slate-200 rounded-lg bg-white whitespace-pre-wrap';
    div.textContent = origTa.value || '—';
    cloneTa.replaceWith(div);
  });

  return clone;
}

export function buildPrintableHtmlDocument(
  options: PrintJobOptions,
  mode: 'preview' | 'standalone'
): string {
  const target =
    options.element ??
    (document.querySelector('main') as HTMLElement | null) ??
    document.body;

  const orientation: PrintOrientation = options.orientation ?? 'portrait';
  const cloned = clonePrintableNode(target);
  const isA4IdSheet = Boolean(cloned.querySelector('.a4-id-sheet'));
  const pageMargin = isA4IdSheet ? '5mm' : '10mm';
  const inlineCss = collectDocumentStyles();
  const fontLinks = collectFontLinks();
  const safeTitle = escapeHtml(options.title || 'Print Report');

  const standaloneToolbar =
    mode === 'standalone'
      ? `
      <div class="print-toolbar">
        <div class="print-toolbar-title">${safeTitle}</div>
        <button type="button" class="print-toolbar-btn" onclick="window.print()">
          Print / Save PDF
        </button>
      </div>`
      : '';

  const autoPrintScript =
    mode === 'standalone'
      ? `
      <script>
        window.addEventListener('load', function () {
          setTimeout(function () {
            try { window.print(); } catch (e) {}
          }, 350);
        });
      </script>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  ${fontLinks}
  <style>
    ${inlineCss}
  </style>
  <style>
    @page {
      size: ${orientation};
      margin: ${pageMargin};
    }
    html, body {
      background: #ffffff !important;
      color: #0f172a !important;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .print-sheet-wrapper {
      padding: 20px;
      max-width: 1200px;
      margin: 0 auto;
    }
    .no-print {
      display: none !important;
    }
    .print-only {
      display: block !important;
    }
    .overflow-x-auto {
      overflow: visible !important;
    }
    .sticky {
      position: static !important;
    }
    .print-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 20px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      position: sticky;
      top: 0;
      z-index: 50;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .print-toolbar-title {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
    }
    .print-toolbar-btn {
      padding: 8px 16px;
      border-radius: 8px;
      border: none;
      background: #047857;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .print-toolbar-btn:hover {
      background: #065f46;
    }
    @media print {
      .print-toolbar {
        display: none !important;
      }
      .print-sheet-wrapper {
        padding: 0 !important;
        max-width: none !important;
      }
      tr {
        break-inside: avoid;
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  ${standaloneToolbar}
  <div class="print-sheet-wrapper">
    ${cloned.outerHTML}
  </div>
  ${autoPrintScript}
</body>
</html>`;
}

/**
 * Attempts native window.print(). Returns true if the browser actually
 * triggered a print lifecycle (`beforeprint` event), false if blocked by a
 * sandboxed iframe (e.g., preview environments lacking allow-modals).
 */
export function attemptNativePrint(): Promise<boolean> {
  return new Promise((resolve) => {
    let beforePrintFired = false;

    const onBeforePrint = () => {
      beforePrintFired = true;
    };

    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    try {
      window.print();
    } catch {
      window.removeEventListener('beforeprint', onBeforePrint);
      resolve(false);
      return;
    }

    setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      resolve(beforePrintFired);
    }, 220);
  });
}

export function sanitizePrintFileName(raw: string): string {
  const base = raw
    .trim()
    .replace(/[^a-zA-Z0-9_\-\s]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 60);
  return `${base || 'print_report'}.html`;
}
