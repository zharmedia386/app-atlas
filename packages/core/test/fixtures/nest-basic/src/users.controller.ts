import { Controller, Get, Post } from '@nestjs/common';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(':id')
  findOne() {
    return this.usersService.findOne(1);
  }

  @Post()
  create() {
    return 'created';
  }
}
