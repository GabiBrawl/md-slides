import { qrcodeUrl } from '../ui/constants.mjs';

const loadedScripts = new Map();
export function loadScriptOnce(src) {
  if (loadedScripts.has(src)) return loadedScripts.get(src);
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loadedScripts.delete(src);
      script.remove();
      reject(new Error('Failed to load ' + src));
    };
    document.head.append(script);
  });
  loadedScripts.set(src, promise);
  return promise;
}

export async function ensureQrEncoder() {
  if (!window.qrcodegen) await loadScriptOnce(qrcodeUrl);
}

export function drawQrCanvas(canvas, value) {
  if (!canvas || !window.qrcodegen) return;
  const qr = window.qrcodegen.QrCode.encodeText(value, window.qrcodegen.QrCode.Ecc.LOW);
  const scale = 5;
  canvas.width = canvas.height = (qr.size + 8) * scale;
  const styles = getComputedStyle(canvas);
  const light = styles.getPropertyValue('--slides-ink').trim() || '#e8e4d8';
  const dark = styles.getPropertyValue('--slides-surface').trim() || '#0a0a0a';
  const context = canvas.getContext('2d');
  context.fillStyle = light;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = dark;
  for (let y = 0; y < qr.size; y += 1) {
    for (let x = 0; x < qr.size; x += 1) {
      if (qr.getModule(x, y)) {
        context.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
      }
    }
  }
}

export function randomHex(bytes = 16) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}
