import { remind } from "@/lib/server/crm";
import { readBody, respond } from "@/lib/server/http";

export const POST = (request: Request) => respond(request, async (db) => remind(db, await readBody(request)));
