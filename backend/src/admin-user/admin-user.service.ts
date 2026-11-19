import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ObjectId } from 'mongodb';
import { AdminUser, AdminUserDocument } from './dto/admin-user.schema';
import { PageRequestDto } from 'src/common-dto/page-request.dto';
import { PageResponseDto } from 'src/common-dto/page-response.dto';
import * as crypto from 'node:crypto';
import stringRandom from 'string-random';
import { AdminUserPageDto } from './dto/admin-user-page.dto';
import { GmCryptoService } from 'src/gm-crypto/gm-crypto.service';
@Injectable()
export class AdminUserService {
    /**
     * 角色模块的自身管理
     */
    private SALT_CODE: string;
    private readonly logger = new Logger(AdminUserService.name);
    constructor(
        @InjectModel(AdminUser.name) private AdminUserModel: Model<AdminUserDocument>,
        private readonly gmCryptoService: GmCryptoService,
    ) {
        this.SALT_CODE = process.env.SALT_CODE;
    };

    async deleteById(id: string): Promise<any> {
        return this.AdminUserModel.deleteMany({ _id: new ObjectId(id) });
    }
    async create(adminUser: AdminUser): Promise<AdminUser> {
        const user = await this.AdminUserModel.findOne({ userName: adminUser.userName });
        if (user) {
            throw new Error("用户名已存在，请重新填写");
        }
        // 新账号统一使用 SM3 加盐迭代存储，不再写 MD5
        Object.assign(adminUser, this.gmCryptoService.hashPassword(adminUser.password));
        return new this.AdminUserModel(adminUser).save();
    }
    async initAdminUser(password: string, userName = 'baigao'): Promise<any> {
        return await this.AdminUserModel.updateOne({ userName }, { $set: this.gmCryptoService.hashPassword(password) });
    }
    async update(adminUser: AdminUser, id: string): Promise<any> {
        const user = await this.AdminUserModel.findOne({ userName: adminUser.userName, _id: { $ne: new ObjectId(id) } });
        if (user) {
            throw new Error("用户名已存在，请重新填写");
        }
        return await this.AdminUserModel.updateOne({ _id: new ObjectId(id) }, { $set: adminUser });
    }
    /**
     * 修改密码：校验原密码（兼容存量 MD5 与 SM3），成功则写入 SM3 新口令
     */
    async changePassword(id: string, oldPassword: string, newPassword: string): Promise<boolean> {
        const adminUser = await this.getAdminUserById(id);
        if (!adminUser || !this.checkPassword(adminUser, oldPassword)) {
            return false;
        }
        await this.updatePassword(newPassword, id);
        return true;
    }
    async updatePassword(password: string, id: string): Promise<any> {
        return await this.AdminUserModel.updateOne({ _id: new ObjectId(id) }, { $set: this.gmCryptoService.hashPassword(password) });
    }
    async resetPassword(id: string): Promise<string> {
        const newPassword = stringRandom(); //生成8为随机字符串
        await this.updatePassword(newPassword, id);
        return newPassword;
    }
    /**
     * 登录校验：兼容存量 MD5 账号，校验通过后透明升级为 SM3 加盐迭代
     * @returns 校验通过返回用户，否则返回 null
     */
    async verifyLogin(userName: string, password: string): Promise<AdminUser> {
        const adminUser = await this.AdminUserModel.findOne({ userName });
        if (!adminUser) {
            return null;
        }
        if (!this.checkPassword(adminUser, password)) {
            return null;
        }
        if (adminUser.passwordAlgo !== 'sm3') {
            await this.upgradePasswordToSm3(adminUser, password);
        }
        return adminUser;
    }
    async getAdminUserById(id: string): Promise<AdminUser> {
        return await this.AdminUserModel.findOne({ _id: new ObjectId(id) })
    }
    async getAdminUserByRoleId(roleId: string): Promise<AdminUser> {
        return await this.AdminUserModel.findOne({ role: roleId });
    }
    async getAdminUserByUserNameAndPassWord(userName: string, password: string): Promise<AdminUser> {
        return await this.verifyLogin(userName, password);
    }
    async getPage(pageForm: AdminUserPageDto): Promise<PageResponseDto<AdminUser>> {
        const keyWord = pageForm?.keyWord ? pageForm?.keyWord : '';
        let map: any = {
            $or: [
                { roleName: { $regex: keyWord } },
                { userName: { $regex: keyWord } },
            ],
        };
        if (pageForm.companyUUID) {
            map.companyUUID = pageForm.companyUUID;
        }
        const pageData = new PageResponseDto<AdminUser>();
        pageData.total = await this.AdminUserModel.countDocuments(map);
        pageData.list = await this.AdminUserModel.find(map).limit(pageForm.pageSize).skip((pageForm.pageIndex - 1) * pageForm.pageSize)
        return pageData;
    }
    async getList(): Promise<AdminUser[]> {
        return await this.AdminUserModel.find({}, { userName: 1, _id: 1 });
    }

    /** 校验口令：SM3 账号走国密校验，其余按存量 MD5+SALT 校验 */
    private checkPassword(adminUser: AdminUser, password: string): boolean {
        if (adminUser.passwordAlgo === 'sm3' && adminUser.passwordSalt) {
            return this.gmCryptoService.verifyPassword(password, adminUser.passwordSalt, adminUser.passwordIterations, adminUser.password);
        }
        const md5 = crypto.createHash('md5').update(password + this.SALT_CODE).digest('hex');
        return md5 === adminUser.password;
    }

    /** 存量 MD5 账号首次登录成功后，透明升级为 SM3；升级失败不影响本次登录 */
    private async upgradePasswordToSm3(adminUser: AdminUser, password: string): Promise<void> {
        try {
            const hashed = this.gmCryptoService.hashPassword(password);
            await this.AdminUserModel.updateOne({ _id: adminUser._id }, { $set: hashed });
            Object.assign(adminUser, hashed);
        } catch (error) {
            this.logger.warn(`账号 ${adminUser.userName} 口令升级 SM3 失败：${error?.message || error}`);
        }
    }
}
