import { analyse, list } from "@/lib/server/crm";
import { readBody, respond } from "@/lib/server/http";

export const GET = (request: Request) => respond(request, async (db, userId) => list(db, userId, "conversations"));

export const POST = (request: Request) =>
  respond(request, async (db, userId) => analyse(db, userId, await readBody(request)), 201);
