// Loaded before every test file (see bunfig.toml). `bun test` reads .env by
// itself, so the real key and addresses are overwritten here, and fetch is
// replaced so that no test can reach Resend.
import { afterEach, beforeEach, spyOn } from "bun:test";
import { resetRateLimits } from "@/lib/contact/rate-limit";

export const TEST_ENV = {
  RESEND_API_KEY: "re_test_not_a_real_key",
  FROM_EMAIL: "Website Leads <leads@example.com>",
  FIRST_EMAIL: "first@example.com",
  SECOND_EMAIL: "second@example.com",
  ALLOWED_ORIGINS: [
    "http://localhost:3000",
    "https://authenticdieselservice.com",
    "https://www.authenticdieselservice.com",
    "https://dieselrepair.authenticdieselservice.com",
    "https://dieseltrucks.authenticdieselservice.com",
    "https://fuelandturbo.authenticdieselservice.com",
    "https://fleet.authenticdieselservice.com",
  ].join(","),
  RATE_LIMIT_MAX: "5",
  RATE_LIMIT_WINDOW_SECONDS: "600",
  TRUSTED_PROXY_COUNT: "1",
};

export interface ResendCall {
  url: string;
  idempotencyKey: string | null;
  payload: {
    from: string;
    to: string[];
    reply_to?: string;
    subject: string;
    html: string;
    text: string;
  };
}

type Reply = () => Response | Promise<Response>;
const accepted: Reply = () => Response.json({ id: "email_test" });

export const resendCalls: ResendCall[] = [];
export const logLines: string[] = [];
const replies = new Map<string, Reply[]>();

/**
 * Queues the fake Resend's replies for one address. Once they run out, and for
 * every other address, it accepts the email.
 */
export function resendReplies(address: string, ...next: Reply[]) {
  replies.set(address, next);
}

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url !== "https://api.resend.com/emails") throw new Error(`Unexpected request to ${url}`);
  const payload: ResendCall["payload"] = JSON.parse(String(init?.body));
  resendCalls.push({
    url,
    idempotencyKey: new Headers(init?.headers).get("idempotency-key"),
    payload,
  });
  return (replies.get(payload.to[0])?.shift() ?? accepted)();
}) as typeof fetch;

delete process.env.RESEND_BASE_URL;
Object.assign(process.env, TEST_ENV);

beforeEach(() => {
  Object.assign(process.env, TEST_ENV);
  resetRateLimits();
  resendCalls.length = 0;
  logLines.length = 0;
  replies.clear();
  for (const level of ["info", "warn", "error"] as const) {
    spyOn(console, level).mockImplementation((line: unknown) => {
      logLines.push(String(line));
    });
  }
});

afterEach(() => {
  for (const level of ["info", "warn", "error"] as const) {
    spyOn(console, level).mockRestore();
  }
});
