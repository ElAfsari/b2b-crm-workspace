import { respond } from "@/lib/server/http";
import { serveMcp } from "@/lib/server/mcp";

export const POST = (request: Request) =>
  respond(request, (db, userId) => serveMcp(request, db, userId));
