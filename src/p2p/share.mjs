export function parseShareHash(hash = window.location.hash) {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const follow = (params.get('follow') || '').trim().toLowerCase();
  if (/^[a-f0-9]{32}$/.test(follow)) {
    return { role: 'audience', roomCode: follow, secret: '' };
  }
  const remote = (params.get('remote') || '').trim().toLowerCase();
  const remoteMatch = remote.match(/^([a-f0-9]{32}):([a-f0-9]{16,32})$/);
  if (remoteMatch) {
    return { role: 'remote', roomCode: remoteMatch[1], secret: remoteMatch[2] };
  }
  return null;
}

export function parseShareInput(input) {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) return parseShareHash(trimmed);
  if (/^md-slides-follow:([a-f0-9]{32})$/i.test(trimmed)) {
    return { role: 'audience', roomCode: trimmed.split(':')[1].toLowerCase(), secret: '' };
  }
  if (/^md-slides-remote:([a-f0-9]{32}):([a-f0-9]{16,32})$/i.test(trimmed)) {
    const [, roomCode, secret] = trimmed.split(':');
    return { role: 'remote', roomCode: roomCode.toLowerCase(), secret: secret.toLowerCase() };
  }
  try {
    const url = new URL(trimmed);
    return parseShareHash(url.hash);
  } catch {
    if (/^[a-f0-9]{32}$/i.test(trimmed)) {
      return { role: 'audience', roomCode: trimmed.toLowerCase(), secret: '' };
    }
    return null;
  }
}
