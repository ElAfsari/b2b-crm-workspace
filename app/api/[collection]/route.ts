import { create, list } from "@/lib/server/crm";
import { checkTab, readBody, respond } from "@/lib/server/http";

type Context = { params: Promise<{ collection: string }> };

export const GET = (request: Request, { params }: Context) =>
  respond(request, async (db) => list(db, checkTab((await params).collection)));

export const POST = (request: Request, { params }: Context) =>
  respond(
    request,
    async (db) => create(db, checkTab((await params).collection), await readBody(request)),
    201,
  );
