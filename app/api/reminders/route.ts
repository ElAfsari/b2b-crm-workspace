import { remind } from "@/lib/server/crm";
import { readBody, respond } from "@/lib/server/http";

export const POST = (request: Request) => respond(request, async (db, userId) => remind(db, userId, await readBody(request)));
