function buildGameDto(entry = {}) {
  return {
    gameId: entry.gameId || entry.id || "",
    gameName: entry.gameName || entry.name || "",
    gameCoverPic: entry.gameCoverPic || entry.iconUrl || entry.picUrl || "",
    ...entry
  };
}

module.exports = { buildGameDto };
