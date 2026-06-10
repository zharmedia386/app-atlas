import { Controller, Get, Post } from '@nestjs/common';
import { UsersService } from './users.service';
import { PrismaService } from './prisma.service';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly prisma: PrismaService,
  ) {}

  @Get(':id')
  findOne() {
    return this.usersService.findOne(1);
  }

  @Post()
  create() {
    return 'created';
  }

  // direct DB access from a controller (no service layer) — exercises
  // controller-level query discovery
  recent() {
    return this.prisma.post.findMany();
  }
}
