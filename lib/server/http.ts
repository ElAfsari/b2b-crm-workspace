import { TABS, type Tab } from "../crm/types";
import type { Db } from "./crm";
import { getUser } from "./auth";
import { getDb } from "./db";
import { CrmError, type Body } from "./validate";

const HEADERS = { "Cache-Control": "no-store" };

/** Browsers send Origin with writes; refuse those that come from another site. */
function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (request.method === "GET" || origin === null) return;
  if (!URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) {
    throw new CrmError("Requests from other sites are not allowed", 403);
  }
}

/** Runs a handler for the signed-in user and turns its result or error into JSON. */
export async function respond(
  request: Request,
  run: (db: Db, userId: string) => Promise<unknown>,
  status = 200,
): Promise<Response> {
  try {
    checkOrigin(request);
    const user = await getUser(request.headers);
    if (!user) throw new CrmError("Sign in to continue", 401);
    const result = await run(await getDb(), user.id);
    if (result instanceof Response) return result;
    if (result === undefined) return new Response(null, { status: 204, headers: HEADERS });
    return Response.json(result, { status, headers: HEADERS });
  } catch (error) {
    if (error instanceof CrmError) {
      return Response.json({ error: error.message }, { status: error.status, headers: HEADERS });
    }
    console.error(error);
    return Response.json({ error: "The CRM is unavailable. Please try again." }, { status: 500, headers: HEADERS });
  }
}

export async function readBody(request: Request): Promise<Body> {
  const body = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new CrmError("Send a JSON object");
  }
  return body;
}

export function checkTab(value: string): Tab {
  const tab = TABS.find((name) => name === value);
  if (!tab) throw new CrmError("Not found", 404);
  return tab;
}
