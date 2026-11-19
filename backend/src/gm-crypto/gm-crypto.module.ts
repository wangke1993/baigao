import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RedisCacheModule } from 'src/redis-cache/redis-cache.module';
import { GmKey, GmKeySchema } from './dto/gm-key.schema';
import { GmCryptoService } from './gm-crypto.service';

@Module({
    imports: [
        MongooseModule.forFeature([{ name: GmKey.name, schema: GmKeySchema }]),
        RedisCacheModule,
    ],
    providers: [GmCryptoService],
    exports: [GmCryptoService],
})
export class GmCryptoModule { }
