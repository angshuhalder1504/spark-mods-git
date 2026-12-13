const sessions = new Map();
const careers = new Map();

function buildUserGameDataResponse(userId) {
  const key = String(userId || "");
  return careers.get(key) || {
    userId: key,
    wins: 0,
    gamesPlayed: 0,
    kills: 0,
    deaths: 0
  };
}

function startGameSession(userId, typeId) {
  sessions.set(String(userId || ""), { typeId, startedAt: Date.now() });
}

function clearGameSession(userId) {
  sessions.delete(String(userId || ""));
}

function applyGameReports(reports) {
  if (!Array.isArray(reports)) return;
  for (const r of reports) {
    if (!r || !r.userId) continue;
    const key = String(r.userId);
    const current = buildUserGameDataResponse(key);
    careers.set(key, {
      ...current,
      gamesPlayed: (current.gamesPlayed || 0) + 1,
      wins: (current.wins || 0) + (r.win ? 1 : 0),
      kills: (current.kills || 0) + Number(r.kills || 0),
      deaths: (current.deaths || 0) + Number(r.deaths || 0)
    });
  }
}

module.exports = {
  buildUserGameDataResponse,
  startGameSession,
  clearGameSession,
  applyGameReports
};
