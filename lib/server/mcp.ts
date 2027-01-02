import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Db } from "./crm";
import { report } from "./operations";

export async function serveMcp(request: Request, db: Db, userId: string) {
  const server = new McpServer({ name: "crm-operations", version: "5.0.0" });
  server.registerTool("operations_report", {
    description: "Monthly usage and estimated USD spend, productivity and frozen baseline",
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, async () => {
    const { policy, ...data } = await report(db, userId);
    return { content: [{ type: "text", text: JSON.stringify({ ...data, budget: policy.budget }) }] };
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } finally {
    await server.close();
  }
}
