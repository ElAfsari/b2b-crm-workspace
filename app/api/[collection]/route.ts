import { create, list } from "@/lib/server/crm";
import { checkTab, readBody, respond } from "@/lib/server/http";

type Context = { params: Promise<{ collection: string }> };

export const GET = (request: Request, { params }: Context) =>
  respond(request, async (db, userId) => list(db, userId, checkTab((await params).collection)));

export const POST = (request: Request, { params }: Context) =>
  respond(
    request,
    async (db, userId) => create(db, userId, checkTab((await params).collection), await readBody(request)),
    201,
  );
