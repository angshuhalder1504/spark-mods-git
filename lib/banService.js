const fs = require('fs');
const path = require('path');

const DATA_DIR = '/data/data/com.termux/files/home/spark_api/BlockManGo/data';
const BANS_FILE = path.join(DATA_DIR, 'bans.json');
const DEVICES_FILE = path.join(DATA_DIR, 'device-registry.json');
const CREATIONS_FILE = path.join(DATA_DIR, 'account-creations.json');

const MASS_REG_WINDOW_MS = Number(process.env.MASS_REG_WINDOW_MS || 30000);
const MASS_REG_THRESHOLD = Number(process.env.MASS_REG_THRESHOLD || 10);

const DEVICE_KEYS = [
    'deviceId', 'deviceID', 'androidId', 'androidID', 'imei', 'IMEI',
    'oaid', 'OAID', 'idfa', 'IDFA', 'mac', 'macAddress', 'serial',
    'serialNo', 'uuid', 'advertisingId', 'googleAdId', 'openUDID',
];

function readJson(filePath, fallback) {
    try {
        if (!fs.existsSync(filePath)) return fallback;
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (_) {
        return fallback;
    }
}

function writeJson(filePath, data) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    fs.renameSync(tmp, filePath);
}

function loadBans() {
    return readJson(BANS_FILE, { users: {}, devices: {}, ips: {}, nickPatterns: [] });
}

function normalizeClientIp(value) {
    let ip = String(value || '').trim();
    if (ip.startsWith('::ffff:')) {
        ip = ip.slice(7);
    }
    return ip;
}

function extractClientIp(req) {
    const forwarded = req?.headers?.['x-forwarded-for'] || req?.headers?.['x-real-ip'];
    if (forwarded) {
        const first = String(forwarded).split(',')[0].trim();
        if (first) return normalizeClientIp(first);
    }
    return normalizeClientIp(req?.ip || req?.connection?.remoteAddress || req?.socket?.remoteAddress || '');
}

function saveBans(data) {
    writeJson(BANS_FILE, data);
}

function loadDevices() {
    return readJson(DEVICES_FILE, { users: {}, byFingerprint: {} });
}

function loadCreations() {
    return readJson(CREATIONS_FILE, { events: [], byFingerprint: {} });
}

function saveCreations(data) {
    writeJson(CREATIONS_FILE, data);
}

function saveDevices(data) {
    writeJson(DEVICES_FILE, data);
}

function normalizeId(value) {
    const raw = String(value || '').trim();
    return raw.length > 0 ? raw : '';
}

function collectDevicePayload(payload) {
    const out = {};
    const walk = (obj, prefix = '') => {
        if (!obj || typeof obj !== 'object') return;
        for (const [key, value] of Object.entries(obj)) {
            const lower = key.toLowerCase();
            if (value && typeof value === 'object') {
                walk(value, prefix);
                continue;
            }
            const str = normalizeId(value);
            if (!str) continue;
            if (DEVICE_KEYS.some((k) => lower === k.toLowerCase()) || lower.includes('device')) {
                out[key] = str;
            }
        }
    };
    walk(payload || {});
    return out;
}

function buildFingerprints(deviceFields) {
    const fps = new Set();
    for (const [key, value] of Object.entries(deviceFields || {})) {
        const v = normalizeId(value);
        if (!v) continue;
        fps.add(`${key}:${v}`);
        fps.add(v);
    }
    return Array.from(fps);
}

function linkUserDevices(userId, payload, meta = {}) {
    const uid = normalizeId(userId);
    if (!uid) return [];
    const fields = collectDevicePayload(payload);
    const fingerprints = buildFingerprints(fields);
    if (fingerprints.length === 0) return [];

    const store = loadDevices();
    store.users[uid] = store.users[uid] || {
        deviceIds: [],
        fingerprints: [],
        fields: {},
        lastSeen: 0,
        meta: {},
    };
    const row = store.users[uid];
    row.lastSeen = Date.now();
    row.fields = { ...row.fields, ...fields };
    row.meta = { ...row.meta, ...meta };

    for (const fp of fingerprints) {
        if (!row.fingerprints.includes(fp)) row.fingerprints.push(fp);
        store.byFingerprint[fp] = store.byFingerprint[fp] || [];
        if (!store.byFingerprint[fp].includes(uid)) store.byFingerprint[fp].push(uid);
    }
    for (const v of Object.values(fields)) {
        if (v && !row.deviceIds.includes(v)) row.deviceIds.push(v);
    }
    saveDevices(store);
    return fingerprints;
}

