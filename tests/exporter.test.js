const assert = require('assert');
const SlideExporter = require('../src/content/exporter.js');

console.log('=== Running SlideExporter Tests ===\n');

// Test 1: SlideExporter exposes copyVideoFrameToClipboard and copySlideToClipboard
{
  assert.strictEqual(typeof SlideExporter.copyVideoFrameToClipboard, 'function', 'copyVideoFrameToClipboard must be a function');
  assert.strictEqual(typeof SlideExporter.copySlideToClipboard, 'function', 'copySlideToClipboard must be a function');
  console.log('✔ Test 1 Passed: Exporter methods are properly defined and exported');
}

(async () => {
  // Test 2: copyVideoFrameToClipboard rejects if video is missing or invalid
  await assert.rejects(
    async () => { await SlideExporter.copyVideoFrameToClipboard(null); },
    /Video element not ready/
  );

  await assert.rejects(
    async () => { await SlideExporter.copyVideoFrameToClipboard({ videoWidth: 0, videoHeight: 0 }); },
    /Video element not ready/
  );
  console.log('✔ Test 2 Passed: Invalid video element input is safely rejected');
  let clipboardWritten = false;
  let canvasDrawn = false;

  // Mock global document & navigator for Node test environment
  global.document = {
    createElement: (tag) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ({
            drawImage: (video, x, y, w, h) => {
              canvasDrawn = true;
            }
          }),
          toBlob: (cb, mime) => {
            cb({ type: mime, size: 1234 });
          },
          toDataURL: () => 'data:image/png;base64,mock'
        };
      }
      return {};
    }
  };

  global.ClipboardItem = class ClipboardItem {
    constructor(data) {
      this.data = data;
    }
  };

  Object.defineProperty(global, 'navigator', {
    value: {
      clipboard: {
        write: async (items) => {
          clipboardWritten = true;
          assert.ok(items[0].data['image/png'], 'ClipboardItem must contain image/png');
        },
        writeText: async (text) => {}
      }
    },
    configurable: true,
    writable: true
  });

  const mockVideo = { videoWidth: 1920, videoHeight: 1080 };
  const ok = await SlideExporter.copyVideoFrameToClipboard(mockVideo);

  assert.strictEqual(ok, true, 'copyVideoFrameToClipboard should return true on success');
  assert.strictEqual(canvasDrawn, true, 'Frame must be drawn onto canvas');
  assert.strictEqual(clipboardWritten, true, 'PNG Blob must be written to navigator.clipboard');
  console.log('✔ Test 3 Passed: Video frame drawn and written to clipboard as PNG');

  // Test 4: Graceful fallback to writeText if write fails
  let fallbackTextWritten = false;
  global.navigator.clipboard.write = async () => {
    throw new Error('Clipboard permissions denied');
  };
  global.navigator.clipboard.writeText = async (text) => {
    fallbackTextWritten = true;
    assert.strictEqual(text, 'data:image/png;base64,mock');
  };

  const fallbackOk = await SlideExporter.copyVideoFrameToClipboard(mockVideo);
  assert.strictEqual(fallbackOk, true, 'Fallback should return true if writeText succeeds');
  assert.strictEqual(fallbackTextWritten, true, 'writeText must be called as fallback');
  console.log('✔ Test 4 Passed: Fallback to writeText functions as expected');

  // Test 5: printSlides rejects empty slides and generates borderless full-bleed landscape layout by default
  await assert.rejects(
    async () => { await SlideExporter.printSlides([]); },
    /No slides to print/
  );

  let docWritten = '';
  let printCalled = false;
  let focusCalled = false;
  let iframeAppended = false;

  const mockIframe = {
    style: {},
    parentNode: {
      removeChild: () => {}
    },
    contentWindow: {
      document: {
        open: () => {},
        write: (html) => { docWritten += html; },
        close: () => {},
        querySelectorAll: () => []
      },
      focus: () => { focusCalled = true; },
      print: () => { printCalled = true; }
    }
  };

  const origCreateElement = global.document.createElement;
  global.document.createElement = (tag) => {
    if (tag === 'iframe') {
      return mockIframe;
    }
    return origCreateElement(tag);
  };
  global.document.body = {
    appendChild: (elem) => {
      if (elem === mockIframe) iframeAppended = true;
    }
  };

  await SlideExporter.printSlides([
    { dataUrl: 'data:image/png;base64,mockslide1', formattedTime: '01:23' }
  ], 'Test <Video>');

  assert.strictEqual(iframeAppended, true, 'Print iframe must be appended to document.body');
  assert.strictEqual(mockIframe.style.width, '1122px', 'Landscape print iframe must have landscape width');
  assert.strictEqual(mockIframe.style.height, '793px', 'Landscape print iframe must have landscape height');
  assert.strictEqual(focusCalled, true, 'iframe contentWindow.focus() must be called');
  assert.strictEqual(printCalled, true, 'iframe contentWindow.print() must be called');
  assert.ok(docWritten.includes('size: landscape;'), 'Default print styles must specify landscape orientation');
  assert.ok(docWritten.includes('margin: 0;'), 'Default borderless print styles must set 0 page margins');
  assert.ok(docWritten.includes('width: 100vw;'), 'Slide page container must span full printable width');
  assert.ok(docWritten.includes('height: 100vh;'), 'Slide page container must span full printable height');
  assert.ok(!docWritten.includes('max-height: 185mm;'), 'Must not cap slide height at 185mm (breaks Legal/Tabloid/A3)');
  assert.ok(!docWritten.includes('width: 96.5%;'), 'Must not shrink borderless slides to 96.5% width');
  assert.ok(!docWritten.includes('border-radius: 4px;'), 'Must not add white rounded-corner notches');
  assert.ok(!docWritten.includes('<div class="print-slide-footer">'), 'Footer should be omitted by default for minimal borders');
  assert.ok(docWritten.includes('break-inside: avoid;'), 'Slide pages must avoid break-inside');
  assert.ok(!docWritten.includes('<title>Test <Video>'), 'Document title must escape HTML characters');
  console.log('✔ Test 5 Passed: printSlides defaults to borderless full-bleed landscape layout');

  // Test 6: buildPrintDocumentHtml supports 2-slides-per-page portrait layout
  assert.strictEqual(typeof SlideExporter.buildPrintDocumentHtml, 'function', 'buildPrintDocumentHtml must be exported');
  {
    const threeSlides = [
      { dataUrl: 'data:image/png;base64,s1', formattedTime: '00:10' },
      { dataUrl: 'data:image/png;base64,s2', formattedTime: '00:20' },
      { dataUrl: 'data:image/png;base64,s3', formattedTime: '00:30' }
    ];
    const html2up = SlideExporter.buildPrintDocumentHtml(threeSlides, 'Deck', {
      layout: '2_per_page',
      marginMode: 'borderless',
      showFooter: false
    });
    assert.ok(html2up.includes('size: portrait;'), '2_per_page layout must use portrait orientation');
    assert.ok(html2up.includes('margin: 0;'), '2_per_page borderless must set margin: 0');
    const pageMatches = html2up.match(/<div class="print-slide-page">/g) || [];
    const slotMatches = html2up.match(/<div class="print-slide-slot">/g) || [];
    assert.strictEqual(pageMatches.length, 2, '3 slides in 2_per_page layout must produce exactly 2 print pages');
    assert.strictEqual(slotMatches.length, 3, 'All 3 slides must be rendered inside slide slots');

    docWritten = '';
    await SlideExporter.printSlides(threeSlides, 'Deck', { layout: '2_per_page' });
    assert.strictEqual(mockIframe.style.width, '793px', 'Portrait print iframe must have portrait width');
    assert.strictEqual(mockIframe.style.height, '1122px', 'Portrait print iframe must have portrait height');
    console.log('✔ Test 6 Passed: 2_per_page portrait layout chunks slides cleanly');
  }

  // Test 7: legacy_safe and browser margin modes + optional showFooter
  {
    const oneSlide = [{ dataUrl: 'data:image/png;base64,s1', formattedTime: '05:29' }];
    const legacyLand = SlideExporter.buildPrintDocumentHtml(oneSlide, 'Deck', {
      layout: '1_per_page',
      marginMode: 'legacy_safe',
      showFooter: true
    });
    assert.ok(legacyLand.includes('margin: 7.5mm 15mm 12mm 6.5mm;'), 'Legacy landscape safe margins must match OneNote 16 Letter ImageableArea');
    assert.ok(legacyLand.includes('<div class="print-slide-footer">Slide 1 (05:29)</div>'), 'showFooter: true must render slide caption');
    assert.ok(legacyLand.includes('position: absolute;'), 'Footer must be positioned absolutely so it never shrinks the slide');

    const legacyPort = SlideExporter.buildPrintDocumentHtml(oneSlide, 'Deck', {
      layout: '2_per_page',
      marginMode: 'legacy_safe'
    });
    assert.ok(legacyPort.includes('margin: 9.6mm 7.5mm 7.5mm 9.6mm;'), 'Legacy portrait safe margins must match OneNote 16 Portrait Letter ImageableArea');

    const browserMode = SlideExporter.buildPrintDocumentHtml(oneSlide, 'Deck', {
      layout: '1_per_page',
      marginMode: 'browser'
    });
    const pageRuleMatch = browserMode.match(/@page\s*\{([^}]*)\}/);
    assert.ok(pageRuleMatch, '@page rule must exist');
    assert.ok(pageRuleMatch[1].includes('size: landscape;'), 'Browser margin mode must still specify orientation');
    assert.ok(!pageRuleMatch[1].includes('margin:'), 'Browser margin mode must omit @page margin so Chrome Margins dropdown applies directly');
    console.log('✔ Test 7 Passed: legacy_safe, browser margin modes, and optional non-shrinking footer work correctly');
  }

  console.log('\n✅ All Exporter tests passed successfully!');
})();
