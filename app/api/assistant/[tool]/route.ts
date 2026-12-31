import type { Db } from "@/lib/server/crm";
import { accountSummary, emailDraft, noteTasks } from "@/lib/server/assistant";
import { readBody, respond } from "@/lib/server/http";
import { CrmError, type Body } from "@/lib/server/validate";

/** Seconds: Claude can take a while. */
export const maxDuration = 120;

type Tool = (db: Db, userId: string, body: Body) => Promise<object>;

const TOOLS = new Map<string, Tool>([
  ["summary", accountSummary],
  ["email", emailDraft],
  ["tasks", noteTasks],
]);

type Context = { params: Promise<{ tool: string }> };

export const POST = (request: Request, { params }: Context) =>
  respond(request, async (db, userId) => {
    const run = TOOLS.get((await params).tool);
    if (!run) throw new CrmError("Not found", 404);
    return run(db, userId, await readBody(request));
  });
