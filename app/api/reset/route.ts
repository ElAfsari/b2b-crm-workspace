import { reset } from "@/lib/server/crm";
import { respond } from "@/lib/server/http";

/** Replaces every record of the user with the demo data. */
export const POST = (request: Request) => respond(request, reset);
