import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

const MODEL = "claude-opus-5-6";

type Question<T> = {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  effort: "low" | "medium";
};

/** True when no API key or `ant auth login` sign-in was found. */
export const isNotConnected = (error: unknown) => error instanceof Anthropic.CredentialsError;

/** Asks Claude for an answer that matches the schema. Throws if there is no usable one. */
export async function askClaude<T>({ system, prompt, schema, effort }: Question<T>): Promise<{ answer: T; model: string; input?: number; output?: number }> {
  // With one retry this ends within the routes' `maxDuration`.
  const client = new Anthropic({ timeout: 50_000, maxRetries: 1 });
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16_000,
    system,
    messages: [{ role: "user", content: prompt }],
    output_config: { effort, format: betaZodOutputFormat(schema) },
    // If a safety filter declines the request, another Claude model answers it.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  });
  if (response.stop_reason !== "end_turn" || response.parsed_output === null) {
    throw new Error(`Claude gave no usable answer: ${response.stop_reason}`);
  }
  return { answer: response.parsed_output, model: response.model, input: response.usage.input_tokens, output: response.usage.output_tokens };
}
