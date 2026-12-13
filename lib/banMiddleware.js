const banService = require('./banService');

function banMiddleware(req, res, next) {
    const clientIp = banService.extractClientIp(req);
    const ipBan = banService.isIpBanned(clientIp);
    if (ipBan.banned) {
        return banService.sendBanResponse(res, ipBan.reason);
    }

    const deviceBan = banService.isDeviceBanned(banService.extractDeviceFromRequest(req));
    if (deviceBan.banned) {
        return banService.sendBanResponse(res, deviceBan.reason);
    }

    return next();
}

module.exports = { banMiddleware };
