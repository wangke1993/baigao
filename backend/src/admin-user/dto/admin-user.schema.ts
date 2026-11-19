import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { ApiProperty } from "@nestjs/swagger";
import { Document } from 'mongoose';

@Schema()
export class AdminUser extends Document {
    /**
     * 后台用户管理
     */
    @ApiProperty({
        description: "用户名"
    })
    @Prop({
        required: true
    })
    userName: string;
    @ApiProperty({
        description: "密码"
    })
    @Prop({
        required: true
    })
    password: string;
    @ApiProperty({
        description: "口令算法：缺省或 md5 为存量账号，sm3 为国密升级后账号"
    })
    @Prop()
    passwordAlgo?: string;
    @ApiProperty({
        description: "SM3 口令盐值（仅 passwordAlgo=sm3 时存在）"
    })
    @Prop()
    passwordSalt?: string;
    @ApiProperty({
        description: "SM3 迭代次数（仅 passwordAlgo=sm3 时存在）"
    })
    @Prop()
    passwordIterations?: number;
    @ApiProperty({
        description: "角色ID数组"
    })
    @Prop({
        required: true
    })
    role: string[];
    @ApiProperty({
        description: "角色名称数组"
    })
    @Prop({
        required: true
    })
    roleName: string[];
    @ApiProperty({
        description: "备注"
    })
    @Prop()
    remarks: string;
    @ApiProperty({
        description: "用户首页，优先级高于角色首页"
    })
    @Prop()
    indexPath: string;

    @ApiProperty({
        description: "禁用"
    })
    @Prop({
        default: false
    })
    disable: boolean;

    @ApiProperty({
        description: "所属公司"
    })
    @Prop()
    companyUUID: String;
    
    @ApiProperty({
        description: "所属公司名称"
    })
    @Prop()
    companyName: String;
}
export type AdminUserDocument = AdminUser & Document;

export const AdminUserSchema = SchemaFactory.createForClass(AdminUser);