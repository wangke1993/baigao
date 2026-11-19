import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ApiProperty } from '@nestjs/swagger';
import { Document } from 'mongoose';

export type GmKeyStatus = 'active' | 'retired';

/**
 * 国密登录密钥对（SM2）
 * 私钥只以 SM4-CBC 密文形式落库（v1:iv:cipher），主密钥来自环境变量 GM_MASTER_KEY。
 */
@Schema({ collection: 'gm_keys', timestamps: true })
export class GmKey extends Document {
    @ApiProperty({ description: '密钥标识，登录时随密文回传' })
    @Prop({ required: true, unique: true })
    keyId: string;

    @ApiProperty({ description: 'SM2 公钥（04 开头 130 位 hex）' })
    @Prop({ required: true })
    publicKey: string;

    @ApiProperty({ description: 'SM2 私钥密文（v1:iv:cipher）' })
    @Prop({ required: true })
    privateKeyCipher: string;

    @ApiProperty({ description: '状态：active 生效，retired 已轮换' })
    @Prop({ required: true, default: 'active' })
    status: GmKeyStatus;

    @ApiProperty({ description: '算法' })
    @Prop({ default: 'SM2' })
    algorithm: string;

    @ApiProperty({ description: '曲线' })
    @Prop({ default: 'sm2p256v1' })
    curve: string;

    @ApiProperty({ description: '密文顺序' })
    @Prop({ default: 'C1C3C2' })
    cipherMode: string;

    @ApiProperty({ description: '轮换时间' })
    @Prop()
    retiredAt: Date;
}

export type GmKeyDocument = GmKey & Document;

export const GmKeySchema = SchemaFactory.createForClass(GmKey);

// 只允许一把 active 密钥；多实例并发初始化时由唯一索引兜底
GmKeySchema.index({ status: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
