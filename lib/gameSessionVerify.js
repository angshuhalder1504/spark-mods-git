'use strict';

const webtoken = require('./webtoken');

function getToken(req) {
  const headers = (req && req.headers) || {};
  let token = headers['access-token'] || headers['accesstoken'] || headers.token || headers.authorization || '';
  token = String(token).trim();
  if (token.toLowerCase().startsWith('bearer ')) token = token.slice(7).trim();
  return token;
}

/** Verify that the request carries a valid signed game token for the requested user. */
async function verifyGameDataAccess(userId, tableName, req) {
  const uid = String(userId || '').trim();
  if (!uid || !req) return { ok: false, message: 'Authentication required' };

  const token = getToken(req);
  if (!token) return { ok: false, message: 'Authentication required' };

  let signed;
  try {
    signed = webtoken.verifyAccessToken(token, uid);
  } catch (_) {
    signed = { ok: false };
  }

  if (!signed || !signed.ok) {
    return {
      ok: false,
      message: signed && signed.message
        ? signed.message
        : 'Invalid or expired access token'
    };
  }

  const payload = signed.payload;

  if (tableName && payload.gameId && String(tableName) !== String(payload.gameId)) {
    return { ok: false, message: 'Game access denied' };
  }

  return { ok: true, userId: uid, payload };
}

module.exports = { verifyGameDataAccess };
