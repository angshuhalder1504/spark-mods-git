const crypto = require('crypto');
const https = require('https');
const { URL } = require('url');

const RONG_APP_KEY = process.env.RONG_APP_KEY || 'ik1qhw0919fap';
const RONG_APP_SECRET = process.env.RONG_APP_SECRET || '';
const RONG_API_HOST = process.env.RONG_API_HOST || 'api-cn.ronghub.com';

const TOKEN_TTL_MS = 23 * 60 * 60 * 1000;
const MIN_FETCH_INTERVAL_MS = 5000;
const DISABLED_COOLDOWN_MS = 60 * 1000;

/** @type {Map<string, { token: string, expiresAt: number }>} */
const tokenCache = new Map();
/** @type {Map<string, { at: number, body: object }>} */
const disabledCache = new Map();
/** @type {Map<string, number>} */
const lastFetchAt = new Map();

function sha1Hex(value) {
  return crypto.createHash('sha1').update(value, 'utf8').digest('hex');
}

function postForm(host, path, headers, body) {
  return new Promise((resolve, reject) => {
    const payload = new URLSearchParams(body).toString();
    const req = https.request(
      {
        hostname: host,
        port: 443,
        path,
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, json: JSON.parse(raw) });
          } catch (err) {
            reject(new Error(`Rong API invalid JSON: ${raw.slice(0, 200)}`));
          }
        });
      },
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function fetchRongToken(userId, displayName) {
  const nonce = String(Math.floor(Math.random() * 1e9));
  const timestamp = String(Date.now());
  const signature = sha1Hex(RONG_APP_SECRET + nonce + timestamp);

  const { status, json } = await postForm(
    RONG_API_HOST,
    '/user/getToken.json',
    {
      'App-Key': RONG_APP_KEY,
      Nonce: nonce,
      Timestamp: timestamp,
      Signature: signature,
    },
    {
      userId: String(userId),
      name: displayName || `user_${userId}`,
      portraitUri: '',
    },
  );

  if (status !== 200 || !json || json.code !== 200 || !json.token) {
    const detail = json ? JSON.stringify(json) : `HTTP ${status}`;
    throw new Error(`Rong getToken failed: ${detail}`);
  }

  return String(json.token);
}

function disabledResponse(userId) {
  const key = String(userId);
  const cached = disabledCache.get(key);
  const now = Date.now();
  if (cached && now - cached.at < DISABLED_COOLDOWN_MS) {
    return cached.body;
  }

  const body = {
    code: 2,
    message: 'RONG_IM_NOT_CONFIGURED',
    data: null,
  };
  disabledCache.set(key, { at: now, body });
  return body;
}

/**
 * APK: GET /user/api/v1/users/device/token → RongCloud IM token (getRongToken).
 * Never return code=1 with empty data — that loops on onTokenIncorrect.
 */
async function getDeviceToken(userId) {
  const id = String(userId || '').trim();
  if (!id || id === '0') {
    return { code: 2, message: 'INVALID_USER_ID', data: null };
  }

  if (!RONG_APP_SECRET) {
    return disabledResponse(id);
  }

  const now = Date.now();
  const cached = tokenCache.get(id);
  if (cached && cached.expiresAt > now) {
    return { code: 1, message: 'SUCCESS', data: cached.token };
  }

  const last = lastFetchAt.get(id) || 0;
  if (now - last < MIN_FETCH_INTERVAL_MS && cached) {
    return { code: 1, message: 'SUCCESS', data: cached.token };
  }

  lastFetchAt.set(id, now);
  try {
    const token = await fetchRongToken(id, `Player_${id}`);
    tokenCache.set(id, { token, expiresAt: now + TOKEN_TTL_MS });
    return { code: 1, message: 'SUCCESS', data: token };
  } catch (err) {
    return {
      code: 4,
      message: err.message || 'RONG_TOKEN_ERROR',
      data: null,
    };
  }
}

module.exports = {
  getDeviceToken,
  isRongConfigured: () => Boolean(RONG_APP_SECRET),
};
