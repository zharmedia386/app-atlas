import { Injectable } from '@nestjs/common';

@Injectable()
export class PrismaService {
  user = { findUnique: (_: unknown) => null, findMany: () => [] };
  post = { findMany: () => [] };
}
