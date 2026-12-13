const wallets = new Map();
const manors = new Map();
const messages = new Map();
const furnitures = new Map();
const houses = new Map();
const ploughs = new Map();
const backpacks = new Map();
const blocks = new Map();

const YARD_LEVEL_CONFIG = [];

function getWallet(userId) {
  const key = String(userId || "");
  if (!wallets.has(key)) wallets.set(key, { userId: key, charm: 0, potential: 0, coins: 0 });
  return wallets.get(key);
}

function addWallet(userId, amount = 0) {
  const w = getWallet(userId);
  w.coins += Number(amount || 0);
  return w.coins;
}

function getManorForUser(userId) {
  const key = String(userId || "");
  if (!manors.has(key)) {
    manors.set(key, { manorId: `manor_${key}`, userId: key, name: "", level: 1, builtHouseId: null });
  }
  return manors.get(key);
}

function receiveManor(userId, name) {
  const m = getManorForUser(userId);
  if (name) m.name = name;
  return m;
}

function releaseManor(userId) {
  const key = String(userId || "");
  manors.delete(key);
  return { released: true };
}

function findPayload(userId) {
  const manor = getManorForUser(userId);
  return {
    manor,
    wallet: getWallet(userId),
    backpacks: getBackpackByManorId(manor.manorId),
    furnitures: getFurnituresByManorId(manor.manorId),
    houses: getHousesByManorId(manor.manorId),
    ploughs: getPloughsByManorId(manor.manorId),
    blocks: getBlocksByManorId(manor.manorId)
  };
}

function getMessages(userId) {
  return messages.get(String(userId || "")) || [];
}

function removeMessageById(id) {
  for (const [k, list] of messages.entries()) {
    messages.set(k, list.filter((m) => String(m.id) !== String(id)));
  }
}

function getPersonalRanking(userId) {
  return { userId: String(userId || ""), rank: 0, score: 0 };
}

function getRankContent(_type) {
  return [];
}

function upgradeManor(userId) {
  const m = getManorForUser(userId);
  m.level = (m.level || 1) + 1;
  return m;
}

function praiseManor(_userId, targetUserId, _nickName) {
  return { targetUserId: String(targetUserId || ""), praised: true };
}

function visitManor(_userId, targetUserId, _nickName) {
  return { targetUserId: String(targetUserId || ""), visited: true };
}

function upsertFurniture(manorId, item) {
  const list = furnitures.get(String(manorId)) || [];
  list.push(item);
  furnitures.set(String(manorId), list);
  return item;
}

function getFurnituresByManorId(manorId) {
  return furnitures.get(String(manorId)) || [];
}

function upsertHouse(manorId, house) {
  const list = houses.get(String(manorId)) || [];
  list.push(house);
  houses.set(String(manorId), list);
  return house;
}

function setBuiltHouse(manorId, tempId) {
  for (const m of manors.values()) {
    if (m.manorId === String(manorId)) m.builtHouseId = tempId;
  }
}

function getHousesByManorId(manorId) {
  return houses.get(String(manorId)) || [];
}

function upsertPlough(manorId, plough) {
  const list = ploughs.get(String(manorId)) || [];
  list.push(plough);
  ploughs.set(String(manorId), list);
  return plough;
}

function pluckPlough(manorId, row, col) {
  const list = ploughs.get(String(manorId)) || [];
  ploughs.set(String(manorId), list.filter((p) => !(p.ploughRow === row && p.ploughColumn === col)));
}

function getPloughsByManorId(manorId) {
  return ploughs.get(String(manorId)) || [];
}

function getBackpackByManorId(manorId) {
  return backpacks.get(String(manorId)) || [];
}

function saveBackpack(manorId, items) {
  backpacks.set(String(manorId), Array.isArray(items) ? items : []);
}

function getBlocksByManorId(manorId) {
  return blocks.get(String(manorId)) || [];
}

function saveBlocks(manorId, nextBlocks) {
  blocks.set(String(manorId), Array.isArray(nextBlocks) ? nextBlocks : []);
}

module.exports = {
  YARD_LEVEL_CONFIG,
  getWallet,
  addWallet,
  getManorForUser,
  receiveManor,
  releaseManor,
  findPayload,
  getMessages,
  removeMessageById,
  getPersonalRanking,
  getRankContent,
  upgradeManor,
  praiseManor,
  visitManor,
  upsertFurniture,
  getFurnituresByManorId,
  upsertHouse,
  setBuiltHouse,
  getHousesByManorId,
  upsertPlough,
  pluckPlough,
  getPloughsByManorId,
  getBackpackByManorId,
  saveBackpack,
  getBlocksByManorId,
  saveBlocks
};
