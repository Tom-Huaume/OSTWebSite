import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from './config/config.module';
import { HomeModule } from './home/home.module';

@Module({
  imports: [ConfigModule, HomeModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
