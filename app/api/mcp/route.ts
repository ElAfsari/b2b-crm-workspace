import { agentOrUser, respond } from "@/lib/server/http";
import { serveMcp } from "@/lib/server/mcp";

export const POST = (request: Request) =>
  respond(request, (db, userId, agent) => serveMcp(request, db, userId, agent), 200, agentOrUser);
