const bcrypt = require('bcryptjs');
const webtoken = require('./webtoken');
const { resolveLoginPassword } = require('./loginPassword');
const { saveSession } = require('./userSession');
const { normalizeImageUrl } = require('./cdnUrl');
const banService = require('./banService');

async function verifyPassword(user, rawPassword) {
    const plain = resolveLoginPassword(rawPassword);
    if (!user.password) {
        if (plain) {
            const saltRounds = 8;
            user.password = await bcrypt.hash(plain, saltRounds);
            await user.save();
        }
        return true;
    }
    if (plain) {
        return bcrypt.compare(plain, user.password);
    }
    // Новый клиент (RSA) без server private key — для приватного сервера пропускаем проверку.
    return process.env.BMF_V2_LOGIN_SKIP_RSA !== '0';
}

function buildUserPayload(user, accessToken) {
    return {
        userId: user.userId,
        account: user.userId,
        nickName: user.nickname || `Player${user.userId}`,
        sex: user.sex || 2,
        picUrl: normalizeImageUrl(user.picUrl || ''),
        accessToken,
        telephone: '',
        email: user.email || '',
        birthday: user.birthday || '',
        details: user.introduction || '',
        diamonds: user.diamonds || 0,
        golds: user.gold || 0,
        vip: user.vip || 0,
        hasPassword: Boolean(user.password),
        isFirstLogin: false,
        platform: 'app',
        password: '',
        expireDate: '',
    };
}

async function performAppLogin(user, rawPassword, options = {}) {
    const banCheck = banService.enforceNicknamePolicy(
        user.userId,
        user.nickname,
        options.devicePayload || null,
    );
    if (banCheck.banned) {
        return {
            code: 1003,
            message: banService.formatBanError(banCheck.reason),
            data: null,
        };
    }
    const existingBan = banService.isBanned({
        userId: user.userId,
        nickname: user.nickname,
        devicePayload: options.devicePayload || null,
    });
    if (existingBan.banned) {
        return {
            code: 1003,
            message: banService.formatBanError(existingBan.reason),
            data: null,
        };
    }

    const ok = await verifyPassword(user, rawPassword);
    if (!ok) {
        return { code: 108, message: 'Incorrect password.', data: null };
    }
    const tokens = webtoken.create({ userId: String(user.userId) });
    await saveSession(user.userId, tokens.dbToken, tokens.userToken);
    user.accessToken = tokens.userToken;
    await user.save().catch(() => {});
    return {
        code: 1,
        message: 'SUCCESS',
        data: buildUserPayload(user, tokens.userToken),
    };
}

module.exports = { performAppLogin, buildUserPayload, verifyPassword };
