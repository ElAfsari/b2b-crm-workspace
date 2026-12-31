import { remove, update } from "@/lib/server/crm";
import { checkTab, readBody, respond } from "@/lib/server/http";

type Context = { params: Promise<{ collection: string; id: string }> };

export const PATCH = (request: Request, { params }: Context) =>
  respond(request, async (db) => {
    const { collection, id } = await params;
    return update(db, checkTab(collection), id, await readBody(request));
  });

export const DELETE = (request: Request, { params }: Context) =>
  respond(request, async (db) => {
    const { collection, id } = await params;
    return remove(db, checkTab(collection), id);
  });
