import { Controller, Get, Render } from '@nestjs/common';
import { HomeService } from './home.service';
import { HomePageViewModel } from './home.types';

@Controller()
export class HomeController {
  constructor(private readonly homeService: HomeService) {}

  @Get()
  @Render('home')
  index(): Promise<HomePageViewModel> {
    return this.homeService.getPage();
  }
}
