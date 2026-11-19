import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class LoginFrom {
    @ApiProperty({
        description: '用户名',
        required: true,
    })
    @IsString()
    @IsNotEmpty({ message: '用户名不能为空' })
    userName: string;
    @ApiProperty({
        description: '密码：明文，或国密登录时的 SM2 密文（C1C3C2/HEX，不含 04 前缀）',
        required: true,
    })
    @IsString()
    @IsNotEmpty({ message: '密码不能为空' })
    password: string;

    @ApiProperty({
        description: '是否为国密密文（true 时 password 按 SM2 密文处理）',
        required: false,
    })
    @IsOptional()
    @IsBoolean()
    encrypted?: boolean;

    @ApiProperty({
        description: '国密密钥标识，来自 /auth/crypto-config',
        required: false,
    })
    @IsOptional()
    @IsString()
    keyId?: string;

    @ApiProperty({
        description: '一次性登录随机数，来自 /auth/crypto-config，用于防重放',
        required: false,
    })
    @IsOptional()
    @IsString()
    nonce?: string;
}
