import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { sm2, sm3, sm4 } from 'sm-crypto';
import { RedisCacheService } from 'src/redis-cache/redis-cache.service';
import { GmKey, GmKeyDocument } from './dto/gm-key.schema';

/** 前端 crypto-config 响应体 */
export interface GmCryptoConfig {
    gmEnabled: boolean;
    algorithm: string;
    curve: string;
    cipherMode: string;
    encoding: string;
    keyId?: string;
    publicKey?: string;
    /** 一次性登录随机数（防重放），默认 120s 过期 */
    nonce?: string;
    nonceTtl?: number;
}

export interface HashedPassword {
    password: string;
    passwordAlgo: 'sm3';
    passwordSalt: string;
    passwordIterations: number;
}

interface ActiveKey {
    keyId: string;
    publicKey: string;
    privateKey: string;
}

const PUBLIC_KEY_RE = /^04[0-9a-fA-F]{128}$/;
const MASTER_KEY_RE = /^(?:[0-9a-fA-F]{32}|[0-9a-fA-F]{64})$/;
const NONCE_RE = /^[0-9a-fA-F]{32}$/;
const CIPHER_RE = /^[0-9a-fA-F]+$/;
const NONCE_CACHE_PREFIX = 'gm-login-nonce:';

/**
 * 国密（SM2/SM3/SM4）能力中心：
 * - SM2：登录口令传输加密（C1C3C2 / HEX，密文不含 04 前缀，与 sm-crypto 前端一致）
 * - SM3：口令存储（加盐 + 迭代）与通用摘要
 * - SM4：私钥落库加密（CBC + 随机 IV）
 */
@Injectable()
export class GmCryptoService implements OnModuleInit {
    private readonly logger = new Logger(GmCryptoService.name);
    private readonly enabled: boolean;
    private readonly allowPlaintext: boolean;
    private readonly masterKey: string;
    private readonly nonceTtl: number;
    private readonly passwordIterations: number;
    private activeKey: ActiveKey | null = null;
    private ensuringActiveKey: Promise<ActiveKey> | null = null;

    constructor(
        @InjectModel(GmKey.name) private readonly gmKeyModel: Model<GmKeyDocument>,
        private readonly redisCacheService: RedisCacheService,
        private readonly configService: ConfigService,
    ) {
        this.enabled = this.readBool('GM_ENABLED', false);
        this.allowPlaintext = this.readBool('GM_ALLOW_PLAINTEXT', false);
        this.nonceTtl = Math.max(30, this.readNumber('GM_NONCE_TTL', 120));
        this.passwordIterations = Math.max(100, this.readNumber('GM_PASSWORD_ITERATIONS', 2000));
        const masterKey = (this.configService.get<string>('GM_MASTER_KEY') || '').trim();
        if (masterKey && !MASTER_KEY_RE.test(masterKey)) {
            throw new Error('GM_MASTER_KEY 格式错误：需为 32 位或 64 位十六进制字符串');
        }
        this.masterKey = masterKey ? (masterKey.length === 64 ? sm3(masterKey).slice(0, 32) : masterKey) : '';
    }

    onModuleInit(): void {
        if (this.enabled && !this.masterKey) {
            throw new Error('GM_ENABLED=true 但未配置 GM_MASTER_KEY（32/64 位十六进制），已按 fail-closed 拒绝启动');
        }
        if (this.enabled) {
            this.logger.log('国密登录已开启（SM2 传输加密 + SM3 口令存储）');
        }
    }

    isEnabled(): boolean {
        return this.enabled;
    }

    isPlaintextAllowed(): boolean {
        return this.allowPlaintext;
    }

    /**
     * 下发国密登录配置 + 一次性 nonce。
     * 未开启国密时只返回 gmEnabled=false，前端据此走明文（兼容旧行为）。
     */
    async getCryptoConfig(): Promise<GmCryptoConfig> {
        if (!this.enabled) {
            return { gmEnabled: false, algorithm: 'SM2', curve: 'sm2p256v1', cipherMode: 'C1C3C2', encoding: 'HEX' };
        }
        const key = await this.getActiveKey();
        const nonce = randomBytes(16).toString('hex');
        await this.redisCacheService.set(this.nonceCacheKey(nonce), key.keyId, this.nonceTtl);
        return {
            gmEnabled: true,
            algorithm: 'SM2',
            curve: 'sm2p256v1',
            cipherMode: 'C1C3C2',
            encoding: 'HEX',
            keyId: key.keyId,
            publicKey: key.publicKey,
            nonce,
            nonceTtl: this.nonceTtl,
        };
    }

    /** 校验并消费一次性 nonce（防重放） */
    async consumeNonce(nonce: string, keyId: string): Promise<void> {
        const invalid = () => new Error('登录校验已失效，请刷新页面后重试');
        if (!nonce || !NONCE_RE.test(nonce) || !keyId) {
            throw invalid();
        }
        const cacheKey = this.nonceCacheKey(nonce);
        const cachedKeyId = await this.redisCacheService.getdel(cacheKey);
        if (!cachedKeyId) {
            throw invalid();
        }
        if (cachedKeyId !== keyId) {
            throw invalid();
        }
    }

    /** 用对应 keyId 的 SM2 私钥解出登录口令 */
    async decryptPassword(cipherText: string, keyId: string): Promise<string> {
        if (!cipherText || !CIPHER_RE.test(cipherText) || cipherText.length % 2 !== 0 || cipherText.length < 192) {
            throw new Error('国密登录密文格式错误');
        }
        const key = await this.gmKeyModel.findOne({ keyId });
        if (!key) {
            throw new Error('国密登录密钥不存在');
        }
        const privateKey = this.decryptPrivateKey(key.privateKeyCipher);
        const plain = sm2.doDecrypt(cipherText, privateKey, 1);
        if (!plain) {
            throw new Error('国密登录密码解密失败');
        }
        return plain;
    }

