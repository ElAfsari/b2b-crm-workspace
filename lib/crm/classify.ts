import type { Analysis } from "./types";

// Keyword rules in English and French, checked in order. Patterns start at a
// word boundary, and short words also end at one, so that "latest" is not read
// as "late" or "partnership" as "ship".
const TOPICS: { topic: string; pattern: RegExp; draft: string }[] = [
  {
    topic: "Returns & refunds",
    pattern: /\b(refund|return|reimburse|rembours|retour)/,
    draft:
      "Thank you for contacting us. We will review the return or refund request and confirm the next steps after checking the relevant policy.",
  },
  {
    topic: "Delivery",
    pattern: /\b(deliver|ship(s|ped|ping|ments?)?\b|cargo|delay|livraison|retard|colis)/,
    draft:
      "Thank you for letting us know about the delivery. We will check the shipment status and share a verified update as soon as possible.",
  },
  {
    topic: "Billing",
    pattern: /\b(pay(s|ing|ments?)?\b|paid\b|invoice|bill(s|ed|ing)?\b|facture|paiement)/,
    draft:
      "Thank you for raising this billing question. We will review the invoice details and follow up with a verified answer.",
  },
  {
    topic: "Technical support",
    pattern: /\b(log ?in\b|error|bugs?\b|broken|access(ed|ing)?\b|connexion|erreur)/,
    draft:
      "Thank you for reporting the issue. We will investigate and follow up with the next troubleshooting steps.",
  },
  {
    topic: "Product enquiry",
    pattern: /\b(catalog|product|sample|pric(es?|ing)\b|produit|tarif)/,
    draft:
      "Thank you for your interest. We will review your request and share the relevant product information.",
  },
];

const GENERAL = {
  topic: "General enquiry",
  draft:
    "Thank you for your message. We will review your request and get back to you with the relevant information.",
};

export const TOPIC_NAMES = [...TOPICS.map(({ topic }) => topic), GENERAL.topic];

const HIGH = /\b(urgent|asap\b|immediate|critical|blocked|unacceptable|emergency|today\b|critique|immédiat|bloqué)/;
const MEDIUM = /\b(delay|issue|problem|refund|error|late\b|retard|problème|erreur|rembours)/;
const ALWAYS_REVIEWED = ["Returns & refunds", "Billing", "Technical support"];

/** Rules-based analysis, for when Claude is not available. */
export function classify(message: string): Omit<Analysis, "engine"> {
  const text = message.toLowerCase();
  const { topic, draft } = TOPICS.find(({ pattern }) => pattern.test(text)) ?? GENERAL;
  const high = HIGH.test(text);
  const medium = MEDIUM.test(text);
  const escalation = high || ALWAYS_REVIEWED.includes(topic);
  return {
    topic,
    draft,
    escalation,
    priority: high ? "High" : medium ? "Medium" : "Low",
    reason: high
      ? "Urgency keywords detected."
      : escalation
        ? "This category requires human verification."
        : medium
          ? "Issue keywords detected."
          : "Standard enquiry; no urgent signal detected.",
  };
}
