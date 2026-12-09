// api/proxy.js — Vercel serverless CORS proxy
// Whitelist domain biar gak jadi open proxy.

export const config = {
  runtime: 'nodejs',
};

const ALLOWED = [
  'alightcreative.com',
  'www.alightcreative.com',
  'firebasestorage.googleapis.com',
];

const STRIP_HEADERS = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
]);

export default async function handler(req, res) {
  // CORS preflight
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'method not allowed' });
  }

  const target = req.query.url;
  if (!target || typeof target !== 'string') {
    return res.status(400).json({ error: 'url query required' });
  }

  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    return res.status(400).json({ error: 'invalid url' });
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return res.status(400).json({ error: 'protocol not allowed' });
  }

  const hostOk = ALLOWED.some(d =>
    parsed.hostname === d || parsed.hostname.endsWith('.' + d)
  );
  if (!hostOk) {
    return res.status(403).json({ error: 'domain not allowed' });
  }

  try {
    const upstream = await fetch(target, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 13; Pixel 7) ' +
          'AppleWebKit/537.36 (KHTML, like Gecko) ' +
          'Chrome/124.0 Mobile Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept': '*/*',
      },
    });

    res.status(upstream.status);

    upstream.headers.forEach((value, key) => {
      if (STRIP_HEADERS.has(key.toLowerCase())) return;
      // jangan override CORS yg udah kita set
      if (key.toLowerCase().startsWith('access-control-')) return;
      try { res.setHeader(key, value); } catch {}
    });

    // pastiin content-type video/blob tidak diubah
    if (!res.getHeader('content-type')) {
      res.setHeader('content-type', 'application/octet-stream');
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch (err) {
    res.status(502).json({
      error: 'upstream fetch failed',
      detail: String(err && err.message || err),
    });
  }
}
