import { readBody, respond } from "@/lib/server/http";
import { change, report } from "@/lib/server/operations";

export const GET = (request: Request) => respond(request, report);
export const POST = (request: Request) =>
  respond(request, async (db, userId) => change(db, userId, await readBody(request)));
