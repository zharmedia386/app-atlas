import { Controller, Get, UseGuards, UseInterceptors } from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import { LoggingInterceptor } from './logging.interceptor';

@Controller('cats')
@UseGuards(AuthGuard)
export class CatsController {
  @Get()
  @UseInterceptors(LoggingInterceptor)
  findAll(): string[] {
    return [];
  }
}
