import { expect, it } from "vitest";
import { addresses } from "./auth";

const vercel = { VERCEL_PROJECT_PRODUCTION_URL: "crm.vercel.app", VERCEL_URL: "crm-abc.vercel.app" };

it("uses the live address in production and the preview's own elsewhere", () => {
  expect(addresses({ ...vercel, VERCEL_ENV: "production" })).toEqual({
    baseURL: "https://crm.vercel.app",
    trustedOrigins: ["https://crm.vercel.app", "https://crm-abc.vercel.app"],
  });
  expect(addresses({ ...vercel, VERCEL_ENV: "preview" }).trustedOrigins).toEqual(["https://crm-abc.vercel.app"]);
});

it("prefers BETTER_AUTH_URL, and guesses nothing outside Vercel", () => {
  expect(addresses({ ...vercel, VERCEL_ENV: "production", BETTER_AUTH_URL: "https://crm.example.com" }).baseURL).toBe("https://crm.example.com");
  expect(addresses({})).toEqual({ baseURL: undefined, trustedOrigins: [] });
});