function getUserFingerprints(userId) {
    const uid = normalizeId(userId);
    const store = loadDevices();
    return store.users[uid]?.fingerprints || [];
}

function nickMatchesPattern(nickname, pattern, caseInsensitive = true) {
    const nick = String(nickname || '');
    const pat = String(pattern || '');
    if (!nick || !pat) return false;
    if (caseInsensitive) {
        return nick.toLowerCase().includes(pat.toLowerCase());
    }
    return nick.includes(pat);
}

function isIpBanned(ip) {
    const normalized = normalizeClientIp(ip);
    if (!normalized) return { banned: false, reason: null };
    const bans = loadBans();
    const row = bans.ips?.[normalized];
    if (row) {
        return {
            banned: true,
            reason: row.reason || 'This IP is banned.',
        };
    }
    return { banned: false, reason: null };
}

function banIp(ip, reason, by = 'system') {
    const normalized = normalizeClientIp(ip);
    if (!normalized) return false;
    const bans = loadBans();
    bans.ips = bans.ips || {};
    bans.ips[normalized] = {
        reason: String(reason || 'IP banned'),
        by,
        at: Date.now(),
    };
    saveBans(bans);
    return true;
}

function getIpsForUser(userId) {
    const uid = normalizeId(userId);
    if (!uid) return [];
    const store = loadDevices();
    const ips = new Set();
    const row = store.users[uid];
    if (row?.meta?.ip) ips.add(normalizeClientIp(row.meta.ip));
    for (const fp of row?.fingerprints || []) {
        for (const linkedId of store.byFingerprint[fp] || []) {
            const linked = store.users[String(linkedId)];
            if (linked?.meta?.ip) ips.add(normalizeClientIp(linked.meta.ip));
        }
    }
    return Array.from(ips).filter(Boolean);
}

function banIpsForUser(userId, reason, by = 'system') {
    const applied = [];
    for (const ip of getIpsForUser(userId)) {
        banIp(ip, reason, by);
        applied.push(ip);
    }
    return applied;
}

function getBanReasonForUser(userId, nickname, extraFingerprints = [], clientIp = null) {
    const uid = normalizeId(userId);
    const bans = loadBans();

    const ipCheck = isIpBanned(clientIp);
    if (ipCheck.banned) {
        return ipCheck.reason;
    }

    if (uid && bans.users[uid]) {
        return bans.users[uid].reason || 'You are banned from this server.';
    }

    const fingerprints = new Set([
        ...getUserFingerprints(uid),
        ...extraFingerprints.map(normalizeId).filter(Boolean),
    ]);
    for (const fp of fingerprints) {
        if (bans.devices[fp]) {
            return bans.devices[fp].reason || 'This device is banned.';
        }
    }

    for (const rule of bans.nickPatterns || []) {
        if (nickMatchesPattern(nickname, rule.pattern, rule.caseInsensitive !== false)) {
            return rule.reason || `Nickname is not allowed (${rule.pattern}).`;
        }
    }

    return null;
}

function isBanned({ userId, nickname, devicePayload = null, clientIp = null } = {}) {
    const fps = devicePayload ? buildFingerprints(collectDevicePayload(devicePayload)) : [];
    const reason = getBanReasonForUser(userId, nickname, fps, clientIp);
    return reason ? { banned: true, reason } : { banned: false, reason: null };
}

function banUser(userId, reason, by = 'system') {
    const uid = normalizeId(userId);
    if (!uid) return false;
    const bans = loadBans();
    bans.users[uid] = {
        reason: String(reason || 'Banned'),
        by,
        at: Date.now(),
    };
    saveBans(bans);
    return true;
}

function banDevice(fingerprint, reason, by = 'system') {
    const fp = normalizeId(fingerprint);
    if (!fp) return false;
    const bans = loadBans();
    bans.devices[fp] = {
        reason: String(reason || 'Device banned'),
        by,
        at: Date.now(),
    };
    saveBans(bans);
    return true;
}

