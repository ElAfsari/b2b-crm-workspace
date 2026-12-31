import { workspace } from "@/lib/server/crm";
import { respond } from "@/lib/server/http";

/** Everything the interface shows, in one response. */
export const GET = (request: Request) => respond(request, workspace);
