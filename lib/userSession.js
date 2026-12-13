const webtoken = require("./webtoken");
const { client, connectRedis } = require("../redis");

const SESSION_TTL_SEC = 30 * 24 * 3600;
const SESSION_KEY = "cache.user.session.%s";

function sessionKey(userId) {
    return SESSION_KEY.replace("%s", String(userId));
}

function normalizeAccessToken(raw) {
    let token = String(raw || "").trim();
    if (token.toLowerCase().startsWith("bearer ")) {
        token = token.slice(7).trim();
    }
    return token;
}

async function saveSession(userId, dbToken, userToken) {
    await connectRedis();
    await client.set(
        sessionKey(userId),
        JSON.stringify({
            userId: String(userId),
            dbToken,
            userToken,
            createdAt: Date.now(),
        }),
        { EX: SESSION_TTL_SEC }
    );
}

async function createSessionForUser(userId, extraPayload = {}) {
    const tokens = webtoken.create({ userId: String(userId), ...extraPayload });
    await saveSession(userId, tokens.dbToken, tokens.userToken);
    return tokens.userToken;
}

function getAccessTokenFromRequest(req) {
    const h = req.headers || {};
    return normalizeAccessToken(
        h["access-token"]
        || h["Access-Token"]
        || h.accesstoken
        || h.token
        || ""
    );
}

function getUserIdFromRequest(req) {
    const h = req.headers || {};
    return String(h.userid || h.userId || h["x-shahe-uid"] || "").trim();
}

async function verifySession(userId, accessToken) {
    const uid = String(userId || "").trim();
    const token = normalizeAccessToken(accessToken);

    if (!uid || !token) {
        return { ok: false, message: "Authentication required" };
    }

    const signed = webtoken.verifyAccessToken(token, uid);
    if (!signed.ok) {
        return signed;
    }

    // Кэшируем сессию в Redis (не обязательно для проверки, но ускоряет повторные запросы).
    try {
        await saveSession(uid, signed.dbToken, token);
    } catch (_) {
        /* Redis недоступен — вход всё равно разрешён по подписи токена */
    }

    return { ok: true, userId: uid, payload: signed.payload };
}

module.exports = {
    saveSession,
    createSessionForUser,
    verifySession,
    getAccessTokenFromRequest,
    getUserIdFromRequest,
    normalizeAccessToken,
};
