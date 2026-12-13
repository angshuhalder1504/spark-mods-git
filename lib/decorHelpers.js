const fs = require('fs');
const path = require('path');
const hostConfig = require('../config/host');

const DECORATIONS_DIR = process.env.DECORATIONS_DIR
    || '/root/bg/bmf-server/game-service-api-game-automation/database/files/decorations';

const TYPE_TO_FILE = {
    2: 'hair',
    3: 'glasses',
    4: 'face',
    5: 'animation',
    6: 'skin',
    7: 'background',
    8: 'top',
    9: 'pants',
    10: 'shoes',
    11: 'hat',
    13: 'scarf',
    14: 'wings',
    15: 'crown',
};

const CATEGORY_TO_TYPES = {
    1: [8, 9, 10],
    2: [2],
    3: [11, 13, 14, 15, 3],
    4: [4],
    5: [5],
    6: [6],
    7: [7],
};

const FALLBACK_ICON_URL = `${String(hostConfig.cdnUrl || '').replace(/\/$/, '')}/Shop/decorationshop_gold@2x.png`;

let catalogIndex = null;
const typeFileCache = new Map();

function getIconBase() {
    return `${String(hostConfig.cdnUrl || 'http://77.90.25.133:9090').replace(/\/$/, '')}/decorations`;
}

function resolveIconUrl(iconUrl, typeId, id) {
    const folder = TYPE_TO_FILE[Number(typeId || 0)];
    const decorId = Number(id || 0);
    if (folder && decorId > 0) {
        return `${getIconBase()}/${folder}/${decorId}.png`;
    }
    let raw = String(iconUrl || '').trim();
    if (raw.includes('{base}')) {
        return raw.replace('{base}', getIconBase());
    }
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
        const decorBase = getIconBase();
        if (raw.includes('static-hatcoins.vercel.app/decorations')) {
            return raw.replace('https://static-hatcoins.vercel.app/decorations', decorBase);
        }
        return raw;
    }
    return raw || FALLBACK_ICON_URL;
}

function readTypeFile(typeId) {
    const key = Number(typeId || 0);
    if (!key) return [];
    if (typeFileCache.has(key)) return typeFileCache.get(key);
    const fileName = TYPE_TO_FILE[key];
    if (!fileName) {
        typeFileCache.set(key, []);
        return [];
    }
    const filePath = path.join(DECORATIONS_DIR, `${fileName}.json`);
    try {
        if (!fs.existsSync(filePath)) {
            typeFileCache.set(key, []);
            return [];
        }
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const rows = Array.isArray(parsed) ? parsed : [];
        typeFileCache.set(key, rows);
        return rows;
    } catch (_) {
        typeFileCache.set(key, []);
        return [];
    }
}

function readDecorationCategory(categoryId) {
    const types = CATEGORY_TO_TYPES[Number(categoryId || 0)];
    if (!types) return [];
    let items = [];
    for (const typeId of types) {
        items = items.concat(readTypeFile(typeId));
    }
    return items;
}

function buildCatalogIndex() {
    if (catalogIndex) return catalogIndex;
    catalogIndex = new Map();
    for (const typeId of Object.keys(TYPE_TO_FILE)) {
        for (const item of readTypeFile(typeId)) {
            const id = Number(item?.id || 0);
            if (id > 0) catalogIndex.set(id, item);
        }
    }
    return catalogIndex;
}

function resolveProfileSex(user) {
    const profileSex = Number(user?.sex || 0);
    if (profileSex === 1 || profileSex === 2) return profileSex;
    return 1;
}

function resolveUserSex(user) {
    return resolveProfileSex(user);
}

function decorationMatchesSex(item, sex) {
    const itemSex = Number(item?.sex || 0);
    const userSex = Number(sex || 1);
    return itemSex === userSex || itemSex === 0;
}

function getDecorationTypeById(decorationId) {
    const raw = String(decorationId || '').trim();
    if (raw.length <= 5) return 0;
    return Number(raw.slice(0, -5)) || 0;
}

function readDecorationType(typeOrCategoryId) {
    const id = Number(typeOrCategoryId || 0);
    if (CATEGORY_TO_TYPES[id]) {
        return readDecorationCategory(id);
    }
    return readTypeFile(id);
}

function findDecorationById(decorationId) {
    const id = Number(decorationId || 0);
    if (!id) return null;
    return buildCatalogIndex().get(id) || null;
}

function normalizeDecorationItem(item, hasPurchase, status) {
    const typeId = Number(item?.typeId || getDecorationTypeById(item?.id));
    const decorId = Number(item?.id || 0);
    return {
        ...item,
        iconUrl: resolveIconUrl(item?.iconUrl, typeId, decorId),
        hasPurchase: hasPurchase ? 1 : 0,
        status: status ? 1 : 0,
        limited: 0,
        isLimited: 0,
        isLimit: 0,
        limit: 0,
        limitType: 0,
        isTimeLimit: 0,
        remainCount: 0,
        limitCount: 0,
        quantity: Number(item.quantity || 1),
    };
}

