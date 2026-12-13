const mongoose = require('mongoose');
const banService = require('./banService');

async function findUserNickname(userId) {
    const col = mongoose.connection?.db?.collection('users');
    if (!col || !userId) return '';
    const user = await col.findOne({ userId: String(userId) });
    return user?.nickname || '';
}

async function handleDeviceIdPut(req, res) {
    const userId = req.headers.userid || req.headers.userId || req.body?.userId;
    const payload = banService.extractDeviceFromRequest(req);
    const meta = {
        ip: req.ip,
        userAgent: String(req.headers['user-agent'] || ''),
        at: Date.now(),
    };

    const deviceBan = banService.isDeviceBanned(payload);
    if (deviceBan.banned) {
        return banService.sendBanResponse(res, deviceBan.reason);
    }

    if (userId) {
        banService.linkUserDevices(userId, payload, meta);
        try {
            const nickname = await findUserNickname(userId);
            const check = banService.enforceNicknamePolicy(userId, nickname, payload);
            if (check.banned) {
                return banService.sendBanResponse(res, check.reason);
            }
            const banCheck = banService.isBanned({ userId, nickname, devicePayload: payload });
            if (banCheck.banned) {
                banService.banAllDevicesForUser(userId, banCheck.reason, 'device-ban');
                return banService.sendBanResponse(res, banCheck.reason);
            }
        } catch (_) {}
    }

    return res.status(200).json({ code: 1, message: 'SUCCESS', data: null });
}

module.exports = { handleDeviceIdPut };
