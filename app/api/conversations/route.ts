import { analyse, list } from "@/lib/server/crm";
import { readBody, respond } from "@/lib/server/http";

export const GET = (request: Request) => respond(request, async (db) => list(db, "conversations"));

export const POST = (request: Request) =>
  respond(request, async (db) => analyse(db, await readBody(request)), 201);
