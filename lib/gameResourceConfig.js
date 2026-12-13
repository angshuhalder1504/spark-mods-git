function pickEngineEntry(gameId, engineVersion) {
  return {
    gameId: gameId || "",
    engineVersion: engineVersion || "",
    url: "",
    md5: ""
  };
}

module.exports = { pickEngineEntry };
