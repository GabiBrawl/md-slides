import { appBaseUrl, jsQrUrl, qrcodeUrl, qrUrl, sessionUrl, shareUrl } from './constants.mjs';
import { renderSlideCanvas } from './studio.mjs';

export function createRemoteUi({
  get,
  signal,
  state,
  getMarkdown,
  onStepChange,
  onSelectSlide,
  onToggleBlackout,
  onApplyRemoteDeck,
  onLeaveRemote,
  onOpenOverview,
  onStartAudienceStage,
  modal,
  report
}) {
  let session = null;
  let role = 'none'; // 'none' | 'host' | 'audience' | 'remote'
  let audiencePinned = true;
  let latestHostPos = { index: 0, step: 0, blackout: false };
  let scanStream = null;
  let scanFrame = 0;
  let scanGeneration = 0;
  let sessionGeneration = 0;
  let deckBroadcastTimer;

  function buildShareUrl(hashParam, value) {
    const url = new URL(appBaseUrl);
    url.hash = `${hashParam}=${value}`;
    return url.href;
  }

  function updateLivePill(peers = []) {
    const pill = get('live-pill');
    if (role !== 'host' || !session) {
      pill.hidden = true;
      pill.textContent = '';
      return;
    }
    pill.hidden = false;
    pill.textContent = peers.length ? `LIVE · ${peers.length} connected` : 'LIVE · Waiting';
    const bar = get('peers-bar');
    bar.hidden = false;
    if (!peers.length) {
      bar.textContent = 'No audience or remote devices connected yet.';
    } else {
      const remotes = peers.filter(p => p.role === 'remote').length;
      const others = peers.length - remotes;
      bar.textContent = `Connected: ${peers.length} device${peers.length === 1 ? '' : 's'} (${remotes} remote, ${others} audience)`;
    }
  }

  function renderClicker() {
    if (role !== 'remote') return;
    const { deck, slideIndex, stepIndex } = state;
    const slide = deck.slides[slideIndex] || deck.slides[0];
    if (!slide) return;
    get('clicker-title').textContent = deck.meta.title || 'Remote Clicker';
    get('clicker-counter').textContent = `${String(slideIndex + 1).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`;
    renderSlideCanvas(get('clicker-canvas'), slide, deck, { stepIndex });
    get('clicker-notes').innerHTML = slide.notesHtml || '<p class="md-slides-muted">No speaker notes on this slide.</p>';
  }

  function stopScanner() {
    scanGeneration += 1;
    if (scanFrame) {
      cancelAnimationFrame(scanFrame);
      scanFrame = 0;
    }
    if (scanStream) {
      for (const track of scanStream.getTracks()) track.stop();
      scanStream = null;
    }
    const video = get('scan-video');
    if (video) video.srcObject = null;
    get('scanner').hidden = true;
  }

  async function stopSession() {
    sessionGeneration += 1;
    clearTimeout(deckBroadcastTimer);
    stopScanner();
    const previous = session;
    session = null;
    const wasFollowing = role === 'audience' || role === 'remote';
    role = 'none';
    if (wasFollowing && !signal.aborted) onLeaveRemote();
    get('qr-grid').hidden = true;
    get('peers-bar').hidden = true;
    get('host-start').hidden = false;
    get('host-start').disabled = false;
    get('host-stop').hidden = true;
    get('audience-bar').hidden = true;
    get('remote-clicker').hidden = true;
    updateLivePill([]);
    await previous?.close();
  }

  function hostSnapshot() {
    return { markdown: getMarkdown(), index: state.slideIndex, step: state.stepIndex, blackout: state.blackout };
  }

  function packetPosition({ index, step, blackout }) {
    return {
      index: Number.isInteger(index) ? index : 0,
      step: Number.isInteger(step) ? step : 0,
      blackout: blackout === true
    };
  }

  async function startHost() {
    const stopping = stopSession();
    const generation = sessionGeneration;
    get('host-start').disabled = true;
    await stopping;
    if (generation !== sessionGeneration) return;
    report('Starting live WebRTC room...', 'loading', { id: 'remote-host-status' });
    try {
      const [{ drawQrCanvas, ensureQrEncoder, randomHex }, { connectLiveSession, fitsLiveDeck }] = await Promise.all([
        import(qrUrl),
        import(sessionUrl)
      ]);
      await ensureQrEncoder();
      if (generation !== sessionGeneration) return;
      if (!fitsLiveDeck(getMarkdown())) {
        throw new Error('Live sharing supports Markdown decks up to 1 MiB. Reduce the size of embedded images.');
      }
      const roomCode = randomHex(16);
      const secret = randomHex(8);
      const remoteHref = buildShareUrl('remote', `${roomCode}:${secret}`);
      const audienceHref = buildShareUrl('follow', roomCode);

      role = 'host';
      const connected = await connectLiveSession({
        role: 'host',
        roomCode,
        secret,
        getSnapshot: hostSnapshot,
        onCommand: packet => {
          if (generation !== sessionGeneration) return;
          if (packet.action === 'next') onStepChange(1);
          else if (packet.action === 'prev') onStepChange(-1);
          else if (packet.action === 'blackout') onToggleBlackout();
          else if (packet.action === 'goto' && Number.isInteger(packet.index)) {
            onSelectSlide(packet.index, { stepIndex: 0 });
          }
        },
        onPeersChange: peers => {
          if (generation === sessionGeneration) updateLivePill(peers);
        },
        onError: err => {
          if (generation === sessionGeneration) report(err?.message || 'Could not sync live room', 'error', { id: 'remote-host-status' });
        }
      });

      if (generation !== sessionGeneration) {
        await connected.close();
        return;
      }
      session = connected;
      get('remote-link').value = remoteHref;
      get('audience-link').value = audienceHref;
      drawQrCanvas(get('remote-qr'), remoteHref);
      drawQrCanvas(get('audience-qr'), audienceHref);
      get('qr-grid').hidden = false;
      get('host-start').hidden = true;
      get('host-stop').hidden = false;
      updateLivePill([]);
      report('Live room ready — scan a QR code', 'success', { id: 'remote-host-status' });
    } catch (err) {
      if (generation !== sessionGeneration) return;
      void stopSession();
      report(err?.message || 'Could not connect to signaling relays', 'error', { id: 'remote-host-status' });
    }
  }

  async function joinRemote({ role: targetRole, roomCode, secret }) {
    const stopping = stopSession();
    const generation = sessionGeneration;
    await stopping;
    if (generation !== sessionGeneration) return;
    role = targetRole;
    audiencePinned = true;

    if (targetRole === 'remote') {
      get('remote-clicker').hidden = false;
      get('clicker-status').textContent = 'Connecting to presenter…';
    } else {
      get('audience-bar').hidden = false;
      get('audience-status').textContent = 'Connecting to presenter…';
      get('audience-snap').hidden = true;
    }

    try {
      const { connectLiveSession } = await import(sessionUrl);
      if (generation !== sessionGeneration) return;
      const connected = await connectLiveSession({
        role: targetRole,
        roomCode,
        secret,
        onSync: packet => {
          if (generation !== sessionGeneration) return;
          latestHostPos = packetPosition(packet);
          if (typeof packet.markdown === 'string') {
            const pos = targetRole === 'audience' && !audiencePinned
              ? { index: state.slideIndex, step: state.stepIndex, blackout: state.blackout }
              : latestHostPos;
            onApplyRemoteDeck(packet.markdown, pos);
          }
          if (targetRole === 'remote') {
            get('clicker-status').textContent = 'Connected · Live Control';
            renderClicker();
          } else {
            get('audience-status').textContent = 'LIVE FOLLOW-ALONG';
            get('audience-title').textContent = state.deck.meta.title;
            onStartAudienceStage();
          }
        },
        onState: packet => {
          if (generation !== sessionGeneration) return;
          latestHostPos = packetPosition(packet);
          if (targetRole === 'remote' || audiencePinned) {
            onSelectSlide(latestHostPos.index, {
              stepIndex: latestHostPos.step,
              blackout: latestHostPos.blackout,
              fromRemote: true
            });
          } else {
            get('audience-snap').hidden = false;
          }
        },
        onPeersChange: peers => {
          if (generation !== sessionGeneration) return;
          if (targetRole === 'remote' && peers.length === 0) {
            get('clicker-status').textContent = 'Waiting for presenter…';
          }
        }
      });
      if (generation !== sessionGeneration) {
        await connected.close();
        return;
      }
      session = connected;
    } catch (err) {
      if (generation !== sessionGeneration) return;
      void stopSession();
      report(err?.message || 'Could not join live room', 'error');
    }
  }

  async function startScanner() {
    stopScanner();
    if (!navigator.mediaDevices?.getUserMedia) {
      report('Camera access is unavailable in this browser', 'warning');
      return;
    }
    const generation = scanGeneration;
    const scanner = get('scanner');
    const video = get('scan-video');
    const status = get('scan-status');
    scanner.hidden = false;
    status.textContent = 'Starting camera…';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (generation !== scanGeneration) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      scanStream = stream;
      video.srcObject = stream;
      await video.play();
      if (generation !== scanGeneration) return;
      status.textContent = 'Point camera at an MD Slides QR code.';
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const [{ parseShareInput }, { loadScriptOnce }] = await Promise.all([
        import(shareUrl),
        import(qrUrl)
      ]);
      await loadScriptOnce(jsQrUrl);
      if (generation !== scanGeneration) return;

      let lastScan = -Infinity;
      const tick = now => {
        if (generation !== scanGeneration || !scanStream) return;
        if (now - lastScan >= 120 && video.readyState >= 2 && window.jsQR) {
          lastScan = now;
          const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
          canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
          canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const hit = window.jsQR(img.data, img.width, img.height);
          if (hit?.data) {
            const parsed = parseShareInput(hit.data);
            if (parsed) {
              stopScanner();
              modal.closeModal();
              void joinRemote(parsed);
              return;
            }
          }
        }
        scanFrame = requestAnimationFrame(tick);
      };
      scanFrame = requestAnimationFrame(tick);
    } catch {
      if (generation !== scanGeneration) return;
      stopScanner();
      report('Camera permission denied or unavailable', 'warning');
    }
  }

  function notifyHostState() {
    if (role !== 'host' || !session) return;
    session.broadcastState({
      index: state.slideIndex,
      step: state.stepIndex,
      blackout: state.blackout
    });
  }

  function notifyHostDeck() {
    if (role !== 'host' || !session) return;
    clearTimeout(deckBroadcastTimer);
    deckBroadcastTimer = setTimeout(() => {
      session?.broadcastDeck(hostSnapshot());
    }, 220);
  }

  async function copyInput(inputId) {
    const value = get(inputId).value;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      report('Could not copy the share link', 'error');
      return;
    }
    report('Copied share link', 'success');
  }

  // Event listeners
  get('host-start').addEventListener('click', () => { void startHost(); }, { signal });
  get('host-stop').addEventListener('click', () => { void stopSession(); report('Live room stopped', 'info'); }, { signal });
  get('copy-remote').addEventListener('click', () => { void copyInput('remote-link'); }, { signal });
  get('copy-audience').addEventListener('click', () => { void copyInput('audience-link'); }, { signal });
  get('scan-open').addEventListener('click', () => { void startScanner(); }, { signal });
  get('scan-stop').addEventListener('click', stopScanner, { signal });

  get('remote-join').addEventListener('submit', async event => {
    event.preventDefault();
    const input = event.currentTarget.elements.link.value;
    const { parseShareInput } = await import(shareUrl);
    const parsed = parseShareInput(input);
    if (!parsed) {
      report('Paste a valid #follow= or #remote= link or 32-char room code', 'warning');
      return;
    }
    modal.closeModal();
    void joinRemote(parsed);
  }, { signal });

  // Phone Remote clicker controls
  get('clicker-prev').addEventListener('click', () => {
    navigator.vibrate?.(16);
    session?.sendCommand('prev');
  }, { signal });
  get('clicker-next').addEventListener('click', () => {
    navigator.vibrate?.(16);
    session?.sendCommand('next');
  }, { signal });
  get('clicker-blackout').addEventListener('click', () => {
    navigator.vibrate?.(24);
    session?.sendCommand('blackout');
  }, { signal });
  get('clicker-grid').addEventListener('click', onOpenOverview, { signal });
  get('clicker-exit').addEventListener('click', () => {
    window.history.replaceState(null, '', window.location.pathname);
    void stopSession();
  }, { signal });

  // Audience controls
  get('audience-snap').addEventListener('click', () => {
    audiencePinned = true;
    get('audience-snap').hidden = true;
    onSelectSlide(latestHostPos.index, {
      stepIndex: latestHostPos.step,
      blackout: latestHostPos.blackout,
      fromRemote: true
    });
  }, { signal });
  get('audience-leave').addEventListener('click', () => {
    window.history.replaceState(null, '', window.location.pathname);
    void stopSession();
  }, { signal });

  return {
    getRole: () => role,
    onLocalNavigation() {
      if (role === 'audience') {
        audiencePinned = false;
        get('audience-snap').hidden = false;
      }
    },
    sendRemoteGoto(index) {
      if (role === 'remote') session?.sendCommand('goto', { index });
    },
    sendRemoteStep(delta) {
      if (role === 'remote') session?.sendCommand(delta > 0 ? 'next' : 'prev');
    },
    sendRemoteBlackout() {
      if (role === 'remote') session?.sendCommand('blackout');
    },
    joinRemote,
    stopScanner,
    stopSession,
    notifyHostState,
    notifyHostDeck,
    renderClicker
  };
}