    /** SM3 加盐迭代口令 */
    hashPassword(password: string): HashedPassword {
        const passwordSalt = randomBytes(16).toString('hex');
        const passwordIterations = this.passwordIterations;
        return {
            password: this.derivePassword(password, passwordSalt, passwordIterations),
            passwordAlgo: 'sm3',
            passwordSalt,
            passwordIterations,
        };
    }

    verifyPassword(password: string, salt: string, iterations: number, expected: string): boolean {
        if (!password || !salt || !expected) {
            return false;
        }
        const actual = this.derivePassword(password, salt, Math.max(100, Number(iterations) || this.passwordIterations));
        return this.safeEqual(actual, expected);
    }

    sm3Hash(input: string): string {
        return sm3(input);
    }

    /** 供后续 SM4 业务字段加密使用 */
    sm4EncryptCbc(plainText: string, keyHex: string): string {
        const iv = randomBytes(16).toString('hex');
        const cipher = sm4.encrypt(plainText, keyHex, { mode: 'cbc', iv, output: 'string' });
        return `${iv}:${cipher}`;
    }

    /** 与 sm4EncryptCbc 配套；入参格式 iv:cipher */
    sm4DecryptCbc(cipherText: string, keyHex: string): string {
        const parts = (cipherText || '').split(':');
        if (parts.length !== 2 || !/^[0-9a-fA-F]{32}$/.test(parts[0]) || !CIPHER_RE.test(parts[1])) {
            throw new Error('SM4 密文格式错误');
        }
        return sm4.decrypt(parts[1], keyHex, { mode: 'cbc', iv: parts[0] });
    }

    private derivePassword(password: string, salt: string, iterations: number): string {
        let hash = sm3(`${salt}${password}`);
        for (let i = 1; i < iterations; i++) {
            hash = sm3(hash + salt);
        }
        return hash;
    }

    private async getActiveKey(): Promise<ActiveKey> {
        if (this.activeKey) {
            return this.activeKey;
        }
        if (!this.ensuringActiveKey) {
            this.ensuringActiveKey = this.loadOrCreateActiveKey().finally(() => {
                this.ensuringActiveKey = null;
            });
        }
        return this.ensuringActiveKey;
    }

    private async loadOrCreateActiveKey(): Promise<ActiveKey> {
        let doc: any = await this.gmKeyModel.findOne({ status: 'active' });
        if (!doc) {
            const keyPair = sm2.generateKeyPairHex();
            if (!PUBLIC_KEY_RE.test(keyPair.publicKey)) {
                throw new Error('SM2 密钥对生成异常');
            }
            doc = await this.createActiveKey(keyPair);
        }
        const privateKey = this.decryptPrivateKey(doc.privateKeyCipher);
        this.activeKey = { keyId: doc.keyId, publicKey: doc.publicKey, privateKey };
        return this.activeKey;
    }

    private async createActiveKey(keyPair: { publicKey: string; privateKey: string }): Promise<GmKeyDocument> {
        const candidate = {
            keyId: `login-sm2-${Date.now()}-${randomBytes(4).toString('hex')}`,
            publicKey: keyPair.publicKey,
            privateKeyCipher: this.encryptPrivateKey(keyPair.privateKey),
            status: 'active',
            algorithm: 'SM2',
            curve: 'sm2p256v1',
            cipherMode: 'C1C3C2',
        };
        try {
            return (await new this.gmKeyModel(candidate).save()) as unknown as GmKeyDocument;
        } catch (error) {
            // 多实例并发初始化：唯一索引冲突后复用已生成的 active 密钥
            if (error && error.code === 11000) {
                const existing = await this.gmKeyModel.findOne({ status: 'active' });
                if (existing) {
                    return existing;
                }
            }
            throw error;
        }
    }

    private encryptPrivateKey(privateKey: string): string {
        if (!this.masterKey) {
            throw new Error('GM_MASTER_KEY 未配置，无法加密国密私钥');
        }
        const iv = randomBytes(16).toString('hex');
        const cipher = sm4.encrypt(privateKey, this.masterKey, { mode: 'cbc', iv, output: 'string' });
        return `v1:${iv}:${cipher}`;
    }

    private decryptPrivateKey(stored: string): string {
        const parts = (stored || '').split(':');
        if (parts.length !== 3 || parts[0] !== 'v1' || !/^[0-9a-fA-F]{32}$/.test(parts[1]) || !CIPHER_RE.test(parts[2])) {
            throw new Error('国密私钥密文格式错误');
        }
        if (!this.masterKey) {
            throw new Error('GM_MASTER_KEY 未配置，无法解密国密私钥');
        }
        return sm4.decrypt(parts[2], this.masterKey, { mode: 'cbc', iv: parts[1] });
    }

    private nonceCacheKey(nonce: string): string {
        return `${NONCE_CACHE_PREFIX}${nonce}`;
    }

    private readBool(key: string, defaultValue: boolean): boolean {
        const value = this.configService.get<string>(key);
        if (value === undefined || value === null || value === '') {
            return defaultValue;
        }
        return String(value).toLowerCase() === 'true';
    }

    private readNumber(key: string, defaultValue: number): number {
        const value = Number(this.configService.get<string>(key));
        return Number.isFinite(value) && value > 0 ? value : defaultValue;
    }

    private safeEqual(a: string, b: string): boolean {
        if (a.length !== b.length) {
            return false;
        }
        let diff = 0;
        for (let i = 0; i < a.length; i++) {
            diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
        }
        return diff === 0;
    }
}