function isOwnedDefault(item, sex, vip = 0) {
    const free = Number(item.currency || 0) === 0 && Number(item.price || 0) === 0;
    const sexOk = decorationMatchesSex(item, sex);
    const vipOk = Number(item.vip || 0) <= Number(vip || 0);
    return free && sexOk && vipOk;
}

function filterDecorationIdsBySex(decorationIds, sex) {
    const out = [];
    for (const raw of decorationIds || []) {
        const id = Number(typeof raw === 'object' ? raw?.id || raw : raw);
        if (!id) continue;
        const item = findDecorationById(id);
        if (item && decorationMatchesSex(item, sex)) {
            out.push(id);
        }
    }
    return out;
}

function getDefaultDressingForSex(sex, vip = 0) {
    const index = buildCatalogIndex();
    const seenTypes = new Set();
    const owned = [];
    const using = [];
    const ownedIds = new Set();
    const defaults = Array.from(index.values())
        .filter((item) => decorationMatchesSex(item, sex) && isOwnedDefault(item, sex, vip))
        .sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
    for (const item of defaults) {
        const typeId = Number(item.typeId || 0);
        if (seenTypes.has(typeId)) continue;
        seenTypes.add(typeId);
        const id = Number(item.id || 0);
        if (!id) continue;
        using.push({ id });
        if (!ownedIds.has(id)) {
            ownedIds.add(id);
            owned.push({ id });
        }
    }
    return { owned, using };
}

function applyDefaultDressingForNewUser(user) {
    if (!user || user.dressingInitialized) return false;
    const hasUsing = Array.isArray(user.dressingUsing) && user.dressingUsing.length > 0;
    const hasOwned = Array.isArray(user.dressingOwned) && user.dressingOwned.length > 0;
    if (hasUsing || hasOwned) {
        user.dressingInitialized = true;
        return false;
    }
    user.dressingOwned = [];
    user.dressingUsing = [];
    user.dressingInitialized = true;
    return true;
}

function sanitizeUserDressing(user) {
    if (!user) return user;
    const sex = resolveProfileSex(user);
    const index = buildCatalogIndex();
    const owned = [];
    const ownedIds = new Set();
    for (const row of user.dressingOwned || []) {
        const id = Number(row?.id || row || 0);
        const item = index.get(id);
        if (!item || !decorationMatchesSex(item, sex)) continue;
        if (ownedIds.has(id)) continue;
        ownedIds.add(id);
        owned.push({ id });
    }
    const using = [];
    const seenTypes = new Set();
    for (const row of user.dressingUsing || []) {
        const id = Number(row?.id || row || 0);
        const item = index.get(id);
        if (!item || !decorationMatchesSex(item, sex)) continue;
        const typeId = Number(item.typeId || getDecorationTypeById(id));
        if (seenTypes.has(typeId)) continue;
        seenTypes.add(typeId);
        using.push({ id });
        if (!ownedIds.has(id)) {
            ownedIds.add(id);
            owned.push({ id });
        }
    }
    user.dressingOwned = owned;
    user.dressingUsing = using;
    return user;
}

function normalizeGameSkinPayload(skin) {
    const out = {};
    for (const [key, value] of Object.entries(skin || {})) {
        if (value === undefined || value === null || value === '') continue;
        out[key] = String(value);
    }
    return out;
}

function buildGameSkin(decorationIds) {
    const SKIN_KEYS = {
        2: 'custom_hair',
        3: 'custom_glasses',
        4: 'custom_face',
        5: 'animation_idle',
        6: 'skin_color',
        8: 'clothes_tops',
        9: 'clothes_pants',
        10: 'custom_shoes',
        11: 'custom_hat',
        13: 'custom_scarf',
        14: 'custom_wing',
        15: 'custom_crown',
    };
    const skin = {};
    for (const raw of decorationIds || []) {
        const id = Number(typeof raw === 'object' ? raw?.id || raw : raw);
        const item = findDecorationById(id);
        if (!item) continue;
        const typeId = Number(item.typeId || 0);
        const key = SKIN_KEYS[typeId];
        if (!key || !item.resourceId) continue;
        if (typeId === 6) {
            skin[key] = String(item.resourceId);
        } else {
            const parts = String(item.resourceId).split('.');
            skin[key] = parts.length > 1 ? parts[parts.length - 1] : String(item.resourceId);
        }
    }
    return normalizeGameSkinPayload(skin);
}

module.exports = {
    TYPE_TO_FILE,
    CATEGORY_TO_TYPES,
    DECORATIONS_DIR,
    FALLBACK_ICON_URL,
    resolveUserSex,
    resolveProfileSex,
    decorationMatchesSex,
    getDecorationTypeById,
    readDecorationType,
    readDecorationCategory,
    findDecorationById,
    normalizeDecorationItem,
    isOwnedDefault,
    filterDecorationIdsBySex,
    applyDefaultDressingForNewUser,
    sanitizeUserDressing,
    buildCatalogIndex,
    buildGameSkin,
    normalizeGameSkinPayload,
};
