import * as crypto from 'node:crypto';
import { AdminUserService } from './admin-user.service';
import { GmCryptoService } from 'src/gm-crypto/gm-crypto.service';

const SALT_CODE = 'test-salt-code';

function md5(password: string): string {
    return crypto.createHash('md5').update(password + SALT_CODE).digest('hex');
}

function createGm(): GmCryptoService {
    const config = { get: (key: string) => (key === 'GM_MASTER_KEY' ? '0123456789abcdeffedcba9876543210' : undefined) } as any;
    const redis = { get: jest.fn(), set: jest.fn(), del: jest.fn() } as any;
    const model = jest.fn() as any;
    return new GmCryptoService(model, redis, config);
}

function createModel(options: { user?: any; saved?: any[] } = {}): any {
    const model: any = jest.fn((doc: any) => ({
        save: jest.fn(async () => {
            const saved = { ...doc, _id: 'new-id' };
            options.saved?.push(saved);
            return saved;
        }),
    }));
    model.findOne = jest.fn(async (query: any) => {
        if (!options.user) {
            return null;
        }
        if (query.userName && query.userName !== options.user.userName) {
            return null;
        }
        if (query._id && String(query._id) !== String(options.user._id)) {
            return null;
        }
        return options.user;
    });
    model.updateOne = jest.fn().mockResolvedValue({ acknowledged: true });
    return model;
}

describe('AdminUserService 口令国密化', () => {
    let gm: GmCryptoService;

    beforeAll(() => {
        process.env.SALT_CODE = SALT_CODE;
        gm = createGm();
    });

    it('新建账号只写 SM3（不落明文/MD5）', async () => {
        const saved: any[] = [];
        const model = createModel({ saved });
        const service = new AdminUserService(model, gm);
        const form: any = { userName: 'newbie', password: 'Passw0rd!' };
        await service.create(form);

        expect(saved).toHaveLength(1);
        expect(saved[0].passwordAlgo).toBe('sm3');
        expect(saved[0].password).not.toBe('Passw0rd!');
        expect(saved[0].password).not.toBe(md5('Passw0rd!'));
        expect(gm.verifyPassword('Passw0rd!', saved[0].passwordSalt, saved[0].passwordIterations, saved[0].password)).toBe(true);
    });

    it('存量 MD5 账号登录成功 → 透明升级为 SM3', async () => {
        const user: any = { _id: '64b000000000000000000001', userName: 'legacy', password: md5('OldPass!') };
        const model = createModel({ user });
        const service = new AdminUserService(model, gm);

        const result = await service.verifyLogin('legacy', 'OldPass!');
        expect(result).toBe(user);
        expect(model.updateOne).toHaveBeenCalledTimes(1);
        const update = model.updateOne.mock.calls[0][1].$set;
        expect(update.passwordAlgo).toBe('sm3');
        expect(update.passwordSalt).toHaveLength(32);
        expect(gm.verifyPassword('OldPass!', update.passwordSalt, update.passwordIterations, update.password)).toBe(true);
        expect(user.passwordAlgo).toBe('sm3');
    });

    it('SM3 账号登录：正确通过、错误拒绝且不触发升级', async () => {
        const hashed = gm.hashPassword('NewPass!');
        const user: any = { _id: '64b000000000000000000002', userName: 'sm3user', ...hashed };
        const model = createModel({ user });
        const service = new AdminUserService(model, gm);

        expect(await service.verifyLogin('sm3user', 'WrongPass!')).toBeNull();
        expect(model.updateOne).not.toHaveBeenCalled();
        expect(await service.verifyLogin('sm3user', 'NewPass!')).toBe(user);
        expect(model.updateOne).not.toHaveBeenCalled();
    });

    it('修改密码：校验旧口令后写入 SM3 新口令', async () => {
        const user: any = { _id: '64b000000000000000000003', userName: 'changer', password: md5('OldPass!') };
        const model = createModel({ user });
        const service = new AdminUserService(model, gm);

        expect(await service.changePassword('64b000000000000000000003', 'WrongOld!', 'NewPass!')).toBe(false);
        expect(model.updateOne).not.toHaveBeenCalled();

        expect(await service.changePassword('64b000000000000000000003', 'OldPass!', 'NewPass!')).toBe(true);
        const update = model.updateOne.mock.calls[0][1].$set;
        expect(update.passwordAlgo).toBe('sm3');
        expect(gm.verifyPassword('NewPass!', update.passwordSalt, update.passwordIterations, update.password)).toBe(true);
    });

    it('重置密码：返回明文临时口令，库里存 SM3', async () => {
        const user: any = { _id: '64b000000000000000000004', userName: 'resetuser', password: md5('OldPass!') };
        const model = createModel({ user });
        const service = new AdminUserService(model, gm);

        const newPassword = await service.resetPassword('64b000000000000000000004');
        expect(newPassword).toHaveLength(8);
        const update = model.updateOne.mock.calls[0][1].$set;
        expect(update.passwordAlgo).toBe('sm3');
        expect(gm.verifyPassword(newPassword, update.passwordSalt, update.passwordIterations, update.password)).toBe(true);
    });
});
