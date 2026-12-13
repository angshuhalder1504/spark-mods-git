const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const banService = require('./banService');
const { client, connectRedis } = require('../redis');

const PROFILE_DIR = '/data/data/com.termux/files/home/spark_api/BlockManGo/data/user-profiles';

async function deleteAccounts(userIds) {
    const ids = Array.from(new Set((userIds || []).map((id) => String(id || '').trim()).filter(Boolean)));
    if (ids.length === 0) return { deleted: [] };

    const col = mongoose.connection?.db?.collection('users');
    if (col) {
        await col.deleteMany({ userId: { $in: ids } });
    }

    for (const userId of ids) {
        const profilePath = path.join(PROFILE_DIR, `${userId}.json`);
        if (fs.existsSync(profilePath)) {
            fs.unlinkSync(profilePath);
        }
        banService.purgeDeviceRegistryUser(userId);
        try {
            await connectRedis();
            await client.del(`cache.game.token.${userId}`);
            await client.del(`cache.user.session.${userId}`);
        } catch (_) {}
    }

    return { deleted: ids };
}

async function guardAccountCreation(req, userId) {
    const clientIp = banService.extractClientIp(req);
    const ipBan = banService.isIpBanned(clientIp);
    if (ipBan.banned) {
        return {
            allowed: false,
            code: 1003,
            message: banService.formatBanError(ipBan.reason),
        };
    }

    const devicePayload = banService.extractDeviceFromRequest(req);
    const deviceBan = banService.isDeviceBanned(devicePayload);
    if (deviceBan.banned) {
        return {
            allowed: false,
            code: 1003,
            message: banService.formatBanError(deviceBan.reason),
        };
    }

    banService.recordAccountCreation(userId, devicePayload);
    const mass = banService.enforceMassRegistration(devicePayload);
    if (mass) {
        await deleteAccounts(mass.userIds);
        return {
            allowed: false,
            code: 1003,
            message: banService.formatBanError(mass.reason),
            mass,
        };
    }

    return { allowed: true, devicePayload };
}

async function guardExistingUser(req, userId, nickname) {
    const clientIp = banService.extractClientIp(req);
    const ipBan = banService.isIpBanned(clientIp);
    if (ipBan.banned) {
        return {
            allowed: false,
            code: 1003,
            message: banService.formatBanError(ipBan.reason),
        };
    }

    const devicePayload = banService.extractDeviceFromRequest(req);
    if (Object.keys(banService.collectDevicePayload(devicePayload)).length > 0) {
        banService.linkUserDevices(userId, devicePayload);
    }

    const deviceBan = banService.isDeviceBanned(devicePayload);
    if (deviceBan.banned) {
        return {
            allowed: false,
            code: 1003,
            message: banService.formatBanError(deviceBan.reason),
        };
    }

    const check = banService.isBanned({ userId, nickname, devicePayload, clientIp });
    if (check.banned) {
        return {
            allowed: false,
            code: 1003,
            message: banService.formatBanError(check.reason),
        };
    }

    return { allowed: true, devicePayload };
}

module.exports = {
    deleteAccounts,
    guardAccountCreation,
    guardExistingUser,
};
