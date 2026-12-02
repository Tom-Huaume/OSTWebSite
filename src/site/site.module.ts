import { Global, Module } from '@nestjs/common';
import { LayoutService } from './layout.service';
import { LinkResolver } from './link-resolver.service';

@Global()
@Module({
  providers: [LinkResolver, LayoutService],
  exports: [LinkResolver, LayoutService],
})
export class SiteModule {}
