/**
 * YT to PDF - Exporter Engine
 * Compiles extracted slide decks into PowerPoint (.pptx), PDF (.pdf), and ZIP archives.
 */

(function (global) {
  'use strict';

  function sanitizeFilename(name) {
    return (name || 'presentation_slides')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 80);
  }

  function dataUrlToBlob(dataUrl) {
    const arr = dataUrl.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2000);
  }

  /**
   * Exports slides array to a PowerPoint (.pptx) file.
   * @param {Array<{dataUrl: string, timestamp: number, formattedTime: string}>} slides
   * @param {string} title
   * @returns {Promise<void>}
   */
  async function exportToPPTX(slides, title = 'YouTube Presentation') {
    if (!slides || slides.length === 0) {
      throw new Error('No slides to export');
    }

    const PptxGen = global.PptxGenJS || (typeof window !== 'undefined' ? window.PptxGenJS : null);
    if (!PptxGen) {
      throw new Error('PptxGenJS library not loaded');
    }

    const pptx = new PptxGen();
    pptx.title = title;
    pptx.layout = 'LAYOUT_16x9';

    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      const slide = pptx.addSlide();
      
      // Add full bleed slide image
      slide.addImage({
        data: s.dataUrl,
        x: 0,
        y: 0,
        w: '100%',
        h: '100%'
      });

      // Add timestamp note for presenter
      slide.addNotes(`Slide captured from video at ${s.formattedTime || '00:00'}`);
    }

    const cleanTitle = sanitizeFilename(title);
    const filename = `${cleanTitle}_slides.pptx`;
    await pptx.writeFile({ fileName: filename });
  }

  /**
   * Exports slides array to a PDF document.
   * @param {Array<{dataUrl: string, timestamp: number, formattedTime: string, width?: number, height?: number}>} slides
   * @param {string} title
   * @returns {Promise<void>}
   */
  async function exportToPDF(slides, title = 'YouTube Presentation') {
    if (!slides || slides.length === 0) {
      throw new Error('No slides to export');
    }

    const jsPDFClass = (global.jspdf && global.jspdf.jsPDF) || (typeof window !== 'undefined' && window.jspdf && window.jspdf.jsPDF) || global.jsPDF;
    if (!jsPDFClass) {
      throw new Error('jsPDF library not loaded');
    }

    // Default to standard 16:9 widescreen PDF dimensions (in mm: 297mm x 167.06mm or landscape A4)
    const pdf = new jsPDFClass({
      orientation: 'landscape',
      unit: 'mm',
      format: [297, 167.06]
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      if (i > 0) {
        pdf.addPage([pageWidth, pageHeight], 'landscape');
      }

      pdf.addImage(s.dataUrl, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
    }

    const cleanTitle = sanitizeFilename(title);
    const filename = `${cleanTitle}_slides.pdf`;
    pdf.save(filename);
  }

  /**
   * Exports slides array to a ZIP containing all images.
   * @param {Array<{dataUrl: string, timestamp: number, formattedTime: string}>} slides
   * @param {string} title
   * @returns {Promise<void>}
   */
  async function exportToZIP(slides, title = 'YouTube Presentation') {
    if (!slides || slides.length === 0) {
      throw new Error('No slides to export');
    }

    const JSZipClass = global.JSZip || (typeof window !== 'undefined' ? window.JSZip : null);
    if (!JSZipClass) {
      throw new Error('JSZip library not loaded');
    }

    const zip = new JSZipClass();
    const cleanTitle = sanitizeFilename(title);
    const folder = zip.folder(cleanTitle);

    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      const base64Data = s.dataUrl.replace(/^data:image\/(png|jpeg|jpg);base64,/, '');
      const timeStr = (s.formattedTime || '00-00').replace(/:/g, '-');
      const filename = `slide_${String(i + 1).padStart(2, '0')}_[${timeStr}].jpg`;
      folder.file(filename, base64Data, { base64: true });
    }

    const content = await zip.generateAsync({ type: 'blob' });
    triggerDownload(content, `${cleanTitle}_slides.zip`);
  }

  /**
   * Writes a PNG image blob to the clipboard, with fallback to dataURL text.
   * @param {Blob} blob
   * @param {string} [fallbackDataUrl]
   * @returns {Promise<boolean>}
   */
  async function writeBlobToClipboard(blob, fallbackDataUrl = '') {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      return true;
    } catch (err) {
      console.warn('Direct binary clipboard copy failed:', err);
      if (fallbackDataUrl) {
        try {
          await navigator.clipboard.writeText(fallbackDataUrl);
          return true;
        } catch (e) {
          return false;
        }
      }
      return false;
    }
  }

  /**
   * Copies a single slide image to the system clipboard (for OneNote / Notion paste).
   * @param {string} dataUrl
   * @returns {Promise<boolean>}
   */
  async function copySlideToClipboard(dataUrl) {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Failed to create PNG blob');

      return await writeBlobToClipboard(blob, dataUrl);
    } catch (err) {
      console.warn('Slide clipboard copy failed:', err);
      try {
        await navigator.clipboard.writeText(dataUrl);
        return true;
      } catch (e) {
        return false;
      }
    }
  }

  /**
   * Captures the current frame from an HTML5 video element directly to the system clipboard as a PNG image.
   * @param {HTMLVideoElement} video
   * @returns {Promise<boolean>}
   */
  async function copyVideoFrameToClipboard(video) {
    if (!video || !video.videoWidth || !video.videoHeight) {
      throw new Error('Video element not ready or invalid dimensions');
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Failed to create PNG blob');

    return await writeBlobToClipboard(blob, canvas.toDataURL('image/png'));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Builds the print document HTML for the given slides and print preferences.
   * Designed to minimize white borders across virtual printers (e.g., OneNote)
   * and PDF exports without clipping slide content.
   *
   * @param {Array<{dataUrl: string, timestamp?: number, formattedTime?: string}>} slides
   * @param {string} [title]
   * @param {{layout?: '1_per_page'|'2_per_page', marginMode?: 'borderless'|'legacy_safe'|'browser', showFooter?: boolean}} [options]
   * @returns {string}
   */
  function buildPrintDocumentHtml(slides, title = 'YouTube Presentation', options = {}) {
    const cleanTitle = escapeHtml(sanitizeFilename(title));
    const layout = options && options.layout === '2_per_page' ? '2_per_page' : '1_per_page';
    const marginMode = (options && (options.marginMode === 'legacy_safe' || options.marginMode === 'browser'))
      ? options.marginMode
      : 'borderless';
    const showFooter = Boolean(options && options.showFooter === true);
    const isPortrait = layout === '2_per_page';

    let pageMarginCss = 'margin: 0;';
    if (marginMode === 'legacy_safe') {
      // Exact measured ImageableArea hardware margins of legacy "Send to Microsoft OneNote 16 Driver"
      // Landscape Letter: T=28px (7.41mm), R=56px (14.82mm), B=44px (11.64mm), L=24px (6.35mm)
      // Portrait Letter:  T=36px (9.53mm), R=28px (7.41mm),  B=28px (7.41mm),  L=36px (9.53mm)
      pageMarginCss = isPortrait
        ? 'margin: 9.6mm 7.5mm 7.5mm 9.6mm;'
        : 'margin: 7.5mm 15mm 12mm 6.5mm;';
    } else if (marginMode === 'browser') {
      pageMarginCss = '';
    }

    let pagesHtml = '';
    if (isPortrait) {
      const chunks = [];
      for (let i = 0; i < slides.length; i += 2) {
        chunks.push(slides.slice(i, i + 2).map((s, offset) => ({ slide: s, idx: i + offset })));
      }
      pagesHtml = chunks.map((chunk) => `
        <div class="print-slide-page">
          ${chunk.map(({ slide, idx }) => `
            <div class="print-slide-slot">
              <img class="print-slide-img" src="${slide.dataUrl}" alt="Slide ${idx + 1}" />
              ${showFooter ? `<div class="print-slide-footer">Slide ${idx + 1} (${escapeHtml(slide.formattedTime || '00:00')})</div>` : ''}
            </div>
          `).join('')}
        </div>
      `).join('');
    } else {
      pagesHtml = slides.map((s, idx) => `
        <div class="print-slide-page">
          <img class="print-slide-img" src="${s.dataUrl}" alt="Slide ${idx + 1}" />
          ${showFooter ? `<div class="print-slide-footer">Slide ${idx + 1} (${escapeHtml(s.formattedTime || '00:00')})</div>` : ''}
        </div>
      `).join('');
    }

    const layoutCss = isPortrait
      ? `
          .print-slide-page {
            width: 100vw;
            height: 100vh;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 1.5mm;
            position: relative;
            page-break-after: always;
            break-after: page;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .print-slide-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          .print-slide-slot {
            width: 100%;
            max-height: calc(50% - 0.75mm);
            flex: 0 1 auto;
            min-height: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            overflow: hidden;
          }
          .print-slide-img {
            display: block;
            width: 100%;
            height: auto;
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            border-radius: 0;
          }
      `
      : `
          .print-slide-page {
            width: 100vw;
            height: 100vh;
            overflow: hidden;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            page-break-after: always;
            break-after: page;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .print-slide-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          .print-slide-img {
            display: block;
            width: 100%;
            height: 100%;
            max-width: 100%;
            max-height: 100%;
            object-fit: contain;
            border-radius: 0;
          }
      `;

    const footerCss = showFooter
      ? `
          .print-slide-footer {
            position: absolute;
            right: 2mm;
            bottom: 1mm;
            font-size: 9px;
            line-height: 1;
            color: #666666;
          }
      `
      : '';

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${cleanTitle} - Slides</title>
        <style>
          @page {
            size: ${isPortrait ? 'portrait' : 'landscape'};
            ${pageMarginCss}
          }
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          html, body {
            width: 100%;
            height: 100%;
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #000000;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
          }
          ${layoutCss}
          ${footerCss}
        </style>
      </head>
      <body>
        ${pagesHtml}
      </body>
      </html>
    `;
  }

  /**
   * Opens the browser print dialog with border-minimized formatted slide deck pages.
   * Supports full-bleed 1-slide-per-page landscape or compact 2-slides-per-page portrait
   * layouts, plus borderless, legacy OneNote safe, or browser-controlled margin modes.
   * @param {Array<{dataUrl: string, timestamp: number, formattedTime: string}>} slides
   * @param {string} [title]
   * @param {{layout?: '1_per_page'|'2_per_page', marginMode?: 'borderless'|'legacy_safe'|'browser', showFooter?: boolean}} [options]
   * @returns {Promise<void>}
   */
  async function printSlides(slides, title = 'YouTube Presentation', options = {}) {
    if (!slides || slides.length === 0) {
      throw new Error('No slides to print');
    }

    const isPortrait = options && options.layout === '2_per_page';

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-9999px';
    iframe.style.top = '0';
    iframe.style.width = isPortrait ? '793px' : '1122px';
    iframe.style.height = isPortrait ? '1122px' : '793px';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';

    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    const html = buildPrintDocumentHtml(slides, title, options);

    doc.open();
    doc.write(html);
    doc.close();

    // Wait for all slide images in iframe to finish loading
    const images = doc.querySelectorAll('img');
    const promises = Array.from(images).map(img => {
      if (img.complete) return Promise.resolve();
      return new Promise(resolve => {
        img.onload = resolve;
        img.onerror = resolve;
      });
    });

    await Promise.all(promises);

    // Let the renderer finish painting
    await new Promise(r => setTimeout(r, 200));

    let cleanedUp = false;
    const cleanupIframe = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    if (typeof iframe.contentWindow.addEventListener === 'function') {
      iframe.contentWindow.addEventListener('afterprint', cleanupIframe, { once: true });
    }

    iframe.contentWindow.focus();
    iframe.contentWindow.print();

    // Fallback cleanup in case afterprint does not fire
    const cleanupTimer = setTimeout(cleanupIframe, 60000);
    if (cleanupTimer && typeof cleanupTimer.unref === 'function') {
      cleanupTimer.unref();
    }
  }

  const SlideExporter = {
    sanitizeFilename,
    exportToPPTX,
    exportToPDF,
    exportToZIP,
    buildPrintDocumentHtml,
    printSlides,
    copySlideToClipboard,
    copyVideoFrameToClipboard
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SlideExporter;
  } else {
    global.SlideExporter = SlideExporter;
  }
})(typeof window !== 'undefined' ? window : globalThis);
