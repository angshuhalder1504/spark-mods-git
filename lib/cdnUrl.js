const hostConfig = require('../config/host');

function cdnBase() {
    return String(hostConfig.cdnUrl || 'http://77.90.25.133:9090').replace(/\/$/, '');
}

function joinCdn(...parts) {
    const rest = parts
        .filter((part) => part !== undefined && part !== null && String(part).length > 0)
        .map((part) => String(part).replace(/^\/+|\/+$/g, ''))
        .join('/');
    return rest ? `${cdnBase()}/${rest}` : cdnBase();
}

function isDirectCdnOrigin(origin) {
    try {
        const u = new URL(origin);
        if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) return true;
        const port = u.port || (u.protocol === 'https:' ? '443' : '80');
        return ['9090', '3888', '7555', '3001'].includes(port);
    } catch (_) {
        return false;
    }
}

function normalizeImageUrl(url) {
    let raw = String(url || '').trim();
    if (!raw) return '';

    const base = cdnBase();
    const rules = [
        [/^https?:\/\/cdn\.vukz\.lol\//i, `${base}/`],
        [/^https?:\/\/cdn\.vukz\.lol:9090\//i, `${base}/`],
        [/^https?:\/\/77\.90\.25\.133:9090\//i, `${base}/`],
        [/^http:\/\/77\.90\.25\.133:3888\//i, `${base}/`],
        [/^http:\/\/localhost:3000\//i, `${base}/`],
        [/^http:\/\/192\.168\.1\.35:3888\//i, `${base}/`],
        [/^https:\/\/static\.resquared\.studio\/events\//i, `${base}/events/`],
        [/^https:\/\/static\.resquared\.studio\/icons\//i, `${base}/decorations/`],
        [/^https:\/\/static-hatcoins\.vercel\.app\/Banners\//i, `${base}/Banners/`],
        [/^https:\/\/static-hatcoins\.vercel\.app\/decorations\//i, `${base}/decorations/`],
    ];

    for (const [pattern, replacement] of rules) {
        if (pattern.test(raw)) {
            raw = raw.replace(pattern, replacement);
            break;
        }
    }

    if (/^https:\/\/77\.90\.25\.133:/i.test(raw)) {
        raw = raw.replace(/^https:/i, 'http:');
    }

    // Keep direct IP CDN on plain HTTP — no TLS on :9090.
    if (/^http:\/\//i.test(raw) && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(raw)) {
        const match = raw.match(/^(https?:\/\/[^/]+)/i);
        if (match && !isDirectCdnOrigin(match[1])) {
            raw = `https://${raw.slice('http://'.length)}`;
        }
    }

    raw = raw.replace('/icons/', '/decorations/');
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
        const match = raw.match(/^(https?:\/\/[^/]+)(\/.*)?$/i);
        if (match) {
            const origin = match[1];
            const path = (match[2] || '').replace(/\/{2,}/g, '/');
            return `${origin}${path}`;
        }
    }
    return raw;
}

function normalizeImageFields(value) {
    if (Array.isArray(value)) {
        return value.map(normalizeImageFields);
    }
    if (!value || typeof value !== 'object') {
        return value;
    }

    const imageKeys = new Set([
        'picurl', 'pic', 'image', 'image_zh', 'rewardpic', 'iconurl',
        'headpic', 'profilepic', 'gamecoverpic', 'authorheadpic',
    ]);

    const out = {};
    for (const [key, raw] of Object.entries(value)) {
        const lower = key.toLowerCase();
        if (lower === 'bannerpic' && Array.isArray(raw)) {
            out[key] = raw.map((item) => normalizeImageUrl(item));
            continue;
        }
        if (typeof raw === 'string' && imageKeys.has(lower)) {
            out[key] = normalizeImageUrl(raw);
            continue;
        }
        if (lower === 'url' && typeof raw === 'string' && /^https?:\/\//i.test(raw) && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(raw)) {
            out[key] = normalizeImageUrl(raw);
            continue;
        }
        out[key] = normalizeImageFields(raw);
    }
    return out;
}

module.exports = {
    cdnBase,
    joinCdn,
    normalizeImageUrl,
    normalizeImageFields,
};
