const { client, connectRedis } = require("../redis");

const memoryStore = new Map();

async function saveGameAccount(userId, token, timestamp) {
  const key = `game:auth:${userId}`;
  const value = JSON.stringify({ userId: String(userId), token, timestamp });
  memoryStore.set(key, value);
  try {
    await connectRedis();
    await client.set(key, value, { EX: 86400 });
  } catch (_) {}
}

async function getGameAccount(userId) {
  const key = `game:auth:${userId}`;
  try {
    await connectRedis();
    const raw = await client.get(key);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  const fallback = memoryStore.get(key);
  return fallback ? JSON.parse(fallback) : null;
}

module.exports = { saveGameAccount, getGameAccount };
