const icon = (path, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${path}</svg>`;

export const playIcon = icon('<polygon points="7,4 20,12 7,20" fill="currentColor" stroke="none"/>');
export const openIcon = icon('<path d="M3 7h6l2 2h10v10H3z"/>');
export const saveIcon = icon('<path d="M4 4h13l3 3v13H4z"/><path d="M8 4v6h7V4M8 20v-6h8v6"/>');
export const exportIcon = icon('<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>');
export const gridIcon = icon('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>');
export const notesIcon = icon('<path d="M4 4h16v12H9l-5 4z"/><path d="M8 9h8M8 13h5"/>');
export const remoteIcon = icon('<rect x="6" y="2" width="12" height="20"/><path d="M10 18h4M9 7h6M9 11h6"/>');
export const scanIcon = icon('<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5"/><rect x="8" y="8" width="3" height="3" fill="currentColor" stroke="none"/><rect x="13" y="8" width="3" height="3" fill="currentColor" stroke="none"/><rect x="8" y="13" width="3" height="3" fill="currentColor" stroke="none"/><rect x="13" y="13" width="3" height="3" fill="currentColor" stroke="none"/>');
export const closeIcon = icon('<path d="M6 6 18 18M18 6 6 18"/>');
export const prevIcon = icon('<path d="m15 6-6 6 6 6"/>');
export const nextIcon = icon('<path d="m9 6 6 6-6 6"/>');
export const plusIcon = icon('<path d="M12 5v14M5 12h14"/>');
export const trashIcon = icon('<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/>');
export const copyIcon = icon('<rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/>');
export const upIcon = icon('<path d="m6 15 6-6 6 6"/>');
export const downIcon = icon('<path d="m6 9 6 6 6-6"/>');
export const fullscreenIcon = icon('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>');
export const windowIcon = icon('<rect x="3" y="4" width="18" height="16"/><path d="M3 9h18M12 9v11"/>');
export const blackoutIcon = icon('<rect x="3" y="5" width="18" height="14"/><path d="M5 19 19 5"/>');
export const laserIcon = icon('<circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>');
export const refreshIcon = icon('<path d="M20 12a8 8 0 1 1-2.3-5.6M13 6.5h4.8V1.8"/>');

const toastIcon = path => `<svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true"><path d="${path}"/></svg>`;
export const toastSuccessIcon = toastIcon('M3.8 9.4 7.2 12.8 14.2 5.4');
export const toastAlertIcon = toastIcon('M9 4.5v5.2M9 12.9v.6');
export const toastInfoIcon = toastIcon('M9 7.8v5.5M9 4.7v.6');

export function node(tag, className = '', value = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = value;
  return element;
}

export function button(label, className = 'md-slides-button') {
  const element = node('button', className, label);
  element.type = 'button';
  return element;
}

export function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function slugify(text) {
  return String(text || 'deck')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'deck';
}

export function downloadBlob(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = node('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
