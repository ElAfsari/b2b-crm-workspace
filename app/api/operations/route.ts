import { readBody, respond } from "@/lib/server/http";
import { change, hub } from "@/lib/server/operations";

export const GET = (request: Request) => respond(request, hub);
export const POST = (request: Request) =>
  respond(request, async (db, userId) => change(db, userId, await readBody(request)));
