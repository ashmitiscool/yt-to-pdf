# 🏗️ Architecture & Codebase Structure Documentation

Welcome to the developer and architecture documentation for **YT to PDF**. This document provides an in-depth technical overview of the project's folder structure, architectural design, component interactions, data flows, and security model for developers and contributors.

---

## 📑 Table of Contents

1. [High-Level Architectural Overview](#1-high-level-architectural-overview)
2. [Folder & Directory Structure](#2-folder--directory-structure)
3. [Core Subsystems & Module Breakdown](#3-core-subsystems--module-breakdown)
   - [Content Script Orchestrator (`src/content/content.js`)](#content-script-orchestrator-srccontentcontentjs)
   - [Difference Hashing & Detection Engine (`src/content/detector.js`)](#difference-hashing--detection-engine-srccontentdetectorjs)
   - [Automated Video Scanner (`src/content/scanner.js`)](#automated-video-scanner-srccontentscannerjs)
   - [Interactive Slide Deck Drawer (`src/content/drawer.js` & `src/content/drawer/`)](#interactive-slide-deck-drawer-srccontentdrawerjs--srccontentdrawer)
   - [Document & Slide Exporter (`src/content/exporter.js`)](#document--slide-exporter-srccontentexporterjs)
   - [Toolbar Action Popup (`src/popup/`)](#toolbar-action-popup-srcpopup)
   - [Background Service Worker (`src/background/`)](#background-service-worker-srcbackground)
4. [Data Flows & Sequence Diagrams](#4-data-flows--sequence-diagrams)
   - [Manual Slide Snapshot Flow](#manual-slide-snapshot-flow)
   - [Automated Slide Scanner Flow](#automated-slide-scanner-flow)
   - [Slide Export Pipeline](#slide-export-pipeline)
5. [State Management & Storage Schema](#5-state-management--storage-schema)
6. [Security, Offline Isolation & Chrome Web Store Compliance](#6-security-offline-isolation--chrome-web-store-compliance)
7. [Developer & Build Workflows](#7-developer--build-workflows)

---

## 1. High-Level Architectural Overview

**YT to PDF** is architected as a **100% client-side, zero-latency Chrome Extension (Manifest V3)**. It captures presentation slides from YouTube HTML5 `<video>` elements, filters out noise (mouse pointers, speaker webcams, laser dots) using perceptual hashing and block variance, and compiles the extracted slides into **PDF**, **PowerPoint (`.pptx`)**, or **ZIP** archives directly inside the browser sandbox.

### Architecture Component Diagram

```mermaid
graph TD
    subgraph Browser_Context["Browser Context"]
        subgraph Toolbar_UI["Toolbar UI"]
            POP["Popup: src/popup/popup.html / .js"]
        end

        subgraph Options_UI["Options Context (New Tab)"]
            OPT["Settings Page: src/options/options.html / .js"]
        end

        subgraph Background_Context["Background Context"]
            SW["Service Worker: src/background/background.js"]
        end

        subgraph Content_Script_Context["YouTube Tab Content Script Context"]
            CS["Content Orchestrator: src/content/content.js"]
            DET["Detector Engine: src/content/detector.js"]
            SCN["Scanner Engine: src/content/scanner.js"]
            DRW["Slide Drawer UI: src/content/drawer.js & drawer/"]
            EXP["Exporter Engine: src/content/exporter.js"]
            CSS["Styles: src/styles/injected.css"]
            
            subgraph Vendor_Libs["Vendor Libraries (lib/)"]
                PDF["jsPDF: lib/jspdf.umd.min.js"]
                PPT["PptxGenJS: lib/pptxgen.bundle.js"]
                ZIP["JSZip: lib/jszip.min.js"]
            end
        end

        subgraph YouTube_DOM["YouTube Page DOM"]
            YDOM["YouTube Player & Controls"]
            YVID["HTML5 video Element"]
        end

        subgraph Chrome_APIs["Chrome APIs"]
            STOR[("chrome.storage.local")]
            TABS["chrome.tabs / runtime IPC"]
        end
    end

    %% Interactions
    POP -->|"chrome.tabs.sendMessage"| CS
    POP -->|"chrome.runtime.openOptionsPage"| OPT
    DRW -->|"OPEN_OPTIONS IPC"| SW
    SW -->|"chrome.runtime.openOptionsPage"| OPT
    OPT -->|"chrome.storage.local.set"| STOR
    STOR -.->|"chrome.storage.onChanged"| CS
    CS -->|"DOM Injection (Filtered Icons)"| YDOM
    CS -->|"Seeks / Reads Frames"| YVID
    SCN -->|"Captures Frames to Canvas"| YVID
    SCN -->|"Compares Frame Hashes"| DET
    SCN -->|"Emits New Slide"| DRW
    CS -->|"Manual Snap (Auto-Copy Optional)"| DRW
    CS -->|"Auto-Copy Frame Blob"| CLIP["System Clipboard"]
    DRW -->|"Saves / Restores Decks"| STOR
    DRW -->|"Triggers Export"| EXP
    EXP -->|"Renders Presentation"| PPT
    EXP -->|"Renders Document"| PDF
    EXP -->|"Bundles Images"| ZIP
    EXP -->|"Triggers Browser Download"| BrowserContext["Client File Download"]
```

---

## 2. Folder & Directory Structure

Below is the complete file and directory layout of the repository:

```
yt_to_ppt/
├── manifest.json                  # Manifest V3 extension configuration & permissions
├── package.json                   # Node package metadata, scripts, and dev dependencies
├── package-lock.json              # Locked dependency tree
├── README.md                      # End-user documentation and quick-start guide
├── CHANGELOG.md                   # Project changelog and release history
├── ARCHITECTURE.md                # Developer documentation (this document)
├── AGENTS.md                      # Workspace agent guidelines & architecture sync rules
├── LICENSE                        # Proprietary license terms
│
├── .agents/                       # Agent workflows & specialized skills
│   └── skills/
│       ├── chrome-store-compliance/ # CWS policy verification skill
│       └── graphify-architecture-lookup/ # Codebase graph query & architecture failsafe skill
│
├── docs/                          # In-depth technical guides & store references
│   ├── autoscan-modes-and-sensitivity-guide.md # Comprehensive guide on auto-scan modes & sensitivity combinations
│   ├── detector-engine.md         # Difference hashing & slide transition detection reference
│   └── troubleshooting-chrome-web-store-violations.md # CWS policy reference guide
│
├── dist/                          # Production distribution builds (.zip packages)
│   ├── yt-to-pdf-v1.0.0.zip
│   ├── yt-to-pdf-v1.0.1.zip
│   ├── yt-to-pdf-v1.0.2.zip
│   ├── yt-to-pdf-v1.1.0.zip
│   ├── yt-to-pdf-v1.1.1.zip
│   ├── yt-to-pdf-v1.2.0.zip
│   ├── yt-to-pdf-v1.2.1.zip
│   └── yt-to-pdf-v1.2.2.zip
│
├── icons/                         # Extension icons in standard resolutions
│   ├── icon16.png                 # 16x16 icon (favicon / context menus)
│   ├── icon48.png                 # 48x48 icon (extensions manager)
│   └── icon128.png                # 128x128 icon (Chrome Web Store / install dialog)
│
├── images/                        # Product screenshots & store assets
│   ├── AI Images/                 # Concept and promotional graphics
│   └── ...                        # Store showcase screenshots
│
├── lib/                           # Bundled third-party vendor dependencies (Zero CDN)
│   ├── jspdf.umd.min.js           # jsPDF library for client-side PDF document generation
│   ├── jszip.min.js               # JSZip library for image archive packaging
│   └── pptxgen.bundle.js          # PptxGenJS library for PowerPoint deck generation
│
├── scripts/                       # Developer toolchain and build automation
│   ├── audit_compliance.js        # Static analyzer auditing for Chrome Web Store policy compliance
│   ├── bump-version.js            # CLI and interactive version bumper updating manifest, package, and docs
│   ├── generate_icons.js          # Utility script to generate PNG icons via node-canvas
│   └── package.js                 # Packaging script producing clean, validated distribution zips
│
├── src/                           # Primary source code
│   ├── background/
│   │   └── background.js          # MV3 Background Service Worker lifecycle handler
│   │
│   ├── content/                   # Content scripts injected into YouTube watch pages
│   │   ├── content.js             # Content script entry point, DOM observer & event coordinator
│   │   ├── detector.js            # Difference hashing (dHash) & slide transition detection engine
│   │   ├── drawer/                # Modular subcomponents of Slide Deck Drawer
│   │   │   ├── card.js            # Slide card DOM renderer, drag-and-drop & actions
│   │   │   ├── icons.js           # SVG icon definitions for drawer and preview controls
│   │   │   ├── lightbox.js        # Full-screen continuous zoomable slide deck preview modal
│   │   │   └── storage.js         # IndexedDB deck persistence engine with LRU cache & fallback
│   │   ├── drawer.js              # Slide Deck drawer UI orchestrator & state coordinator
│   │   ├── exporter.js            # Multi-format export pipeline (PPTX, PDF, ZIP, Print)
│   │   └── scanner.js             # Automated frame seeker, scanner state machine & grabber
│   │
│   ├── options/                   # Extension settings page (opens in new tab)
│   │   ├── options.html           # Settings menu structure & toggles
│   │   ├── options.css            # Dark theme styles & toggle switch components
│   │   └── options.js             # Options controller & chrome.storage.local sync
│   │
│   ├── popup/                     # Browser action toolbar popup
│   │   ├── popup.html             # Popup structure & layout
│   │   ├── popup.css              # Popup styling & theme
│   │   └── popup.js               # Popup controller & tab IPC bridge
│   │
│   └── styles/
│       └── injected.css           # In-page styles for injected player buttons & drawer overlay
│
└── tests/                         # Algorithmic and UI test suite
    ├── bump.test.js               # Unit tests for CLI version bumping and semver parsing
    ├── detector.test.js           # Unit tests for perceptual hashing & transition detection
    ├── drawer.test.js             # Unit tests for slide selection, select/deselect all & deck curation
    ├── exporter.test.js           # Unit tests for clipboard frame export & fallback handling
    ├── options.test.js            # Unit tests for settings storage, defaults, migration & icon toggles
    └── scanner.test.js            # Unit tests for video seeking, startFrom bounds & time formatting
```

---

## 3. Core Subsystems & Module Breakdown

### Content Script Orchestrator (`src/content/content.js`)
- **Role**: Serves as the central manager running in the YouTube page context.
- **Responsibilities**:
  - **Single Injection Protection**: Guards against duplicate injection across Single Page Application (SPA) soft navigations using `window.__ytsnip_injected`.
  - **SPA Navigation Observer**: Listens to YouTube's custom navigation events (`yt-navigate-finish`) and URL changes to reload slide decks dynamically when the user changes videos without a page reload.
  - **Player Controls Injection**: Injects custom camera (Snap), clipboard (Screenshot to Clipboard), flash (Auto-Scan), and deck (Slide Deck) action buttons directly into YouTube's `.ytp-right-controls` bar.
  - **Keyboard Shortcut Routing**: Listens for global hotkeys (<kbd>Alt</kbd> + <kbd>S</kbd> for Snap, <kbd>Alt</kbd> + <kbd>C</kbd> for Screenshot to Clipboard, <kbd>Alt</kbd> + <kbd>A</kbd> for Auto-Scan, <kbd>Alt</kbd> + <kbd>D</kbd> for Drawer).
  - **IPC Message Dispatcher**: Handles messages sent from `popup.js` (`GET_STATUS`, `SNAP_SLIDE`, `COPY_FRAME`, `START_SCAN`, `OPEN_DRAWER`, `EXPORT_DECK`).

### Difference Hashing & Detection Engine (`src/content/detector.js`)
- **Role**: Algorithmic core responsible for detecting slide transitions while rejecting spurious noise.
- **Detailed Reference**: See [docs/detector-engine.md](docs/detector-engine.md) for full mathematical derivations, ITU-R BT.601 perceptual proofs, and API specifications.
- **Key Algorithms**:
  - **Luminance Normalization**: Converts RGB pixel values into grayscale luminance:
    $$\text{Luminance} = 0.299R + 0.587G + 0.114B$$
  - **64-Bit Difference Hash (`dHash`)**: Resamples video frames into a $9 \times 8$ grid and calculates gradient differences between adjacent horizontal pixels to generate a 64-bit binary fingerprint.
  - **Hamming Distance**: Fast bitwise comparison determining structural layout changes.
  - **Block-Level Color Variance ($16 \times 9$ Grid)**: Divides the frame into 144 sub-blocks, computing mean color delta and active region counts.
  - **Two-Tier Transition Classification (`classifyTransition`)**: Classifies visual differences into `MAJOR_TRANSITION` (new slide topic / layout switch), `INCREMENTAL_UPDATE` (bullet point addition, drawing, code typing on same slide), and `NO_CHANGE` (noise / cursor / laser pointer).
  - **Preset Sensitivity Thresholds**: Configurable `low`, `medium`, and `high` thresholds balancing precision versus recall.

### Automated Video Scanner (`src/content/scanner.js`)
- **Role**: High-speed, programmatic video seeker and automated slide extractor.
- **Key Mechanisms**:
  - **`captureVideoFrame(video, cropRect)`**: Captures the current video frame into an off-screen HTML5 `<canvas>` and produces optimized JPEG data URLs.
  - **Asynchronous Seek & Sync**: Seeks the HTML5 `<video>` element to specific timestamps and waits for `seeked` events before processing the frame.
  - **Flexible Scan Range (`startFrom`, `endAt`)**: Allows starting automated scan directly from the beginning (`0:00`) or from the active playback timestamp (`startFrom = video.currentTime`), calculating progress percentage and ETA strictly across the active scanning span.
  - **Progression State Machine**: Supports `start()`, `pause()`, `resume()`, and `stop()` with configurable sample step intervals (e.g., every 1, 2, or 5 seconds).
  - **Dual Capture Modes (`captureMode`)**:
    - `'final_only'` *(Default & Recommended)*: Updates active slide in-place upon `INCREMENTAL_UPDATE` and emits `onSlideUpdated`, guaranteeing exactly 1 final, fully populated slide per lecture topic.
    - `'all_steps'`: Captures each intermediate animation or bullet step as a separate slide entry.
  - **Progress Emitter**: Dispatches real-time percentage and slide count updates to the drawer UI and popup.

### Interactive Slide Deck Drawer (`src/content/drawer.js` & `src/content/drawer/`)
- **Role**: Rich, embedded UI allowing users to curate slides without leaving YouTube, organized into modular subcomponents:
  - **`src/content/drawer.js` (Orchestrator)**: Coordinates drawer DOM shell, options ribbon, scan banner, footer action bar, toast feedback system, slide collection state, and export pipeline.
  - **`src/content/drawer/storage.js` (`DeckStorage`)**: High-capacity IndexedDB engine (`YTSnipDB`) supporting LRU pruning (up to 15 concurrent video decks) and fallback to `chrome.storage.local`.
  - **`src/content/drawer/lightbox.js` (`SlideLightbox`)**: Google Drive / PDF Viewer style full-screen slide deck preview with continuous scrolling, floating toolbar, zoom controls, touch pinch gestures, requestAnimationFrame scroll-tracking, and keyboard navigation.
  - **`src/content/drawer/card.js` (`createSlideCard`)**: Individual thumbnail card DOM generator with drag-and-drop reordering, export selection toggling, and action buttons.
  - **`src/content/drawer/icons.js` (`ICONS`)**: Centralized SVG icon asset dictionary.
- **Features**:
  - **Card Grid Layout**: Visual gallery of all extracted slides displaying timestamps, slide index, selection checkbox toggles, and action buttons.
  - **In-Place Live Card Updating (`updateSlide`)**: Replaces the active slide thumbnail, timestamp, and metadata in-place during incremental updates without resetting scroll position or re-rendering the entire grid.
  - **Capture Mode Configuration**: Allows toggling between `Final Slides Only (Clean)` and `All Steps (Incremental)` directly in the Options Ribbon with automatic persistence in `chrome.storage.local`.
  - **Dual Scan Action Triggers**: Provides dedicated **Scan All (0:00)** and dynamic **From Current (XX:XX)** action buttons directly in the options ribbon, updating live with video playback.
  - **Continuous Zoomable Slide Deck Preview (`_showLightbox`)**: Clicking any slide thumbnail opens a full-screen, Google Drive / PDF Viewer style preview of all slides with:
    - **Floating Pill Toolbar (`.ytsnip-lightbox-toolbar`)**: Glassmorphism controls featuring active slide indicators (`<input> / Total`), prev/next navigation buttons, zoom out (`-`), zoom percentage reset (`100%`), zoom in (`+`), and close (`✖`).
    - **High-Performance Asynchronous Scroll Tracking**: Dynamically updates the toolbar page indicator via `requestAnimationFrame` using vertical scroll center offsets with early-break optimization to track the active slide with zero forced layout thrashing or uncoordinated reflows.
    - **Scroll Isolation & Boundary Protection**: Employs `overscroll-behavior: contain`, `scroll-behavior: auto !important`, and temporary background document body scroll locking (`document.body.style.overflow = 'hidden'`) to completely eliminate scroll chaining into the YouTube page and ensure fluid 60/120fps scrolling.
    - **Instantaneous Initial Slide Positioning**: Immediately jumps to the target slide on modal open (`goToSlide(targetIndex, false)`) to prevent programmatic smooth-scroll interpolation curves from colliding with incoming user mouse wheel ticks.
    - **Full Keyboard Navigation**: Supports hotkeys for zoom (<kbd>+</kbd>, <kbd>-</kbd>, <kbd>0</kbd>), slide skipping (<kbd>↑</kbd>/<kbd>↓</kbd>, <kbd>←</kbd>/<kbd>→</kbd>, <kbd>PageUp</kbd>/<kbd>PageDown</kbd>, <kbd>Home</kbd>/<kbd>End</kbd>), and dismissal (<kbd>Esc</kbd>).
  - **Timestamp Navigation**: Clicking on a thumbnail jumps the YouTube video directly to that moment.
  - **Slide Deck Curation**: Reorder via drag-and-drop, delete unwanted frames, copy slide images directly to the system clipboard, or duplicate slides.
  - **Scan Controls & Preferences**: Sensitivity picker, capture mode picker, scan step interval selector, and optional bounding-box cropping.
  - **Storage Synchronization**: Automatically persists decks to `chrome.storage.local` indexed by YouTube video ID with preserved slide selection states.
  - **Subtle Toast Feedback**: Includes compact, unobtrusive notification mode (`.ytsnip-toast-subtle`) for rapid actions like clipboard copying.

### Document & Slide Exporter (`src/content/exporter.js`)
- **Role**: Assembles extracted slide decks into user-requested document formats and provides clipboard copy utilities.
- **Export Capabilities**:
  - **Direct Frame to Clipboard (`copyVideoFrameToClipboard`)**: Captures the active `<video>` frame directly onto an offscreen canvas and writes a lossless `image/png` blob to `navigator.clipboard.write([ClipboardItem])` with dataURL text fallback.
  - **Slide Image to Clipboard (`copySlideToClipboard`)**: Copies an existing slide data URL to the system clipboard as a PNG blob.
  - **PowerPoint (`.pptx`)**: Uses `PptxGenJS` to construct a 16:9 widescreen slide deck with high-resolution slide images filling each slide canvas.
  - **PDF Document (`.pdf`)**: Uses `jsPDF` to compile a multi-page landscape PDF document matching standard presentation dimensions.
  - **Image Archive (`.zip`)**: Uses `JSZip` to bundle sequential JPEG/PNG images into a downloadable archive.
  - **Print Layout (`buildPrintDocumentHtml` / `printSlides`)**: Dynamically generates a border-minimized print document inside an off-screen iframe (cleaned up on `afterprint` with fallback timer) supporting two layouts (`1_per_page` landscape full-bleed `100vw × 100vh` `object-fit: contain` and `2_per_page` portrait stacked slides for minimal whitespace on default Letter paper), three margin modes (`borderless` `0mm` for `OneNote (Desktop) - Protected` / PDFs, `legacy_safe` calibrated to exact hardware `ImageableArea` margins of legacy `Send to Microsoft OneNote 16 Driver`, and `browser` delegating margins to Chrome's Print Preview dropdown), plus an optional non-shrinking absolute-positioned slide timestamp footer.

### Toolbar Action Popup (`src/popup/`)
- **Role**: Browser extension toolbar popup interface.
- **Components**:
  - `popup.html`: Markup for status indicators, active video title, slide counter, settings shortcut button, and quick action buttons including dual **Auto-Scan All (from 0:00)** and **Auto-Scan From Current (XX:XX)**.
  - `popup.css`: Extension popup theme matching modern design standards.
  - `popup.js`: Queries the active tab, verifies YouTube watch page state, queries active video timestamp via `GET_STATUS`, forwards commands to `content.js` via `chrome.tabs.sendMessage`, and launches options tab via `chrome.runtime.openOptionsPage()`.

### Extension Settings Page (`src/options/`)
- **Role**: Full-page options and preference management interface opened in a dedicated browser tab (`chrome.runtime.openOptionsPage()`).
- **Components**:
  - `options.html`: Structured cards for Slide Capture & Clipboard behavior, YouTube Player Control Icons visibility toggles, Scanner Defaults (capture mode and sensitivity), Print & OneNote Layout preferences (`layout`, `marginMode`, `showFooter` + OneNote setup tips), and keyboard shortcuts guide.
  - `options.css`: Dark-themed modern layout with toggle switch controls, responsive grid, and live synced indicators.
  - `options.js`: Reads and persists configuration (`ytsnip_settings`, `ytsnip_auto_copy_clipboard`, `ytsnip_capture_mode`) into `chrome.storage.local`, triggering instant live updates across active YouTube tabs.

### Background Service Worker (`src/background/`)
- **Role**: Manifest V3 background service worker (`src/background/background.js`).
- **Functionality**:
  - Minimal lifecycle handler for extension installation and update events.
  - IPC handler for `OPEN_OPTIONS` messages sent from in-page content scripts to invoke `chrome.runtime.openOptionsPage()`.


---

## 4. Data Flows & Sequence Diagrams

### Manual Slide Snapshot Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant YT as YouTube Video Player
    participant CS as content.js
    participant SCN as scanner.js
    participant DRW as drawer.js
    participant STOR as chrome.storage.local

    User->>CS: Presses Alt+S or clicks Camera Button
    CS->>SCN: captureVideoFrame(video)
    SCN-->>CS: Returns { dataUrl, width, height }
    CS->>DRW: addSlide(dataUrl, timestamp)
    DRW->>DRW: Renders new slide card in UI
    DRW->>STOR: Persists updated deck (ytsnip_deck_VIDEO_ID)
    DRW-->>User: Displays toast notification ("Slide Captured")
```

---

### Screenshot Video Frame to Clipboard Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant YT as YouTube Video Player
    participant CS as content.js
    participant EXP as exporter.js
    participant CLIP as System Clipboard
    participant DRW as drawer.js

    User->>CS: Presses Alt+C or clicks Clipboard Button
    CS->>EXP: copyVideoFrameToClipboard(video)
    EXP->>EXP: Draws native frame onto canvas & generates PNG blob
    EXP->>CLIP: navigator.clipboard.write([ClipboardItem])
    EXP-->>CS: Returns success boolean
    CS->>DRW: showToast("Copied to clipboard", 1500, true)
    DRW-->>User: Displays subtle, compact toast
```

---

### Automated Slide Scanner Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant DRW as drawer.js
    participant SCN as scanner.js
    participant VID as HTML5 Video Element
    participant DET as detector.js
    participant STOR as chrome.storage.local

    User->>DRW: Clicks "Scan All" (startFrom=0) or "From Current" (startFrom=video.currentTime)
    DRW->>SCN: startScan(video, { sensitivity, captureMode, stepSeconds, startFrom })
    SCN->>VID: Pauses video and records original playback state
    
    loop Every Step Interval from startFrom until Video End
        SCN->>VID: Sets currentTime += stepInterval
        VID-->>SCN: Fires 'seeked' event
        SCN->>SCN: captureVideoFrame(video)
        SCN->>DET: extractFrameFeatures(currentFrame)
        DET-->>SCN: Returns { dHash, blockData }
        SCN->>DET: classifyTransition(prevFeatures, currentFeatures)
        DET-->>SCN: Returns { type: 'MAJOR_TRANSITION' | 'INCREMENTAL_UPDATE' | 'NO_CHANGE' }
        
        alt type === 'MAJOR_TRANSITION'
            SCN->>DRW: addSlide(currentFrame, timestamp)
            DRW->>DRW: Appends new slide thumbnail & updates badge
        else type === 'INCREMENTAL_UPDATE' && captureMode === 'final_only'
            SCN->>DRW: updateSlide(index, currentFrame)
            DRW->>DRW: Replaces active slide thumbnail in-place
        else type === 'INCREMENTAL_UPDATE' && captureMode === 'all_steps'
            SCN->>DRW: addSlide(currentFrame, timestamp)
            DRW->>DRW: Appends incremental step thumbnail
        end
        SCN->>DRW: onProgress(percentage, currentScanTime)
    end

    SCN->>VID: Restores original playback position
    SCN->>DRW: onScanComplete()
    DRW->>STOR: Persists completed slide deck
```

---

### Slide Export Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant DRW as drawer.js
    participant EXP as exporter.js
    participant VEND as Vendor Lib (jsPDF / PptxGenJS / JSZip)
    participant DOM as Browser DOM

    User->>DRW: Clicks Export (PDF / PPTX / ZIP)
    DRW->>DRW: Filters selected slides (getSelectedSlides)
    DRW->>EXP: exportToPDF(selectedSlides, title) / exportToPPTX(...)
    
    alt PowerPoint (.pptx)
        EXP->>VEND: PptxGenJS.addSlide() for each frame
        VEND-->>EXP: Generates PPTX Blob
    else PDF Document (.pdf)
        EXP->>VEND: jsPDF.addImage() + addPage()
        VEND-->>EXP: Generates PDF Blob
    else Image Archive (.zip)
        EXP->>VEND: JSZip.file(slide_NNN.jpg, dataUrl)
        VEND-->>EXP: Generates ZIP Blob
    end

    EXP->>DOM: Creates temporary download link element with Object URL
    DOM->>DOM: Dispatches click() event
    DOM-->>User: Browser downloads presentation file locally
```

---

### Settings & Player Icon Customization Flow

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant OPT as options.html / options.js
    participant STOR as chrome.storage.local
    participant CS as content.js
    participant YTP as YouTube Player Controls (.ytp-right-controls)

    User->>OPT: Toggles Auto-Copy or Player Icon visibility
    OPT->>STOR: chrome.storage.local.set({ ytsnip_settings, ... })
    OPT-->>User: Displays "Settings saved" notification
    STOR-->>CS: chrome.storage.onChanged event fires
    CS->>CS: Updates internal extensionSettings state
    CS->>YTP: Adjusts button style.display (inline-flex or none)
    Note over CS,YTP: Changes take effect immediately without page reload
```

---

## 5. State Management & Storage Schema

Slide decks are stored locally in the browser's high-capacity sandboxed IndexedDB database (`YTSnipDB`). This provides extensive storage capacity (100+ MB per origin) with **zero extra permissions** in `manifest.json`, supporting concurrent multi-tab presentation workflows without quota limitations.

### Storage Architecture (`DeckStorage`)
- **Database Name**: `YTSnipDB` (Version `1`)
- **Primary Object Store**: `decks`
  - **Key Path**: `videoId` (string, e.g. `"dQw4w9WgXcQ"`)
  - **Index**: `updatedAt` (ascending timestamp index for LRU queries)
- **Preferences**: Small UI preferences (e.g. `ytsnip_settings`, `ytsnip_auto_copy_clipboard`, `ytsnip_capture_mode`) persist via `chrome.storage.local`.

### Storage Optimization & LRU Eviction Policy
1. **Multi-Video Concurrent Persistence**:
   - Multiple YouTube video tabs can be opened, snapped, and refreshed independently without clobbering each other's slide decks.
2. **Automatic LRU (Least Recently Used) Eviction**:
   - The database enforces a `MAX_LRU_DECKS` limit (default: 15 active decks).
   - Whenever a deck is saved or updated, `updatedAt` is refreshed. If total stored video decks exceed the limit, the oldest records by `updatedAt` are automatically pruned to keep disk usage lean.
3. **Graceful Fallback**:
   - If IndexedDB is disabled or restricted in a hardened sandbox, the engine automatically falls back to `chrome.storage.local`.
4. **Async Race Safety & Generation Tracking**:
   - `loadForVideo()` tracks a generation counter (`_loadGeneration`) to discard stale responses during rapid SPA navigations.
   - Any slides snapped in-flight while an asynchronous storage load is pending are automatically preserved and merged rather than overwritten.
5. **Resilient Video ID Extraction**:
   - `getVideoId()` supports standard query parameters (`?v=`), Shorts/Live/Embed URL patterns (`/shorts/:id`, `/live/:id`, `/embed/:id`), and YouTube player DOM container attributes (`ytd-watch-flexy[video-id]`).

### Data Schema (`SlideDeck` & Settings)
```typescript
interface SlideItem {
  id: string;              // Unique identifier (e.g. "slide_1719830000000_1")
  dataUrl: string;         // Full-resolution JPEG Base64 data URL (quality: 0.92)
  timestamp: number;       // Playback time in seconds (e.g. 142.5)
  formattedTime: string;   // Human-readable timestamp (e.g. "02:22")
  width: number;           // Full native capture width in px
  height: number;          // Full native capture height in px
  selected?: boolean;      // Selection state for selective export (default: true)
  hash?: string;           // 64-bit dHash string
}

interface SlideDeckRecord {
  videoId: string;         // YouTube video ID (keyPath, e.g. "dQw4w9WgXcQ")
  videoTitle: string;      // Video title string
  updatedAt: number;       // Unix timestamp (ms) for LRU sorting
  slides: SlideItem[];     // Array of captured slides
}

interface ExtensionSettingsRecord {
  autoCopyClipboard: boolean;       // Automatically copy frame to clipboard upon slide capture (default: false)
  icons: {
    snap: boolean;                  // Camera / Snap slide button (default: true)
    clipboard: boolean;             // Copy frame to clipboard button (default: true)
    scan: boolean;                  // Auto-scan slides button (default: true)
    deck: boolean;                  // Slide deck drawer button (default: true)
  };
  captureMode?: 'final_only' | 'all_steps'; // Default scan capture mode (default: 'final_only')
  sensitivity?: 'low' | 'medium' | 'high';  // Default scan sensitivity (default: 'medium')
  print?: {
    layout: '1_per_page' | '2_per_page';                  // Print page layout (default: '1_per_page')
    marginMode: 'borderless' | 'legacy_safe' | 'browser'; // Print margin strategy (default: 'borderless')
    showFooter: boolean;                                  // Show slide number & timestamp footer (default: false)
  };
}
```

---

## 6. Security, Offline Isolation & Chrome Web Store Compliance

YT to PDF adheres to the strictest Google Chrome Web Store policies and privacy standards:

1. **Zero Remote Code Execution (Blue Argon Compliance)**:
   - All vendor libraries (`jsPDF`, `PptxGenJS`, `JSZip`) are bundled strictly locally inside `lib/`.
   - No `<script>` tags pointing to remote CDNs (`cdnjs`, `jsdelivr`, `unpkg`).
   - No `eval()`, `new Function()`, or dynamic script injection.
2. **Minimal Scoped Permissions**:
   - `host_permissions`: Strictly scoped to `*://*.youtube.com/*` for video frame access.
   - `permissions`: Only `storage` is requested for local deck persistence.
   - Broad permissions like `webRequest`, `<all_urls>`, `tabs`, `activeTab`, or `cookies` are intentionally avoided.
3. **100% Offline & Client-Side Privacy**:
   - Zero telemetry, analytics, tracking, or network requests to external servers.
   - All frame processing, image hashing, PDF compilation, and PPTX assembly take place entirely in-memory within the user's browser.

---

## 7. Developer & Build Workflows

### Prerequisites
- Node.js (v16.0.0 or higher)
- Google Chrome browser

### 1. Running Algorithmic & Unit Tests
The test suite validates the perceptual hashing and slide transition detection algorithms against synthetic frame scenarios (`tests/detector.test.js`), verifies clipboard export and fallback mechanics (`tests/exporter.test.js`), tests drawer slide selection curation and selective export filtering (`tests/drawer.test.js`), and tests automated video scanner bounds, `startFrom` offsets, and timestamp formatting (`tests/scanner.test.js`):

```bash
npm test
```

### 2. Auditing Chrome Web Store Policy Compliance
Run the compliance static analyzer to verify that no external CDN references, dynamic script creation, or unauthorized permissions exist in the source code:

```bash
node scripts/audit_compliance.js
```

### 3. Packaging Production Release
Generates a clean `.zip` archive ready for upload to the Chrome Web Store Developer Dashboard:

```bash
npm run build
# or
npm run package
```
Output files are saved to `dist/yt-to-pdf-v<version>.zip` and `yt-to-pdf.zip`.

### 4. Bumping Extension Version
Use the version bump CLI to update the version across `manifest.json`, `package.json`, `package-lock.json`, and `ARCHITECTURE.md`, with optional automatic release package generation:

```bash
# Interactive mode (prompts for patch, minor, major, or custom semver):
npm run bump

# Direct CLI arguments:
npm run bump -- patch
npm run bump -- minor
npm run bump -- 1.2.0

# Without rebuilding the distribution zip:
npm run bump -- patch --no-package
```

### 5. Loading Unpacked Extension in Chrome
1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (top right toggle).
3. Click **Load unpacked** and select the root directory of this repository (`C:\Users\ashmi\Coding\Projects\yt_to_ppt`).
4. Navigate to any YouTube video to test features live.

---

## 📄 License & Maintainer

- **Author**: Ashmit Verma
- **License**: Proprietary / Closed-Source (Reference only)
