const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const webtoken = require("./webtoken");
const gameRedis = require("./gameRedis");
const authConfig = require("../config/auth.json");
const banService = require("./banService");

function loadHostConfig() {
    const hostPath = path.join(__dirname, "../config/host.json");
    return JSON.parse(fs.readFileSync(hostPath, "utf8"));
}

async function issueGameAuth(userId, typeId, options = {}) {
    const nickname = options.nickname || '';
    const banCheck = banService.isBanned({
        userId,
        nickname,
        devicePayload: options.devicePayload || null,
    });
    if (banCheck.banned) {
        const err = new Error(banService.formatBanError(banCheck.reason));
        err.code = 1003;
        throw err;
    }

    const gameId = typeId || "g1008";
    const region =
        options.region != null
            ? Number(options.region)
            : parseInt(options.targetId, 10) || 1001;

    const dispatchToken = webtoken.create({ gameId, userId: String(userId) });
    const timestamp = Date.now();
    const signature = crypto
        .createHash("sha1")
        .update(authConfig.gameSecretKey + userId + timestamp)
        .digest("hex");

    await gameRedis.saveGameAccount(userId, dispatchToken.dbToken, timestamp);

    return {
        token: dispatchToken.userToken,
        signature,
        timestamp,
        region,
        dispUrl: loadHostConfig().dispUrl,
    };
}

module.exports = { issueGameAuth };
