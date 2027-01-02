import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { PRIORITIES } from "../crm/types";
import { openDeals, propose, type Agent } from "./agents";
import { loadAccount, toPrompt } from "./assistant";
import type { Db } from "./crm";
import { policyFor, recordRun, report } from "./operations";
import { CrmError } from "./validate";

const READ = { readOnlyHint: true, openWorldHint: false };
const tokens = z.number().int().min(0).max(10_000_000);

/** Turns a tool's result or error into what MCP expects. Unexpected errors keep their details here. */
async function reply(run: () => Promise<unknown>) {
  try {
    return { content: [{ type: "text" as const, text: JSON.stringify(await run()) }] };
  } catch (error) {
    if (!(error instanceof CrmError)) console.error(error);
    const text = error instanceof CrmError ? error.message : "The CRM is unavailable. Please try again.";
    return { content: [{ type: "text" as const, text }], isError: true };
  }
}

/**
 * Answers one MCP request. A browser session gets the report only. An agent with
 * a key also gets customer records and, if its access level allows, can propose tasks.
 */
export async function serveMcp(request: Request, db: Db, userId: string, agent?: Agent) {
  const server = new McpServer({ name: "crm-operations", version: "5.1.0" });
  const today = new Date().toISOString().slice(0, 10);

  server.registerTool("operations_report", {
    description: "Monthly AI usage and estimated USD spend, productivity and frozen baseline",
    annotations: READ,
  }, () => reply(async () => {
    const { policy, ...data } = await report(db, userId);
    return { ...data, budget: policy.budget };
  }));

  if (agent) {
    const allowRecords = async () => {
      if ((await policyFor(db, userId)).classification === "Restricted") {
        throw new CrmError("This workspace is Restricted: agents may not read customer records", 403);
      }
    };
    server.registerTool("list_open_deals", {
      description: "Open deals, earliest close date first, with days overdue, days since the last contact, unfinished tasks and pending proposals of the account",
      annotations: READ,
    }, () => reply(async () => {
      await allowRecords();
      return { today, deals: await openDeals(db, userId, today) };
    }));
    server.registerTool("account_history", {
      description: "One account's recent activities, tasks, deals and customer messages",
      inputSchema: z.strictObject({ account_id: z.string().describe("account_id from list_open_deals") }),
      annotations: READ,
    }, ({ account_id }) => reply(async () => {
      await allowRecords();
      return JSON.parse(toPrompt(await loadAccount(db, userId, account_id), today));
    }));
    server.registerTool("record_run", {
      description: "Report the model and tokens an agent run used, for cost tracking",
      inputSchema: z.strictObject({ model: z.string().max(100).describe("Empty if no model was used"), input_tokens: tokens, output_tokens: tokens }),
    }, ({ model, input_tokens, output_tokens }) => reply(async () => {
      await recordRun(db, userId, "followups", model ? `Claude (${model})` : "Rules (agent)", model, input_tokens, output_tokens);
      return { recorded: true };
    }));
    if (agent.level !== "Human only") {
      server.registerTool("propose_task", {
        description: agent.level === "Autonomous"
          ? "Add a follow-up task to the CRM"
          : "Propose a follow-up task. A person approves it before it is added to the CRM",
        inputSchema: z.strictObject({
          account_id: z.string().describe("account_id from list_open_deals"),
          title: z.string().describe("Short title that starts with a verb, at most 180 characters"),
          due: z.string().describe("YYYY-MM-DD, today or later"),
          priority: z.enum(PRIORITIES),
          reason: z.string().describe("One or two sentences with the facts behind it"),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      }, ({ account_id, ...task }) => reply(async () => {
        if (task.due < today) throw new CrmError("The due date has passed");
        return propose(db, agent, { ...task, account: account_id });
      }));
    }
  }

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
