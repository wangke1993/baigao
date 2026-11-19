import axios from 'axios';

/** 后端 /auth/crypto-config 响应体 */
export interface GmCryptoConfig {
    gmEnabled: boolean | string;
    algorithm: string;
    curve: string;
    cipherMode: string;
    encoding: string;
    keyId?: string;
    publicKey?: string;
    nonce?: string;
    nonceTtl?: number;
}

/** 后台登录请求体（明文或国密密文两种形态） */
export interface LoginPayload {
    userName: string;
    password: string;
    encrypted?: boolean;
    keyId?: string;
    nonce?: string;
}

const CRYPTO_CONFIG_URL = '/api/auth/crypto-config';
const PUBLIC_KEY_RE = /^04[0-9a-fA-F]{128}$/;

function isGmEnabled(config: GmCryptoConfig): boolean {
    return config.gmEnabled === true || String(config.gmEnabled).toLowerCase() === 'true';
}

/** 拉取国密配置；后端失败时抛错，登录流程按 fail-closed 中止 */
export async function fetchGmCryptoConfig(): Promise<GmCryptoConfig> {
    let response: any;
    try {
        response = await axios.get(CRYPTO_CONFIG_URL, { timeout: 10000 });
    } catch (error) {
        throw new Error('安全组件加载失败，请检查网络后重试');
    }
    const body = response?.data;
    if (!body || body.status !== 1 || !body.data) {
        const reason = typeof body?.data === 'string' ? body.data : body?.message;
        throw new Error(reason || '获取国密登录配置失败');
    }
    return body.data as GmCryptoConfig;
}

/**
 * 构造登录请求：
 * - 国密未开启：原样返回明文（兼容旧行为）
 * - 国密开启：动态加载 sm-crypto，用 SM2 公钥加密口令（C1C3C2 / HEX），并带上 keyId + 一次性 nonce
 */
export async function buildLoginPayload(userName: string, password: string): Promise<LoginPayload> {
    const config = await fetchGmCryptoConfig();
    if (!isGmEnabled(config)) {
        return { userName, password };
    }
    if (!config.publicKey || !PUBLIC_KEY_RE.test(config.publicKey)) {
        throw new Error('国密登录公钥格式错误，请联系管理员');
    }
    if (!config.keyId || !config.nonce) {
        throw new Error('国密登录配置不完整，请刷新页面后重试');
    }
    // 动态引入：sm-crypto 只进登录页的异步 chunk，不增大首屏体积
    const smCrypto: any = await import('sm-crypto');
    const sm2 = smCrypto.sm2 || smCrypto.default?.sm2;
    if (!sm2) {
        throw new Error('安全组件加载失败，请刷新页面后重试');
    }
    const cipher = sm2.doEncrypt(password, config.publicKey, 1);
    if (!cipher || typeof cipher !== 'string') {
        throw new Error('登录口令加密失败，请刷新页面后重试');
    }
    return { userName, password: cipher, encrypted: true, keyId: config.keyId, nonce: config.nonce };
}
