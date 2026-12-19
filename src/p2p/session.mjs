import { joinRoom } from '../../lib/nostr.bundle.mjs?v=sw-2';

const appId = 'gabibrawl-md-slides-v1';
const iceServers = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' }
];

const maxSnapshotBytes = 1024 * 1024;
const encoder = new TextEncoder();

export function fitsLiveDeck(markdown) {
  return encoder.encode(JSON.stringify({ kind: 'deck-sync', markdown })).byteLength <= maxSnapshotBytes - 256;
}

export async function connectLiveSession({
  role,
  roomCode,
  secret = '',
  getSnapshot,
  onSync,
  onState,
  onCommand,
  onPeersChange,
  onError
}) {
  const room = joinRoom({
    appId,
    identity: 'none',
    maxUsers: 24,
    rtcConfig: { iceServers }
  }, roomCode);

  const action = room.makeAction('md-slides-sync-v1', { maxPayloadBytes: maxSnapshotBytes });
  const peers = new Map();
  let closed = false;
  let presenterId = null;

  try {
    await room.getSelf();
  } catch (err) {
    await room.leave().catch(() => {});
    onError?.(err);
    throw err;
  }

  function emitPeers() {
    const list = [...peers.entries()].map(([id, info]) => ({ id, ...info }));
    onPeersChange?.(list);
  }

  action.onMessage((packet, { peerId }) => {
    if (closed || !packet || typeof packet !== 'object') return;
    if (packet.kind === 'hello') {
      const peerRole = packet.role === 'remote' ? 'remote' : 'audience';
      peers.set(peerId, { role: peerRole, label: String(packet.label || peerRole).slice(0, 32) });
      emitPeers();
      if (role === 'host') broadcastDeck(getSnapshot(), peerId);
      return;
    }
    if (role !== 'host') {
      if (presenterId && peerId !== presenterId) return;
      if (packet.kind === 'deck-sync' && typeof packet.markdown === 'string') {
        presenterId = peerId;
        onSync?.(packet);
      } else if (packet.kind === 'state' && presenterId === peerId) {
        onState?.(packet);
      }
      return;
    }
    if (role === 'host' && packet.kind === 'cmd') {
      if (!secret || packet.secret !== secret) return;
      peers.set(peerId, { role: 'remote', label: 'Remote clicker' });
      emitPeers();
      onCommand?.(packet);
    }
  });

  room.onPeerJoin(({ peerId }) => {
    if (closed) return;
    if (!peers.has(peerId)) peers.set(peerId, { role: 'peer', label: 'Connected' });
    emitPeers();
    if (role !== 'host') {
      void action.send({ kind: 'hello', role, label: role === 'remote' ? 'Phone Remote' : 'Audience' }, { target: peerId }).catch(() => {});
    }
  }, { replay: true });

  room.onPeerLeave(({ peerId }) => {
    peers.delete(peerId);
    if (presenterId === peerId) presenterId = null;
    emitPeers();
  });

  function broadcastDeck(snapshot, peerId) {
    if (closed || role !== 'host' || !snapshot) return;
    if (!fitsLiveDeck(snapshot.markdown)) {
      onError?.(new Error('Live sharing supports Markdown decks up to 1 MiB. Reduce the size of embedded images.'));
      return;
    }
    void action.send({ kind: 'deck-sync', ...snapshot }, peerId ? { target: peerId } : undefined)
      .catch(error => { if (!closed) onError?.(error); });
  }

  function broadcastState(state) {
    if (closed || role !== 'host') return;
    void action.send({ kind: 'state', ...state }).catch(() => {});
  }

  function sendCommand(cmd, extra = {}) {
    if (closed || role !== 'remote' || !presenterId) return;
    void action.send({ kind: 'cmd', secret, action: cmd, ...extra }, { target: presenterId }).catch(() => {});
  }

  async function close() {
    if (closed) return;
    closed = true;
    peers.clear();
    emitPeers();
    await room.leave().catch(() => {});
  }

  return {
    role,
    roomCode,
    secret,
    broadcastDeck,
    broadcastState,
    sendCommand,
    close
  };
}
