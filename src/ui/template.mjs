import {
  blackoutIcon,
  copyIcon,
  downIcon,
  exportIcon,
  fullscreenIcon,
  gridIcon,
  laserIcon,
  nextIcon,
  notesIcon,
  openIcon,
  playIcon,
  plusIcon,
  prevIcon,
  remoteIcon,
  saveIcon,
  trashIcon,
  upIcon,
  windowIcon
} from './dom.mjs';

export function render() {
  return `
    <div class="md-slides" data-slides-root data-mobile-tab="editor" data-editor-mode="slide">
      <header class="md-slides-topbar">
        <div class="md-slides-brand">
          <h1>MD Slides</h1>
          <span class="md-slides-file-badge" data-slides-file-name>draft.md</span>
          <span class="md-slides-live-pill" data-slides-live-pill hidden></span>
        </div>
        <div class="md-slides-top-actions">
          <select class="md-slides-select workspace" aria-label="Workspace layout" data-slides-workspace>
            <option value="both">Split view</option><option value="write">Write only</option><option value="preview">Preview only</option>
          </select>
          <div class="md-slides-action-group">
            <button type="button" class="md-slides-button" data-slides-open>${openIcon}<span>Open</span></button>
            <button type="button" class="md-slides-button" data-slides-save>${saveIcon}<span>Save</span></button>
            <button type="button" class="md-slides-button" data-slides-export-btn aria-haspopup="dialog">${exportIcon}<span>Export</span></button>
          </div>
          <div class="md-slides-action-group">
            <button type="button" class="md-slides-button" data-slides-overview-btn aria-haspopup="dialog">${gridIcon}<span>Grid</span></button>
            <button type="button" class="md-slides-button" data-slides-remote-btn aria-haspopup="dialog">${remoteIcon}<span>Remote</span></button>
            <button type="button" class="md-slides-button md-slides-icon-button" data-slides-help-btn aria-label="Syntax & shortcuts" title="Syntax & shortcuts" aria-haspopup="dialog">?</button>
          </div>
          <button type="button" class="md-slides-button md-slides-accent-btn" data-slides-present-btn>${playIcon}<span>Present</span></button>
        </div>
      </header>

      <div class="md-slides-audience-bar" data-slides-audience-bar hidden>
        <div class="md-slides-audience-info">
          <span class="md-slides-dot" data-slides-audience-dot></span>
          <strong data-slides-audience-status>Connecting to presenter…</strong>
          <span class="md-slides-audience-title" data-slides-audience-title></span>
        </div>
        <div class="md-slides-audience-actions">
          <button type="button" class="md-slides-button" data-slides-audience-snap hidden>Snap to live</button>
          <button type="button" class="md-slides-button" data-slides-audience-fs>${fullscreenIcon}<span>Fullscreen</span></button>
          <button type="button" class="md-slides-button" data-slides-audience-leave>Open in Studio</button>
        </div>
      </div>

      <nav class="md-slides-mobile-tabs" aria-label="Studio workspace views">
        <button type="button" class="md-slides-button" data-slides-mobile-tab="slides" aria-pressed="false">Slides</button>
        <button type="button" class="md-slides-button" data-slides-mobile-tab="editor" aria-pressed="true">Edit</button>
        <button type="button" class="md-slides-button" data-slides-mobile-tab="stage" aria-pressed="false">Preview</button>
      </nav>

      <main class="md-slides-studio" data-slides-studio>
        <aside class="md-slides-rail" data-slides-rail aria-label="Slide filmstrip">
          <div class="md-slides-pane-head">
            <span class="md-slides-mono-label">Slides (<span data-slides-count>0</span>)</span>
            <div class="md-slides-rail-add">
              <select class="md-slides-select" data-slides-template-select aria-label="New slide template">
                <option value="bullets">Bullets</option>
                <option value="split">Split 2-Col</option>
                <option value="kpi">KPI Cards</option>
                <option value="title">Title</option>
                <option value="quote">Quote</option>
              </select>
              <button type="button" class="md-slides-button md-slides-accent-btn md-slides-add-btn" data-slides-add-slide title="Add new slide" aria-label="Add slide">${plusIcon}<span>Add</span></button>
            </div>
          </div>
          <div class="md-slides-rail-actions" data-slides-rail-actions>
            <button type="button" class="md-slides-button md-slides-icon-button" data-slides-move-up title="Move slide up" aria-label="Move slide up">${upIcon}</button>
            <button type="button" class="md-slides-button md-slides-icon-button" data-slides-move-down title="Move slide down" aria-label="Move slide down">${downIcon}</button>
            <button type="button" class="md-slides-button md-slides-icon-button" data-slides-dup-slide title="Duplicate slide" aria-label="Duplicate slide">${copyIcon}</button>
            <button type="button" class="md-slides-button md-slides-icon-button md-slides-danger" data-slides-del-slide title="Delete slide" aria-label="Delete slide">${trashIcon}</button>
          </div>
          <div class="md-slides-thumbs" data-slides-thumbs role="listbox" aria-label="Slides"></div>
        </aside>

        <section class="md-slides-editor-pane" data-slides-editor-pane aria-label="Slide editor">
          <div class="md-slides-editor-head">
            <div class="md-slides-segmented" role="tablist" aria-label="Editor mode">
              <button type="button" class="md-slides-seg-btn" role="tab" data-slides-mode-slide aria-selected="true">This Slide</button>
              <button type="button" class="md-slides-seg-btn" role="tab" data-slides-mode-full aria-selected="false">Full .md</button>
            </div>
            <div class="md-slides-slide-props" data-slides-slide-controls-bar>
              <label class="md-slides-inline-field">
                <span>Layout</span>
                <select class="md-slides-select" data-slides-layout-select>
                  <option value="default">Default</option>
                  <option value="title">Title</option>
                  <option value="split">Split</option>
                  <option value="cols-2">2 Columns</option>
                  <option value="cols-3">3 Columns</option>
                  <option value="quote">Quote</option>
                </select>
              </label>
              <label class="md-slides-inline-field">
                <span>Style</span>
                <select class="md-slides-select" data-slides-slide-theme-select>
                  <option value="inherit">Deck Theme</option>
                  <option value="obsidian">Obsidian</option>
                  <option value="paper">Paper</option>
                  <option value="blueprint">Blueprint</option>
                  <option value="phosphor">Phosphor</option>
                  <option value="crimson">Crimson</option>
                </select>
              </label>
            </div>
          </div>

          <div class="md-slides-toolbar" role="toolbar" aria-label="Insert slide blocks"><span class="insert-label">+ Insert</span>
            <span class="format-label">Selection</span>
            <button type="button" class="md-slides-chip" data-format="bold" title="Ctrl+B"><b>Bold</b></button>
            <button type="button" class="md-slides-chip" data-format="italic" title="Ctrl+I"><i>Italic</i></button>
            <button type="button" class="md-slides-chip" data-format="code">Inline code</button>
            <button type="button" class="md-slides-chip" data-format="link" title="Ctrl+K">Link</button>
            <button type="button" class="md-slides-chip" data-insert="split">Split</button>
            <button type="button" class="md-slides-chip" data-insert="columns">Columns</button>
            <button type="button" class="md-slides-chip" data-insert="kpi">KPI Cards</button>
            <button type="button" class="md-slides-chip" data-insert="code">Code</button>
            <button type="button" class="md-slides-chip" data-insert="table">Table</button>
            <button type="button" class="md-slides-chip" data-insert="pause">Step Pause</button>
            <button type="button" class="md-slides-chip" data-insert="image">Image</button>
          </div>

          <div class="md-slides-editor-wrap" data-slides-dropzone>
            <div class="syntax-layer" data-slides-syntax aria-hidden="true"></div>
            <textarea class="md-slides-editor" data-slides-editor spellcheck="false" aria-label="Slide Markdown editor" placeholder="Write this slide in Markdown…"></textarea>
            <div class="md-slides-drop-overlay" data-slides-drop-overlay hidden>Drop .md deck or image to embed</div>
          </div>

          <div class="md-slides-notes-drawer" data-slides-notes-drawer>
            <div class="md-slides-notes-drawer-head">
              <span class="md-slides-mono-label">Speaker Notes</span>
              <button type="button" class="md-slides-chip" data-slides-notes-toggle aria-expanded="true">Hide</button>
            </div>
            <textarea class="md-slides-notes-editor" data-slides-notes-editor rows="3" spellcheck="true" aria-label="Speaker notes for this slide" placeholder="Add speaker notes for Presenter Console and Phone Remote…"></textarea>
          </div>

          <div class="md-slides-editor-foot">
            <span data-slides-cursor-info>Slide 1 · Line 1</span>
            <span class="md-slides-foot-hint">Drop .md / images · Ctrl+S · Ctrl+Enter</span>
          </div>
        </section>

        <div class="split-grip" data-slides-divider tabindex="0" role="separator" aria-label="Editor width" aria-orientation="vertical" aria-valuemin="30" aria-valuemax="70" aria-valuenow="41" title="Drag to resize. Double-click or press Enter to reset."></div>
        <section class="md-slides-stage-pane" data-slides-stage-pane aria-label="Live slide preview">
          <div class="md-slides-stage-controls">
            <label class="md-slides-inline-field">
              <span>Theme</span>
              <select class="md-slides-select" data-slides-theme-select>
                <option value="obsidian">Obsidian</option>
                <option value="paper">Paper</option>
                <option value="blueprint">Blueprint</option>
                <option value="phosphor">Phosphor</option>
                <option value="crimson">Crimson</option>
              </select>
            </label>
            <label class="md-slides-inline-field">
              <span>Ratio</span>
              <select class="md-slides-select" data-slides-ratio-select>
                <option value="16:9">16:9</option>
                <option value="16:10">16:10</option>
                <option value="4:3">4:3</option>
              </select>
            </label>
            <label class="md-slides-inline-field">
              <span>Transition</span>
              <select class="md-slides-select" data-slides-transition-select>
                <option value="cut">Cut</option>
                <option value="fade">Fade</option>
                <option value="slide">Slide</option>
                <option value="none">None</option>
              </select>
            </label>
            <button type="button" class="md-slides-button" data-slides-console-btn title="Open Presenter Console with timer & notes (P)">${windowIcon}<span>Console</span></button>
          </div>

          <div class="md-slides-preview-viewport">
            <div class="md-slides-stage-frame" data-slides-preview-frame>
              <div class="md-slide-canvas" data-slides-preview-canvas></div>
            </div>
          </div>

          <div class="md-slides-stage-nav">
            <div class="md-slides-nav-group">
              <button type="button" class="md-slides-button md-slides-icon-button" data-slides-prev aria-label="Previous slide">${prevIcon}</button>
              <span class="md-slides-counter" data-slides-counter>01 / 01</span>
              <button type="button" class="md-slides-button md-slides-icon-button" data-slides-next aria-label="Next slide">${nextIcon}</button>
            </div>
            <button type="button" class="md-slides-step-pill" data-slides-step-pill hidden title="Click to toggle full view vs step-by-step animation preview"></button>
          </div>
        </section>
      </main>

      <!-- Fullscreen & Presenter Console Overlay -->
      <section class="md-slides-present" data-slides-present tabindex="-1" hidden data-present-mode="stage" aria-label="Presentation mode">
        <div class="md-slides-present-top" data-slides-present-top>
          <div class="md-slides-present-meta">
            <span class="md-slides-counter" data-slides-present-counter>01 / 01</span>
            <span class="md-slides-present-title" data-slides-present-title></span>
            <span class="md-slides-present-timer" data-slides-present-timer>00:00</span>
          </div>
          <div class="md-slides-present-tools">
            <button type="button" class="md-slides-button" data-slides-present-mode-btn title="Toggle Presenter Console (P)">${windowIcon}<span>Console</span></button>
            <button type="button" class="md-slides-button" data-slides-popout-btn title="Open synced Audience Window">${exportIcon}<span>Audience Window</span></button>
            <button type="button" class="md-slides-button md-slides-icon-button" data-slides-laser-btn aria-pressed="false" title="Laser pointer (L)" aria-label="Toggle laser pointer">${laserIcon}</button>
            <button type="button" class="md-slides-button md-slides-icon-button" data-slides-blackout-btn aria-pressed="false" title="Blackout screen (B)" aria-label="Blackout screen">${blackoutIcon}</button>
            <button type="button" class="md-slides-button md-slides-icon-button" data-slides-fs-btn title="Toggle Fullscreen (F)" aria-label="Toggle Fullscreen">${fullscreenIcon}</button>
            <button type="button" class="md-slides-button" data-slides-exit-present>Exit</button>
          </div>
        </div>

        <div class="md-slides-present-body">
          <div class="md-slides-present-main" data-slides-present-main>
            <div class="md-slides-present-stage-wrap" data-slides-present-stage-wrap>
              <div class="md-slide-canvas" data-slides-present-canvas></div>
              <div class="md-slides-laser-dot" data-slides-laser-dot hidden></div>
            </div>
            <div class="md-slides-present-controls">
              <button type="button" class="md-slides-button" data-slides-present-prev>${prevIcon}<span>Prev</span></button>
              <button type="button" class="md-slides-button md-slides-primary" data-slides-present-next><span>Next</span>${nextIcon}</button>
            </div>
          </div>

          <aside class="md-slides-console-side" data-slides-console-side>
            <div class="md-slides-console-next">
              <div class="md-slides-mono-label">Next Slide</div>
              <div class="md-slides-next-frame" data-slides-next-frame>
                <div class="md-slide-canvas" data-slides-next-canvas></div>
              </div>
            </div>
            <div class="md-slides-console-notes">
              <div class="md-slides-console-notes-head">
                <span class="md-slides-mono-label">Speaker Notes</span>
                <div class="md-slides-timer-controls">
                  <button type="button" class="md-slides-chip" data-slides-timer-toggle>Pause</button>
                  <button type="button" class="md-slides-chip" data-slides-timer-reset>Reset</button>
                  <button type="button" class="md-slides-chip" data-slides-notes-smaller>A-</button>
                  <button type="button" class="md-slides-chip" data-slides-notes-larger>A+</button>
                </div>
              </div>
              <div class="md-slides-console-notes-body" data-slides-console-notes></div>
            </div>
          </aside>
        </div>

        <div class="md-slides-blackout-veil" data-slides-blackout-veil hidden>
          <span>BLACKOUT — PRESS B OR CLICK TO RESUME</span>
        </div>
      </section>

      <!-- Mobile P2P Remote Clicker View -->
      <section class="md-slides-remote-clicker" data-slides-remote-clicker hidden aria-label="Wireless presenter remote">
        <header class="md-slides-clicker-head">
          <div>
            <span class="md-slides-mono-label" data-slides-clicker-status>Connecting to presenter…</span>
            <h2 data-slides-clicker-title>Remote Clicker</h2>
          </div>
          <div class="md-slides-clicker-meta">
            <span class="md-slides-counter" data-slides-clicker-counter>01 / 01</span>
            <button type="button" class="md-slides-button" data-slides-clicker-exit>Studio</button>
          </div>
        </header>
        <div class="md-slides-clicker-preview" data-slides-clicker-preview>
          <div class="md-slide-canvas" data-slides-clicker-canvas></div>
        </div>
        <div class="md-slides-clicker-notes" data-slides-clicker-notes>
          <p>Waiting for deck sync…</p>
        </div>
        <div class="md-slides-clicker-pad">
          <button type="button" class="md-slides-button md-slides-clicker-btn" data-slides-clicker-prev>${prevIcon}<span>Prev</span></button>
          <button type="button" class="md-slides-button md-slides-clicker-btn md-slides-primary" data-slides-clicker-next><span>Next</span>${nextIcon}</button>
        </div>
        <div class="md-slides-clicker-sub">
          <button type="button" class="md-slides-button" data-slides-clicker-blackout>${blackoutIcon}<span>Blackout</span></button>
          <button type="button" class="md-slides-button" data-slides-clicker-grid>${gridIcon}<span>Jump Slide</span></button>
        </div>
      </section>

      <!-- Shared Modal Dialog -->
      <dialog class="md-slides-dialog" data-slides-dialog aria-labelledby="md-slides-dialog-title">
        <header class="md-slides-dialog-head">
          <h2 id="md-slides-dialog-title" data-slides-dialog-title>Dialog</h2>
          <button type="button" class="md-slides-button md-slides-icon-button" data-slides-dialog-close aria-label="Close">×</button>
        </header>

        <div class="md-slides-dialog-body" data-slides-export-panel hidden>
          <div class="md-slides-dialog-grid">
            <button type="button" class="md-slides-button md-slides-primary" data-slides-export-html>Export Standalone HTML</button>
            <button type="button" class="md-slides-button" data-slides-export-pdf>Print / Save PDF</button>
            <button type="button" class="md-slides-button" data-slides-copy-md>Copy Markdown</button>
            <button type="button" class="md-slides-button" data-slides-load-sample>Load Sample Deck</button>
            <button type="button" class="md-slides-button" data-slides-new-deck>New Blank Deck</button>
          </div>
          <p class="md-slides-muted">Standalone HTML bundles all slides, themes, syntax highlighting, and keyboard controls into a single offline file.</p>
        </div>

        <div class="md-slides-dialog-body" data-slides-overview-panel hidden>
          <div class="md-slides-overview-grid" data-slides-overview-grid></div>
        </div>

        <div class="md-slides-dialog-body" data-slides-remote-panel hidden>
          <div class="md-slides-remote-host">
            <p class="md-slides-muted">Host an encrypted peer-to-peer room via WebRTC + Nostr signaling. Scan with a phone to control slides &amp; read speaker notes, or let an audience follow along.</p>
            <div class="md-slides-remote-host-actions">
              <button type="button" class="md-slides-button md-slides-primary" data-slides-host-start>Start Live Room</button>
              <button type="button" class="md-slides-button md-slides-danger" data-slides-host-stop hidden>Stop Live Room</button>
              <button type="button" class="md-slides-button" data-slides-scan-open>Scan QR Code</button>
            </div>
            <div class="md-slides-qr-grid" data-slides-qr-grid hidden>
              <div class="md-slides-qr-card">
                <div class="md-slides-mono-label">Phone Remote (Notes + Clicker)</div>
                <canvas data-slides-remote-qr role="img" aria-label="Phone remote QR code"></canvas>
                <div class="md-slides-code-row">
                  <input data-slides-remote-link readonly aria-label="Phone remote link">
                  <button type="button" class="md-slides-button" data-slides-copy-remote>Copy</button>
                </div>
              </div>
              <div class="md-slides-qr-card">
                <div class="md-slides-mono-label">Audience Follow-Along</div>
                <canvas data-slides-audience-qr role="img" aria-label="Audience follow-along QR code"></canvas>
                <div class="md-slides-code-row">
                  <input data-slides-audience-link readonly aria-label="Audience follow-along link">
                  <button type="button" class="md-slides-button" data-slides-copy-audience>Copy</button>
                </div>
              </div>
            </div>
            <div class="md-slides-peers-bar" data-slides-peers-bar hidden></div>
          </div>

          <form class="md-slides-remote-join" data-slides-remote-join>
            <label>Join a live deck or remote link
              <input name="link" placeholder="Paste #follow= or #remote= URL or room code" autocomplete="off" spellcheck="false">
            </label>
            <button type="submit" class="md-slides-button">Connect</button>
          </form>

          <div class="md-slides-scanner" data-slides-scanner hidden>
            <video data-slides-scan-video playsinline muted></video>
            <p class="md-slides-muted" data-slides-scan-status>Point camera at an MD Slides QR code.</p>
            <button type="button" class="md-slides-button" data-slides-scan-stop>Stop camera</button>
          </div>
        </div>

        <div class="md-slides-dialog-body" data-slides-help-panel hidden>
          <div class="md-slides-help-columns">
            <div>
              <h3>Markdown Deck Syntax</h3>
              <ul class="md-slides-help-list">
                <li><code>---</code> separates slides in Full .md mode</li>
                <li>Use the <strong>Layout</strong> &amp; <strong>Style</strong> menus or <code>&lt;!-- layout: split --&gt;</code></li>
                <li><code>|||</code> splits columns inside <code>split</code> / <code>cols-2</code> / <code>cols-3</code></li>
                <li><code>::: kpi</code> creates metric cards (<code>VALUE | Label | Detail</code>)</li>
                <li><code>&lt;!-- pause --&gt;</code> or <code>&lt;!-- .step --&gt;</code> reveals items step-by-step</li>
                <li>Use the <strong>Speaker Notes</strong> box or <code>???</code> in Full .md</li>
              </ul>
            </div>
            <div>
              <h3>Keyboard Shortcuts</h3>
              <ul class="md-slides-help-list">
                <li><kbd>Ctrl</kbd>+<kbd>Enter</kbd> — Start Presentation</li>
                <li><kbd>Ctrl</kbd>+<kbd>S</kbd> — Save <code>.md</code> file</li>
                <li><kbd>←</kbd> / <kbd>Space</kbd> / <kbd>→</kbd> — Next / Previous step or slide</li>
                <li><kbd>P</kbd> — Toggle Presenter Console (notes + next slide + timer)</li>
                <li><kbd>G</kbd> — Slide Grid Overview</li>
                <li><kbd>B</kbd> — Blackout · <kbd>L</kbd> — Laser · <kbd>F</kbd> — Fullscreen</li>
              </ul>
            </div>
          </div>
        </div>
      </dialog>

      <input type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" data-slides-file-input hidden>
      <div class="md-slides-toasts" data-slides-toasts aria-live="polite"></div>
      <div class="md-slides-print-deck" data-slides-print-deck aria-hidden="true"></div>
      <style data-slides-print-page-style></style>
    </div>
  `;
}
