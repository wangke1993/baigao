import { sm2 } from 'sm-crypto';
import { GmCryptoService } from './gm-crypto.service';

const SM3_ABC = '66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0';
const MASTER_KEY_32 = '0123456789abcdeffedcba9876543210';

function createConfig(values: Record<string, string>) {
    return { get: (key: string) => values[key] } as any;
}

function createRedis() {
    return {
        get: jest.fn().mockResolvedValue(null),
        getdel: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(undefined),
        del: jest.fn().mockResolvedValue(undefined),
    } as any;
}

function createModel() {
    let saved: any = null;
    const model: any = jest.fn((doc: any) => ({
        save: jest.fn(async () => {
            saved = { ...doc, _id: 'key-1' };
            return saved;
        }),
    }));
    model.findOne = jest.fn(async (query: any) => {
        if (!saved) {
            return null;
        }
        if (query && query.keyId) {
            return query.keyId === saved.keyId ? saved : null;
        }
        return null;
    });
    model.savedDoc = () => saved;
    return model;
}

function createEnabledService(extra: Record<string, string> = {}) {
    const model = createModel();
    const redis = createRedis();
    const service = new GmCryptoService(
        model,
        redis,
        createConfig({ GM_ENABLED: 'true', GM_MASTER_KEY: MASTER_KEY_32, ...extra }),
    );
    return { service, model, redis };
}

describe('GmCryptoService', () => {
    it('SM3 摘要符合标准向量', () => {
        const { service } = createEnabledService();
        expect(service.sm3Hash('abc')).toBe(SM3_ABC);
    });

    it('口令 SM3 加盐迭代校验：正确通过、错误拒绝', () => {
        const { service } = createEnabledService();
        const hashed = service.hashPassword('P@ssw0rd-测试');
        expect(hashed.passwordAlgo).toBe('sm3');
        expect(hashed.passwordSalt).toHaveLength(32);
        expect(hashed.password).toHaveLength(64);
        expect(service.verifyPassword('P@ssw0rd-测试', hashed.passwordSalt, hashed.passwordIterations, hashed.password)).toBe(true);
        expect(service.verifyPassword('wrong', hashed.passwordSalt, hashed.passwordIterations, hashed.password)).toBe(false);
        expect(service.verifyPassword('P@ssw0rd-测试', '', hashed.passwordIterations, hashed.password)).toBe(false);
    });

    it('未开启国密时 crypto-config 只返回 gmEnabled=false', async () => {
        const model = createModel();
        const service = new GmCryptoService(model, createRedis(), createConfig({}));
        const config = await service.getCryptoConfig();
        expect(config.gmEnabled).toBe(false);
        expect(config.publicKey).toBeUndefined();
        expect(model.findOne).not.toHaveBeenCalled();
    });

    it('开启国密：自动生成并用 SM4 加密落库私钥，下发公钥与一次性 nonce', async () => {
        const { service, model, redis } = createEnabledService();
        const config = await service.getCryptoConfig();
        expect(config.gmEnabled).toBe(true);
        expect(config.algorithm).toBe('SM2');
        expect(config.cipherMode).toBe('C1C3C2');
        expect(config.publicKey).toMatch(/^04[0-9a-f]{128}$/);
        expect(config.keyId).toMatch(/^login-sm2-/);
        expect(config.nonce).toMatch(/^[0-9a-f]{32}$/);
        expect(redis.set).toHaveBeenCalledWith(expect.stringContaining(config.nonce), config.keyId, 120);

        const saved = model.savedDoc();
        expect(saved.privateKeyCipher).toMatch(/^v1:[0-9a-f]{32}:[0-9a-f]+$/);
    });

    it('SM2 解密闭环：前端 sm-crypto 加密 → 后端按 keyId 解密', async () => {
        const { service } = createEnabledService();
        const config = await service.getCryptoConfig();
        const cipher = sm2.doEncrypt('P@ssw0rd-测试', config.publicKey, 1);
        await expect(service.decryptPassword(cipher, config.keyId)).resolves.toBe('P@ssw0rd-测试');
        await expect(service.decryptPassword(cipher, 'login-sm2-unknown')).rejects.toThrow('密钥不存在');
        await expect(service.decryptPassword('zzzz', config.keyId)).rejects.toThrow('密文格式错误');
        await expect(service.decryptPassword(cipher.slice(0, -2) + '00', config.keyId)).rejects.toThrow('解密失败');
    });

    it('nonce 一次性消费：可用一次，重放被拒绝', async () => {
        const { service, redis } = createEnabledService();
        const nonce = 'a'.repeat(32);
        redis.getdel.mockResolvedValueOnce('login-sm2-key');
        await expect(service.consumeNonce(nonce, 'login-sm2-key')).resolves.toBeUndefined();
        expect(redis.getdel).toHaveBeenCalledWith(expect.stringContaining(nonce));

        redis.getdel.mockResolvedValueOnce(null);
        await expect(service.consumeNonce(nonce, 'login-sm2-key')).rejects.toThrow('登录校验已失效');
    });

    it('nonce 与 keyId 不匹配时拒绝', async () => {
        const { service, redis } = createEnabledService();
        redis.getdel.mockResolvedValueOnce('login-sm2-other');
        await expect(service.consumeNonce('b'.repeat(32), 'login-sm2-key')).rejects.toThrow('登录校验已失效');
    });

    it('GM_ENABLED=true 但缺少 GM_MASTER_KEY 时 fail-closed 拒绝启动', () => {
        const service = new GmCryptoService(createModel(), createRedis(), createConfig({ GM_ENABLED: 'true' }));
        expect(() => service.onModuleInit()).toThrow(/GM_MASTER_KEY/);
    });

    it('GM_MASTER_KEY 支持 64 位 hex（经 SM3 派生 SM4 密钥）', async () => {
        const { service } = createEnabledService({ GM_MASTER_KEY: 'ab'.repeat(32) });
        expect(() => service.onModuleInit()).not.toThrow();
        const config = await service.getCryptoConfig();
        expect(config.publicKey).toMatch(/^04[0-9a-f]{128}$/);
    });

    it('GM_MASTER_KEY 格式非法时启动即报错', () => {
        expect(() => createEnabledService({ GM_MASTER_KEY: 'not-a-hex-key' })).toThrow(/GM_MASTER_KEY/);
    });
});
