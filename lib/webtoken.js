const crypto = require("crypto");
const authConfig = require("../config/auth.json");

const SECRET = process.env.JWT_SECRET || authConfig.jwtSecret || "change-me-jwt-secret-key";

function sign(payload, expiresInSec = 86400 * 7) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({
    ...payload,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + expiresInSec
  })).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function verify(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac("sha256", SECRET).update(`${header}.${body}`).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (data.exp && Math.floor(Date.now() / 1000) > data.exp) return null;
  return data;
}

function create(payload = {}) {
  const dbToken = crypto.randomBytes(24).toString("hex");
  const userToken = sign({ ...payload, dbToken });
  return { dbToken, userToken, token: userToken };
}

function verifyAccessToken(token, expectedUserId) {
  const decoded = verify(token);

  if (!decoded) {
    return { ok: false, message: "Invalid or expired access token" };
  }

  if (expectedUserId !== undefined &&
      String(decoded.userId) !== String(expectedUserId)) {
    return { ok: false, message: "User ID does not match access token" };
  }

  return {
    ok: true,
    payload: decoded,
    dbToken: decoded.dbToken
  };
}

module.exports = { sign, verify, create, verifyAccessToken };
