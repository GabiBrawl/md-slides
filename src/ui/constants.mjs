const baseUrl = new URL('../../', import.meta.url);

export const swUrl = new URL('./sw.js', baseUrl).href;
export const sessionUrl = new URL('./src/p2p/session.mjs?v=sw-2', baseUrl).href;
export const shareUrl = new URL('./src/p2p/share.mjs', baseUrl).href;
export const qrUrl = new URL('./src/p2p/qr.mjs?v=sw-2', baseUrl).href;
export const exportUrl = new URL('./src/deck/export-html.mjs', baseUrl).href;
export const qrcodeUrl = new URL('./lib/qr/qrcodegen.js?v=sw-2', baseUrl).href;
export const jsQrUrl = new URL('./lib/qr/jsQR.js?v=sw-2', baseUrl).href;
export const appBaseUrl = new URL('./', baseUrl);

export const storageKeys = {
  draft: 'md-slides:draft-v1',
  prefs: 'md-slides:prefs-v1',
  recent: 'md-slides:recent-v1'
};

export const slideTemplates = {
  bullets: `## Slide Title

Lead sentence summarizing the takeaway.

- First key point <!-- .step -->
- Second key point <!-- .step -->
- Third key point <!-- .step -->

???
Add speaker notes here.`,

  split: `<!-- layout: split -->

## Two-Column Comparison

Left side narrative or context.

- Item A
- Item B

|||

\`\`\`js title="example.mjs"
export function hello(name) {
  return \`Hello, \${name}\`;
}
\`\`\`

???
Speaker notes for the split slide.`,

  kpi: `## Key Metrics

::: kpi
99.9% | Availability | Zero-downtime static host
14 ms | Render time | Pure vanilla parser
5 | Themes | Switchable per-slide
:::`,

  quote: `<!-- layout: quote -->

> "Clear thinking produces clear slides."

— Speaker or Source`,

  title: `<!-- layout: title -->

# Section Title

## Subtitle or supporting context

???
Transition notes for this section.`
};
