import { reset } from "@/lib/server/crm";
import { respond } from "@/lib/server/http";

/** Replaces every record with the demo data. */
export const POST = (request: Request) => respond(request, reset);
