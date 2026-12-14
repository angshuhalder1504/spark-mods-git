async function loadGameData(pool, userId, subKey) {
  const [rows] = await pool.query(
    'SELECT data FROM game_data WHERE userId = ? AND subKey = ? LIMIT 1',
    [userId, subKey]
  );
  if (rows.length === 0 || rows[0].data === null || rows[0].data === undefined) {
    return null;
  }
  const raw = rows[0].data;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch (_) {
      return raw;
    }
  }
  return raw;
}

function normalizeSaveRow(row) {
  if (!row || typeof row !== 'object') {
    throw new Error('PARAM ERROR');
  }
  const userId = row.userId ?? row.user_id;
  const subKey = row.subKey ?? row.sub_key ?? row.key;
  const patch = row.data ?? row.patch ?? row.value;

  if (userId === undefined || userId === null || subKey === undefined || subKey === null || patch === undefined) {
    throw new Error('PARAM ERROR');
  }

  let parsedPatch = patch;
  if (typeof patch === 'string') {
    try {
      parsedPatch = JSON.parse(patch);
    } catch (_) {
      parsedPatch = patch;
    }
  }

  return {
    userId: String(userId),
    subKey: String(subKey),
    patch: parsedPatch,
  };
}

async function saveGameData(pool, userId, subKey, patch) {
  const existing = await loadGameData(pool, userId, subKey);
  let merged;

  if (
    existing &&
    typeof existing === 'object' &&
    !Array.isArray(existing) &&
    patch &&
    typeof patch === 'object' &&
    !Array.isArray(patch)
  ) {
    merged = { ...existing, ...patch };
  } else {
    merged = patch;
  }

  const serialized = typeof merged === 'string' ? merged : JSON.stringify(merged);

  await pool.query(
    'INSERT INTO game_data (userId, subKey, data) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)',
    [userId, subKey, serialized]
  );

  return merged;
}

module.exports = {
  loadGameData,
  saveGameData,
  normalizeSaveRow,
};
