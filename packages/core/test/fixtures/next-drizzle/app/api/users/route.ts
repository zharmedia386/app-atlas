import { db } from '../../../db/client';
import { users } from '../../../db/schema';
export async function GET() { return Response.json(await db.select().from(users)); }
