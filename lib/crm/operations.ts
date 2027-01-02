import { z } from "zod";

export const skills = {
  summary: ["Account briefing", "Account history → summary and next steps"],
  email: ["Outreach", "Account and purpose → email draft"],
  tasks: ["Meeting follow-up", "Meeting note → proposed tasks"],
  triage: ["Inbox triage", "Message → classification, reply and follow-up"],
} as const;

export const ids = Object.keys(skills) as (keyof typeof skills)[];
/** What the agent in agent/ does. It works over MCP, outside the app. */
export const agentSkill = ["Deal follow-up", "Overdue and quiet deals → proposed tasks"] as const;
export type Skill = keyof typeof skills | "followups";

/** How much an outside agent may do. The person who creates its key decides. */
export const levels = {
  "Human only": "Reads records. Cannot change or propose anything.",
  "Human in the loop": "Proposes tasks. A person approves each one.",
  Autonomous: "Adds tasks without asking. Each one is logged.",
} as const;
export const levelNames = Object.keys(levels) as [Level, ...Level[]];
export type Level = keyof typeof levels;

export const PROPOSAL_STATUSES = ["Pending", "Approved", "Rejected", "Automatic"] as const;

/** List prices in USD per million input and output tokens, December 2026. */
const PRICES: [model: string, input: number, output: number][] = [
  ["claude-opus-5-6", 4, 20],
  ["claude-opus-5-5", 4, 20],
  ["claude-opus-", 5, 25],
  ["claude-sonnet-5", 2, 10],
  ["claude-haiku-5-5", 0.1, 0.5],
  ["claude-fable-5-2", 8, 40],
];

/** Estimated cost in millionths of a dollar. An unknown model counts as the dearest, so spend is not understated. */
export function microUsd(model: string, input: number, output: number) {
  const [, perInput, perOutput] = PRICES.find(([name]) => model.startsWith(name)) ?? ["", 10, 50];
  return Math.round(input * perInput + output * perOutput);
}
export const policySchema = z.strictObject({
  classification: z.enum(["Internal", "Restricted"]),
  local: z.array(z.enum(ids)).max(ids.length),
  reviewAll: z.boolean(),
  budget: z.number().min(0.01).multipleOf(0.01).max(1000000),
});
export type Policy = z.infer<typeof policySchema>;
export const defaults: Policy = { classification: "Internal", local: [], reviewAll: false, budget: 25 };

export type Metrics = {
  completed: number;
  tasks: number;
  reviewed: number;
  conversations: number;
};
