import { Global, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { LayoutService } from './layout.service';
import { LinkResolver } from './link-resolver.service';
import { NotFoundFilter } from './not-found.filter';

@Global()
@Module({
  providers: [
    LinkResolver,
    LayoutService,
    { provide: APP_FILTER, useClass: NotFoundFilter },
  ],
  exports: [LinkResolver, LayoutService],
})
export class SiteModule {}
