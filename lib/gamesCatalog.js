const fs = require('fs');
const path = require('path');
const { buildGameDto } = require('./gameDto');

const catalogPath = path.join(__dirname, '../data/games-catalog.json');
const disabledGames = new Set(
  String(process.env.DISABLED_GAMES || 'g1020,g1041,g1047')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
);

const FALLBACK_GAMES = [
  {
    gameId: 'g1008',
    gameTitle: 'Bed Wars',
    gameName: 'Bed Wars',
    gameCoverPic: 'http://77.90.25.133:9090/game-icons/g1008.png',
    gameTypes: ['PVP'],
    praiseNumber: 0,
    onlineNumber: 0,
    visitorEnter: 0,
    isShopOnline: 1,
    isRankOnline: 1,
    isOpenParty: 1,
  },
];

function loadCatalogRaw() {
  try {
    const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    return Array.isArray(parsed) ? parsed : FALLBACK_GAMES;
  } catch (_) {
    return FALLBACK_GAMES;
  }
}

function normalizeGame(entry) {
  return buildGameDto(entry || {});
}

function listGames() {
  return loadCatalogRaw()
    .filter((g) => g && g.gameId && !disabledGames.has(String(g.gameId)))
    .map(normalizeGame);
}

function getGameDisplayName(gameId) {
  const id = String(gameId || '').trim();
  if (!id) return '';
  const fromCatalog = loadCatalogRaw().find((g) => String(g.gameId) === id);
  if (fromCatalog) {
    return String(fromCatalog.gameTitle || fromCatalog.gameName || id);
  }
  const fromList = listGames().find((g) => String(g.gameId) === id);
  return String(fromList?.gameTitle || fromList?.gameName || id);
}

function pagedResponse(games, pageNo, pageSize) {
  const list = Array.isArray(games) ? games : [];
  const start = Math.max(0, pageNo) * pageSize;
  const slice = list.slice(start, start + pageSize);
  return {
    code: 1,
    message: 'SUCCESS',
    data: {
      pageNo,
      pageSize,
      totalPage: pageSize > 0 ? Math.ceil(list.length / pageSize) : 0,
      totalSize: list.length,
      data: slice,
      other: null,
    },
  };
}

function sampleGames(count) {
  return listGames().slice(0, Math.max(0, Number(count) || 0));
}

module.exports = {
  listGames,
  normalizeGame,
  getGameDisplayName,
  pagedResponse,
  sampleGames,
};
