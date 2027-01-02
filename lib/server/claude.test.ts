import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import { askClaude, isNotConnected } from "./claude";

// A local stand-in for the Claude API.
let server: Server;
let request: { headers: Record<string, unknown>; body: Record<string, unknown> };
let reply: object;

beforeAll(async () => {
  server = createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    request = { headers: req.headers, body: JSON.parse(text) };
    res.setHeader("content-type", "application/json").end(JSON.stringify(reply));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
});
afterAll(() => void server.close());

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("ANTHROPIC_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "");
  vi.stubEnv("ANTHROPIC_API_KEY", "test");
});

const answered = (text: string, stop_reason = "end_turn") => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-6",
  stop_reason,
  usage: { input_tokens: 1, output_tokens: 1 },
  content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text }],
});
const question = {
  system: "s",
  prompt: "p",
  schema: z.object({ due: z.iso.date(), title: z.string().max(5) }),
  effort: "low" as const,
};

it("sends the schema and returns the checked answer", async () => {
  reply = answered('{"due":"2027-01-10","title":"Call"}');
  expect(await askClaude(question)).toEqual({ answer: { due: "2027-01-10", title: "Call" }, model: "claude-opus-5-6", input: 1, output: 1 });
  expect(request.body).toMatchObject({
    model: "claude-opus-5-6",
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: { required: ["due", "title"] } } },
  });
  expect(request.headers["anthropic-beta"]).toContain("server-side-fallback-2026-07-01");
});

it("refuses answers that are cut off, declined or break the schema", async () => {
  reply = answered('{"due":"2027-01-10","title":"Call"}', "max_tokens");
  await expect(askClaude(question)).rejects.toThrow("max_tokens");
  reply = { ...answered("", "refusal"), content: [] };
  await expect(askClaude(question)).rejects.toThrow("refusal");
  reply = answered('{"due":"soon","title":"Call"}');
  await expect(askClaude(question)).rejects.toThrow();
});

it("recognizes missing credentials", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("ANTHROPIC_CONFIG_DIR", "/nonexistent");
  const error = await askClaude(question).catch((e) => e);
  expect(isNotConnected(error)).toBe(true);
});
