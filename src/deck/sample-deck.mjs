export const sampleDeck = `---
title: MD Slides — Field Manual
author: Plaintext Presentations
theme: obsidian
ratio: 16:9
transition: cut
footer: MD SLIDES // LOCAL-FIRST DECK STUDIO
---

<!-- layout: title -->

# MD Slides

## PowerPoint-style decks written in plain Markdown.

Zero build tools. Offline-ready. Built for live rooms & local \`.md\` files.

Press [[Space]] or [[→]] to advance · [[P]] for Presenter Console

???
Welcome to MD Slides!
Use Space or Right Arrow to step through the presentation, or press P to open the Presenter Console with speaker notes and a live timer.

---

<!-- layout: split -->

## Why Markdown Decks?

Write structure once, version it in **Git**, and present anywhere in a browser.

- Open & save real \`.md\` files directly on disk <!-- .step -->
- Drag & drop screenshots right into slides <!-- .step -->
- Switch themes & aspect ratios live <!-- .step -->
- Export a single self-contained HTML or PDF <!-- .step -->

|||

::: kpi
100% | Local-first | Works offline via Service Worker
0 B | Build step | Pure ES modules & vanilla CSS
5 | Built-in themes | Obsidian, Paper, Blueprint, Phosphor, Crimson
P2P | QR Remote | Phone clicker & audience follow-along
:::

???
Point out that every item on the left reveals incrementally because of the \`<!-- .step -->\` marker!
On the right, the \`::: kpi\` block builds crisp metric cards automatically.

---

<!-- layout: default -->

## Multi-Column Directives & Callouts

Split any slide with \`|||\` or structured \`::: columns\` blocks:

::: columns
::: col
### Left Column

1. Write \`---\` between slides
2. Add \`<!-- layout: split -->\`
3. Drop \`???\` above speaker notes

> [!TIP]
> You can override the theme on a single slide with \`<!-- theme: paper -->\`.
:::

::: col
### Syntax Highlighting

\`\`\`js title="presenter.mjs"
export function nextSlide(state) {
  if (state.step < state.maxSteps) {
    return { ...state, step: state.step + 1 };
  }
  return { index: state.index + 1, step: 0 };
}
\`\`\`
:::
:::

???
Columns resize cleanly on 16:9, 16:10, and 4:3 stages without overflowing.

---

<!-- theme: paper -->
<!-- layout: default -->

## Per-Slide Theme Overrides & Tables

You can flip a single slide to \`<!-- theme: paper -->\` for contrast or clarity:

| Shortcut | Action | Mode |
| :--- | :--- | :--- |
| [[→]] / [[Space]] | Next step or slide | Present |
| [[P]] | Toggle Presenter Console | Studio / Present |
| [[G]] | Slide Grid Sorter | Studio / Present |
| [[B]] | Blackout screen | Present |
| [[L]] | Laser pointer | Present |

<!-- pause -->

::: warn Watch out
Pressing [[B]] blacks out the projector immediately so the audience focuses on you.
:::

???
Notice the \`<!-- pause -->\` directive before the warning card! That lets any block appear on your next click.

---

<!-- layout: quote -->

> "The best slide deck is a text file you still own ten years from now."

— Built in the spirit of **Relay Chat**, with WebRTC QR Remote & Audience Sync.

???
Wrap up by showing the QR Remote button in the top bar — scan on your phone to turn it into a wireless presenter clicker with speaker notes!
`;
