import { expect, it } from "vitest";
import { classify } from "./classify";

it.each([
  ["Could you share your latest product catalogue?", "Product enquiry", "Low", false],
  ["There is an error with our invoice. Please help.", "Billing", "Medium", true],
  ["We value this partnership", "General enquiry", "Low", false],
  ["Do you sell accessories?", "General enquiry", "Low", false],
  ["Notre livraison est en retard", "Delivery", "Medium", false],
  ["Le compte est bloqué", "General enquiry", "High", true],
  ["We need a refund", "Returns & refunds", "Medium", true],
])("%s", (message, topic, priority, escalation) => {
  expect(classify(message)).toMatchObject({ topic, priority, escalation });
});
