import { importRecords } from "@/lib/server/crm";
import { checkTab, readBody, respond } from "@/lib/server/http";

type Context = { params: Promise<{ collection: string }> };

export const POST = (request: Request, { params }: Context) =>
  respond(request, async (db, userId) =>
    importRecords(db, userId, checkTab((await params).collection), await readBody(request)),
  );
