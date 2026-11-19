import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('axios', () => ({
    default: { get: vi.fn() },
}));

import axios from 'axios';
import { buildLoginPayload, fetchGmCryptoConfig } from '../gmCrypto';

const mockedGet = (axios as any).get as ReturnType<typeof vi.fn>;

async function getSm2() {
    const smCrypto: any = await import('sm-crypto');
    return smCrypto.sm2 || smCrypto.default?.sm2;
}

describe('gmCrypto.buildLoginPayload', () => {
    beforeEach(() => {
        mockedGet.mockReset();
    });

    it('国密未开启：原样返回明文', async () => {
        mockedGet.mockResolvedValue({ data: { status: 1, data: { gmEnabled: false } } });
        const payload = await buildLoginPayload('admin', '123456');
        expect(payload).toEqual({ userName: 'admin', password: '123456' });
    });

    it('国密开启：SM2 加密口令并带 keyId/nonce，且可被对应私钥解回', async () => {
        const sm2 = await getSm2();
        const keyPair = sm2.generateKeyPairHex();
        mockedGet.mockResolvedValue({
            data: {
                status: 1,
                data: {
                    gmEnabled: true,
                    algorithm: 'SM2',
                    curve: 'sm2p256v1',
                    cipherMode: 'C1C3C2',
                    encoding: 'HEX',
                    keyId: 'login-sm2-test',
                    publicKey: keyPair.publicKey,
                    nonce: 'a'.repeat(32),
                    nonceTtl: 120,
                },
            },
        });
        const payload = await buildLoginPayload('admin', 'P@ssw0rd-测试');
        expect(payload.encrypted).toBe(true);
        expect(payload.keyId).toBe('login-sm2-test');
        expect(payload.nonce).toBe('a'.repeat(32));
        expect(payload.password).toMatch(/^[0-9a-f]+$/);
        expect(payload.password).not.toBe('P@ssw0rd-测试');
        expect(sm2.doDecrypt(payload.password, keyPair.privateKey, 1)).toBe('P@ssw0rd-测试');
    });

    it('公钥格式非法：拒绝登录', async () => {
        mockedGet.mockResolvedValue({
            data: { status: 1, data: { gmEnabled: true, keyId: 'k', publicKey: '04bad', nonce: 'b'.repeat(32) } },
        });
        await expect(buildLoginPayload('admin', '123456')).rejects.toThrow('公钥格式错误');
    });

    it('配置不完整（缺 nonce）：拒绝登录', async () => {
        mockedGet.mockResolvedValue({
            data: {
                status: 1,
                data: { gmEnabled: true, keyId: 'k', publicKey: '04' + 'a'.repeat(128) },
            },
        });
        await expect(buildLoginPayload('admin', '123456')).rejects.toThrow('配置不完整');
    });

    it('后端返回错误：按 fail-closed 抛出可读错误', async () => {
        mockedGet.mockResolvedValue({ data: { status: -1, data: '服务异常' } });
        await expect(fetchGmCryptoConfig()).rejects.toThrow('服务异常');
    });

    it('网络异常：给出安全组件加载失败提示', async () => {
        mockedGet.mockRejectedValue(new Error('Network Error'));
        await expect(fetchGmCryptoConfig()).rejects.toThrow('安全组件加载失败');
    });
});
