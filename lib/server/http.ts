import { TABS, type Tab } from "../crm/types";
import type { Db } from "./crm";
import { getUser } from "./auth";
import { getDb } from "./db";
import { findAgent, type Agent } from "./agents";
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

type Caller = { id: string; agent?: Agent };

const signedIn = async (request: Request): Promise<Caller | null> => {
  const user = await getUser(request.headers);
  return user && { id: user.id };
};

/** The agent whose key the request carries or, without a key, the signed-in user. */
export async function agentOrUser(request: Request): Promise<Caller | null> {
  const key = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!key) return signedIn(request);
  const agent = await findAgent(await getDb(), key);
  return agent && { id: agent.userId, agent };
}

/** Runs a handler for the signed-in user and turns its result or error into JSON. */
export async function respond(
  request: Request,
  run: (db: Db, userId: string, agent?: Agent) => Promise<unknown>,
  status = 200,
  identify = signedIn,
): Promise<Response> {
  try {
    checkOrigin(request);
    const caller = await identify(request);
    if (!caller) throw new CrmError("Sign in to continue", 401);
    const result = await run(await getDb(), caller.id, caller.agent);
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
