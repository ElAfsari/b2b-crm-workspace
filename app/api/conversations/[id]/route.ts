import { remove, review } from "@/lib/server/crm";
import { readBody, respond } from "@/lib/server/http";

type Context = { params: Promise<{ id: string }> };

/** Saves the edited draft and marks the conversation as reviewed. */
export const PATCH = (request: Request, { params }: Context) =>
  respond(request, async (db, userId) => review(db, userId, (await params).id, await readBody(request)));

export const DELETE = (request: Request, { params }: Context) =>
  respond(request, async (db, userId) => remove(db, userId, "conversations", (await params).id));
