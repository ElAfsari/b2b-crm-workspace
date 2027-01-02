import { z } from "zod";

export const skills = {
  summary: ["Account briefing", "Account history → summary and next steps"],
  email: ["Outreach", "Account and purpose → email draft"],
  tasks: ["Meeting follow-up", "Meeting note → proposed tasks"],
  triage: ["Inbox triage", "Message → classification, reply and follow-up"],
} as const;

export const ids = Object.keys(skills) as (keyof typeof skills)[];
export type Skill = keyof typeof skills;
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