function unbanUser(userId) {
    const uid = normalizeId(userId);
    if (!uid) return false;
    const bans = loadBans();
    if (!bans.users?.[uid]) return false;
    delete bans.users[uid];
    saveBans(bans);
    return true;
}

function unbanDevice(fingerprint) {
    const fp = normalizeId(fingerprint);
    if (!fp) return false;
    const bans = loadBans();
    if (!bans.devices?.[fp]) return false;
    delete bans.devices[fp];
    saveBans(bans);
    return true;
}

function unbanAllDevicesForUser(userId) {
    const fps = getUserFingerprints(userId);
    const removed = [];
    for (const fp of fps) {
        if (unbanDevice(fp)) removed.push(fp);
    }
    return removed;
}

function banAllDevicesForUser(userId, reason, by = 'system') {
    const fps = getUserFingerprints(userId);
    for (const fp of fps) {
        banDevice(fp, reason, by);
    }
    return fps;
}

function addNickPattern(pattern, reason, by = 'system') {
    const pat = normalizeId(pattern);
    if (!pat) return false;
    const bans = loadBans();
    bans.nickPatterns = Array.isArray(bans.nickPatterns) ? bans.nickPatterns : [];
    const existing = bans.nickPatterns.find((r) => String(r.pattern).toLowerCase() === pat.toLowerCase());
    if (existing) {
        existing.reason = reason;
        existing.by = by;
        existing.at = Date.now();
    } else {
        bans.nickPatterns.push({
            pattern: pat,
            reason: String(reason || `Banned nickname pattern: ${pat}`),
            caseInsensitive: true,
            by,
            at: Date.now(),
        });
    }
    saveBans(bans);
    return true;
}

function banUserAndDevices(userId, nickname, reason, by = 'system') {
    const uid = normalizeId(userId);
    if (!uid) return { userId: null, devices: [], ips: [] };
    banUser(uid, reason, by);
    const devices = banAllDevicesForUser(uid, reason, by);
    const ips = banIpsForUser(uid, reason, by);
    return { userId: uid, nickname, devices, ips };
}

function banUserFull(userId, nickname, reason, by = 'system', nickPatterns = []) {
    for (const pattern of nickPatterns) {
        addNickPattern(pattern, reason, by);
    }
    return banUserAndDevices(userId, nickname, reason, by);
}

function enforceNicknamePolicy(userId, nickname, payload = null) {
    const check = isBanned({ userId, nickname, devicePayload: payload });
    if (!check.banned) return check;
    const uid = normalizeId(userId);
    if (uid) {
        banUser(uid, check.reason, 'nickname-policy');
        if (payload) linkUserDevices(uid, payload);
        banAllDevicesForUser(uid, check.reason, 'nickname-policy');
    }
    return check;
}

function formatBanError(reason) {
    const text = String(reason || 'You are banned.').trim();
    return text.startsWith('BANNED:') ? text : `BANNED: ${text}`;
}

/** HTTP 403 → клиент вызывает onServerError и заполняет error box (timerHint / user_be_report). */
const BAN_HTTP_STATUS = 403;

function buildBanPayload(reason) {
    const text = formatBanError(reason);
    return {
        code: BAN_HTTP_STATUS,
        message: text,
        info: text,
        data: null,
    };
}

function sendBanResponse(res, reasonOrMessage) {
    const raw = String(reasonOrMessage || '').trim();
    const reason = raw.replace(/^BANNED:\s*/i, '').trim() || 'You are banned from this server.';
    return res.status(BAN_HTTP_STATUS).json(buildBanPayload(reason));
}

function isBanApiCode(code) {
    return Number(code) === 1003 || Number(code) === BAN_HTTP_STATUS;
}

function extractDeviceFromRequest(req) {
    const payload = { ...(req?.body || {}) };
    for (const [key, value] of Object.entries(req?.headers || {})) {
        if (/device|android|imei|oaid|uuid|mac|serial|idfa/i.test(key)) {
            payload[key] = value;
        }
    }
    return payload;
}

function isDeviceBanned(devicePayload) {
    const fps = buildFingerprints(collectDevicePayload(devicePayload || {}));
    const bans = loadBans();
    for (const fp of fps) {
        if (bans.devices[fp]) {
            return {
                banned: true,
                reason: bans.devices[fp].reason || 'This device is banned.',
            };
        }
    }
    return { banned: false, reason: null };
}

function recordAccountCreation(userId, devicePayload) {
    const uid = normalizeId(userId);
    const fps = buildFingerprints(collectDevicePayload(devicePayload || {}));
    if (!uid) return { fingerprints: fps, userIds: [] };
    if (fps.length > 0) {
        linkUserDevices(uid, devicePayload);
    }

    const store = loadCreations();
    const now = Date.now();
    store.events = Array.isArray(store.events) ? store.events : [];
    store.byFingerprint = store.byFingerprint || {};

    if (fps.length > 0) {
        store.events.push({ userId: uid, at: now, fingerprints: fps });
        for (const fp of fps) {
            store.byFingerprint[fp] = store.byFingerprint[fp] || [];
            store.byFingerprint[fp].push({ userId: uid, at: now });
        }
    }

    store.events = store.events.filter((row) => now - Number(row.at || 0) <= MASS_REG_WINDOW_MS);
    for (const [fp, rows] of Object.entries(store.byFingerprint)) {
        store.byFingerprint[fp] = (rows || []).filter((row) => now - Number(row.at || 0) <= MASS_REG_WINDOW_MS);
        if (store.byFingerprint[fp].length === 0) delete store.byFingerprint[fp];
    }
    saveCreations(store);

    const userIds = new Set();
    for (const fp of fps) {
        for (const row of store.byFingerprint[fp] || []) {
            userIds.add(String(row.userId));
        }
    }
    return { fingerprints: fps, userIds: Array.from(userIds) };
}

function enforceMassRegistration(devicePayload) {
    const fps = buildFingerprints(collectDevicePayload(devicePayload || {}));
    if (fps.length === 0) return null;

    const store = loadCreations();
    const now = Date.now();
    const userIds = new Set();
    for (const fp of fps) {
        for (const row of store.byFingerprint[fp] || []) {
            if (now - Number(row.at || 0) <= MASS_REG_WINDOW_MS) {
                userIds.add(String(row.userId));
            }
        }
    }

    if (userIds.size < MASS_REG_THRESHOLD) {
        return null;
    }

    const reason = `BANNED: mass account creation (${userIds.size} accounts in ${Math.round(MASS_REG_WINDOW_MS / 1000)}s)`;
    for (const fp of fps) {
        banDevice(fp, reason, 'mass-registration');
    }
    return {
        reason,
        userIds: Array.from(userIds),
        fingerprints: fps,
    };
}

function purgeDeviceRegistryUser(userId) {
    const uid = normalizeId(userId);
    if (!uid) return;
    const store = loadDevices();
    const row = store.users[uid];
    if (row && Array.isArray(row.fingerprints)) {
        for (const fp of row.fingerprints) {
            if (!store.byFingerprint[fp]) continue;
            store.byFingerprint[fp] = store.byFingerprint[fp].filter((id) => String(id) !== uid);
            if (store.byFingerprint[fp].length === 0) delete store.byFingerprint[fp];
        }
    }
    delete store.users[uid];
    saveDevices(store);
}

module.exports = {
    BANS_FILE,
    DEVICES_FILE,
    loadBans,
    saveBans,
    loadDevices,
    linkUserDevices,
    getUserFingerprints,
    collectDevicePayload,
    buildFingerprints,
    isBanned,
    getBanReasonForUser,
    isIpBanned,
    banIp,
    banIpsForUser,
    getIpsForUser,
    normalizeClientIp,
    extractClientIp,
    banUser,
    unbanUser,
    banDevice,
    unbanDevice,
    unbanAllDevicesForUser,
    banAllDevicesForUser,
    addNickPattern,
    banUserAndDevices,
    banUserFull,
    enforceNicknamePolicy,
    formatBanError,
    BAN_HTTP_STATUS,
    buildBanPayload,
    sendBanResponse,
    isBanApiCode,
    nickMatchesPattern,
    extractDeviceFromRequest,
    isDeviceBanned,
    recordAccountCreation,
    enforceMassRegistration,
    purgeDeviceRegistryUser,
    MASS_REG_WINDOW_MS,
    MASS_REG_THRESHOLD,
    CREATIONS_FILE,
};
