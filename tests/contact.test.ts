import { describe, expect, test } from "bun:test";
import { OPTIONS, POST } from "@/app/api/contact/route";
import { FORMS, SOURCE_IDS, type SourceId } from "@/lib/contact/forms";
import { logLines, resendCalls, resendReplies } from "./setup";

const URL_ = "https://backend.example.com/api/contact";

const customer = {
  first_name: "Jordan",
  last_name: "Sample",
  phone: "(850) 555-0100",
  email: "jordan@example.net",
  vehicle: "2016 Chevy 2500HD",
  message: "Limp mode on the highway.\nStarted last week.",
};

const valid: Record<SourceId, Record<string, unknown>> = {
  ag1: { ...customer, service: "DPF / Regen Problem" },
  ag2: { ...customer, service: "Turbo", engine: "Chevy / GMC Duramax" },
  ag3: { ...customer, service: "Injection Pump", engine: "Ford Powerstroke" },
  ag4: { ...customer, service: "Brakes & Suspension", truck_type: "Semi / tractor" },
};

const originOf = (source: SourceId) => `https://${FORMS[source].domain}`;

function post(
  body: unknown,
  { origin = originOf("ag1") as string | null, headers = {} as Record<string, string> } = {},
) {
  return POST(
    new Request(URL_, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(origin && { Origin: origin }),
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function fieldErrors(response: Response): Promise<Record<string, string>> {
  expect(response.status).toBe(422);
  return (await response.json()).error.fields;
}

describe("submissions", () => {
  test.each([...SOURCE_IDS])("%s is accepted and emailed to both recipients", async (source) => {
    const response = await post(valid[source], { origin: originOf(source) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, id: expect.any(String) });
    expect(recipients()).toEqual([[FIRST], [SECOND]]);

    const { payload, idempotencyKey } = resendCalls[0];
    expect(payload.reply_to).toBe("jordan@example.net");
    expect(payload.subject).toContain(FORMS[source].adGroup);
    expect(idempotencyKey).toStartWith("contact-lead/");
    expect(payload.text).toContain(FORMS[source].domain);
    for (const value of Object.values(valid[source])) {
      expect(payload.text).toContain(String(value).split("\n")[0]);
    }
  });

  test("optional fields can be blank, null or missing", async () => {
    const { first_name, last_name, phone } = customer;
    const required = { first_name, last_name, phone, service: "Not Sure Yet" };
    for (const extra of [{ email: "", vehicle: " ", message: "" }, { email: null }, {}]) {
      expect((await post({ ...required, ...extra })).status).toBe(200);
    }
    expect(resendCalls[0].payload.reply_to).toBeUndefined();
    expect(resendCalls[0].payload.html).toContain("Not provided");
  });
});

describe("main website", () => {
  const ORIGINS = ["https://authenticdieselservice.com", "https://www.authenticdieselservice.com"];
  const request = {
    name: "Jordan Sample",
    phone: "850-555-0100",
    email: "jordan@example.net",
    vehicle: "Box truck",
    ymm: "2017 Ford F-250 6.7L",
    service: "Electrical Diagnostics & Repair",
    description: "Won't start.\nStarted last week.",
    date: "2026-01-20",
    contact: "Text",
    website: "",
    source: "main",
  };

  test.each(ORIGINS)("%s: preflight passes and the request is emailed", async (origin) => {
    const preflight = await OPTIONS(
      new Request(URL_, { method: "OPTIONS", headers: { Origin: origin } }),
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(origin);

    const response = await post({ ...request, source: "ag1" }, { origin });
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    expect(recipients()).toEqual([[FIRST], [SECOND]]);

    const { payload } = resendCalls[0];
    expect(payload.reply_to).toBe("jordan@example.net");
    expect(payload.subject).toBe(
      "New lead: Jordan Sample - Electrical Diagnostics & Repair (Main Website)",
    );
    for (const value of [
      request.phone,
      request.vehicle,
      request.ymm,
      "Won't start.",
      "Tuesday, January 20, 2026",
      "Text",
    ]) {
      expect(payload.text).toContain(value);
    }
  });

  test("optional fields can be blank", async () => {
    const blank = { ...request, ymm: "", description: "", date: "" };
    expect((await post(blank, { origin: ORIGINS[0] })).status).toBe(200);
  });

  test("localhost can use source main", async () => {
    expect((await post(request, { origin: "http://localhost:3000" })).status).toBe(200);
  });

  test("lists every missing required field", async () => {
    const errors = await fieldErrors(await post({}, { origin: ORIGINS[0] }));
    expect(Object.keys(errors).sort()).toEqual([
      "contact",
      "email",
      "name",
      "phone",
      "service",
      "vehicle",
    ]);
  });

  test.each([
    ["email", "nope"],
    ["phone", "555-0100"],
    ["service", "Turbo"],
    ["date", "2026-02-31"],
    ["contact", "Fax"],
  ])("rejects %s = %p", async (field, value) => {
    const response = await post({ ...request, [field]: value }, { origin: ORIGINS[0] });
    expect(Object.keys(await fieldErrors(response))).toEqual([field]);
    expect(resendCalls).toHaveLength(0);
  });
});

describe("source", () => {
  test("fields from another page's form are ignored", async () => {
    const response = await post({ ...valid.ag1, engine: "Other diesel", truck_type: 5, extra: 1 });
    expect(response.status).toBe(200);
    expect(resendCalls[0].payload.text).not.toContain("Other diesel");
  });

  test("the page's domain beats a wrong source field", async () => {
    await post({ ...valid.ag4, source: "ag1" }, { origin: originOf("ag4") });
    expect(resendCalls[0].payload.html).toContain("fleet.authenticdieselservice.com");
  });

  test("localhost uses the source field", async () => {
    const response = await post(
      { ...valid.ag3, source: "ag3" },
      { origin: "http://localhost:3000" },
    );
    expect(response.status).toBe(200);
    expect(resendCalls[0].payload.html).toContain("fuelandturbo.authenticdieselservice.com");
  });

  test.each([undefined, "ag9", "toString", 1])("localhost rejects source %p", async (source) => {
    const response = await post({ ...valid.ag1, source }, { origin: "http://localhost:3000" });
    expect(await fieldErrors(response)).toHaveProperty("source");
  });
});

describe("validation", () => {
  test("lists every missing required field", async () => {
    const ag2 = await fieldErrors(await post({}, { origin: originOf("ag2") }));
    expect(Object.keys(ag2).sort()).toEqual([
      "engine",
      "first_name",
      "last_name",
      "phone",
      "service",
    ]);
    const ag4 = await fieldErrors(await post({}, { origin: originOf("ag4") }));
    expect(ag4.truck_type).toBe("Truck type is required.");
    expect(ag4).not.toHaveProperty("engine");
    expect(resendCalls).toHaveLength(0);
  });

  test.each([
    ["first_name", "   "],
    ["first_name", { $ne: null }],
    ["last_name", "x".repeat(81)],
    ["phone", "555-0100"],
    ["phone", "call me maybe 8505550100"],
    ["phone", "1".repeat(16)],
    ["email", "not-an-email"],
    ["email", "a@example.com\nbcc: b@example.com"],
    ["service", "Free Stuff"],
    ["service", "Injection Pump"], // an ag3 option, not an ag1 one
    ["message", "x".repeat(3001)],
  ])("rejects %s = %p", async (field, value) => {
    const errors = await fieldErrors(await post({ ...valid.ag1, [field]: value }));
    expect(Object.keys(errors)).toEqual([field as string]);
    expect(resendCalls).toHaveLength(0);
  });

  test.each(["8505550100", "+1 850-555-0100", "850.555.0100 ext. 12"])(
    "accepts phone %p",
    async (phone) => {
      expect((await post({ ...valid.ag1, phone })).status).toBe(200);
      expect(resendCalls[0].payload.html).toContain('href="tel:+18505550100"');
    },
  );

  test("bad bodies get 400, 413 and 415", async () => {
    expect((await post("{nope")).status).toBe(400);
    expect((await post("[]")).status).toBe(400);
    expect((await post({ ...valid.ag1, message: "x".repeat(40_000) })).status).toBe(413);
    const form = await post("a=b", {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    expect(form.status).toBe(415);
    expect((await form.json()).error.code).toBe("unsupported_media_type");
  });
});

describe("CORS", () => {
  const preflight = (origin?: string) =>
    OPTIONS(new Request(URL_, { method: "OPTIONS", headers: origin ? { Origin: origin } : {} }));

  test.each(["http://localhost:3000", ...SOURCE_IDS.map(originOf)])("allows %s", async (origin) => {
    const response = await preflight(origin);
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(origin);
    expect(response.headers.get("access-control-allow-methods")).toContain("POST");
    expect(response.headers.get("access-control-allow-headers")).toContain("Content-Type");
    expect(response.headers.get("vary")).toBe("Origin");
  });

  test.each([
    "https://evil.example",
    "https://repair.authenticdieselservice.com",
    "http://fleet.authenticdieselservice.com",
    "https://fleet.authenticdieselservice.com.evil.example",
    "http://localhost:9999",
    "null",
    undefined,
  ])("blocks %p", async (origin) => {
    for (const response of [
      await preflight(origin),
      await post({ ...valid.ag1, source: "ag1" }, { origin: origin ?? null }),
    ]) {
      expect(response.status).toBe(403);
      expect(response.headers.get("access-control-allow-origin")).toBeNull();
      expect((await response.json()).error.code).toBe("origin_not_allowed");
    }
    expect(resendCalls).toHaveLength(0);
  });

  test("the page can read error responses too", async () => {
    const response = await post({});
    expect(response.headers.get("access-control-allow-origin")).toBe(originOf("ag1"));
  });

  test("everything is blocked when ALLOWED_ORIGINS is empty", async () => {
    process.env.ALLOWED_ORIGINS = "";
    expect((await post(valid.ag1)).status).toBe(403);
    expect(logLines.join()).toContain("ALLOWED_ORIGINS");
  });
});

describe("rate limit", () => {
  const from = (ip: string) => ({ headers: { "X-Forwarded-For": ip } });

  test("blocks the sixth request from one address, but not other addresses", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await post(valid.ag1, from("203.0.113.1"))).status).toBe(200);
    }
    const blocked = await post(valid.ag1, from("203.0.113.1"));
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("rate_limited");
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(resendCalls).toHaveLength(10); // two emails for each accepted lead
    expect((await post(valid.ag1, from("203.0.113.2"))).status).toBe(200);
  });

  test("can't be dodged by making up X-Forwarded-For entries", async () => {
    for (let i = 0; i < 5; i++) await post(valid.ag1, from(`198.51.100.${i}, 203.0.113.1`));
    expect((await post(valid.ag1, from("198.51.100.99, 203.0.113.1"))).status).toBe(429);
  });

  test("lets requests through again after the window", async () => {
    process.env.RATE_LIMIT_MAX = "1";
    process.env.RATE_LIMIT_WINDOW_SECONDS = "1";
    expect((await post(valid.ag1)).status).toBe(200);
    expect((await post(valid.ag1)).status).toBe(429);
    await Bun.sleep(1050);
    expect((await post(valid.ag1)).status).toBe(200);
  });
});

describe("honeypot", () => {
  test("a filled honeypot looks like success but sends nothing", async () => {
    const response = await post({ ...valid.ag1, website: "https://spam.example" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, id: expect.any(String) });
    expect(resendCalls).toHaveLength(0);
  });

  test("an empty honeypot is normal", async () => {
    await post({ ...valid.ag1, website: "" });
    expect(resendCalls).toHaveLength(2);
  });
});

describe("email content", () => {
  test("escapes everything the customer typed", async () => {
    await post({
      ...valid.ag1,
      first_name: "<script>alert(1)</script>",
      vehicle: '"><img src=x onerror=alert(1)>',
      message: "<a href='https://evil.example'>click</a>\n<b>bold</b>",
    });
    const { html } = resendCalls[0].payload;
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("&lt;b&gt;bold&lt;/b&gt;");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>");
    expect(html).not.toMatch(/<a[^>]+evil\.example/);
  });

  test("line breaks and hidden characters can't reach the subject", async () => {
    await post({ ...valid.ag1, first_name: "Jo\r\nBcc: x@example.com\u202E\u0000" });
    expect(resendCalls[0].payload.subject).toBe(
      "New lead: Jo Bcc: x@example.com Sample - DPF / Regen Problem (Diesel Repair)",
    );
  });

  test("shows the ad group, domain and a Central time stamp", async () => {
    await post(valid.ag3, { origin: originOf("ag3") });
    const { html } = resendCalls[0].payload;
    expect(html).toContain("Fuel &amp; Turbo");
    expect(html).toContain("fuelandturbo.authenticdieselservice.com");
    expect(html).toMatch(/\d{1,2}:\d{2}:\d{2}\s[AP]M C[SD]T/);
  });
});

const FIRST = "first@example.com";
const SECOND = "second@example.com";
const recipients = () => resendCalls.map((call) => call.payload.to);
const logged = (event: string) => logLines.filter((line) => line.includes(`"${event}"`));

describe("recipients", () => {
  test("both set: each gets a separate email from FROM_EMAIL", async () => {
    process.env.FROM_EMAIL = "Someone Else <other@example.com>";
    expect((await post(valid.ag1)).status).toBe(200);
    expect(recipients()).toEqual([[FIRST], [SECOND]]);
    expect(resendCalls.map((call) => call.payload.from)).toEqual([
      "Someone Else <other@example.com>",
      "Someone Else <other@example.com>",
    ]);
    expect(resendCalls[0].idempotencyKey).not.toBe(resendCalls[1].idempotencyKey);
    expect(logged("contact.recipient_skipped")).toHaveLength(0);
  });

  test.each([
    ["FIRST_EMAIL", "SECOND_EMAIL", FIRST],
    ["SECOND_EMAIL", "FIRST_EMAIL", SECOND],
  ])("only %s set: sends to it and warns about %s", async (_set, unset, address) => {
    delete process.env[unset];
    expect((await post(valid.ag1)).status).toBe(200);
    expect(recipients()).toEqual([[address]]);
    expect(logged("contact.recipient_skipped").join()).toContain(`${unset} is missing`);
  });

  test.each(["", "   ", "not-an-email", "a@example.com, b@example.com"])(
    "skips an unusable SECOND_EMAIL: %p",
    async (value) => {
      process.env.SECOND_EMAIL = value;
      expect((await post(valid.ag1)).status).toBe(200);
      expect(recipients()).toEqual([[FIRST]]);
      expect(logged("contact.recipient_skipped").join()).toContain("SECOND_EMAIL is");
    },
  );

  test.each([undefined, "", "not-an-email"])(
    "neither usable (%p): generic 500 and Resend isn't called",
    async (value) => {
      for (const name of ["FIRST_EMAIL", "SECOND_EMAIL"]) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
      const response = await post(valid.ag1);
      expect(response.status).toBe(500);
      expect(await response.text()).not.toMatch(/FIRST_EMAIL|SECOND_EMAIL|config/i);
      expect(resendCalls).toHaveLength(0);
      expect(logged("contact.misconfigured").join()).toMatch(/FIRST_EMAIL is.+SECOND_EMAIL is/);
    },
  );

  test.each([
    [FIRST, "FIRST_EMAIL", "SECOND_EMAIL"],
    [SECOND, "SECOND_EMAIL", "FIRST_EMAIL"],
  ])("one send failing (%s): the other still goes out", async (address, failed, delivered) => {
    resendReplies(address, resendError(422, "validation_error"));
    expect((await post(valid.ag1)).status).toBe(200);
    expect(recipients()).toEqual([[FIRST], [SECOND]]);
    expect(logged("contact.send_failed").join()).toContain(failed);
    expect(logged("contact.sent").join()).toContain(delivered);
  });
});

function resendError(statusCode: number, name: string, message = "nope") {
  return () => Response.json({ statusCode, name, message }, { status: statusCode });
}

describe("Reply by Email", () => {
  const SUBJECT = "Re%3A%20Your%20quote%20request%20%E2%80%93%20Authentic%20Diesel";

  test("with an email: shows the button and sets reply_to on both emails", async () => {
    expect((await post({ ...valid.ag1, email: " jo+truck@example.net " })).status).toBe(200);
    expect(resendCalls).toHaveLength(2);
    for (const { payload } of resendCalls) {
      expect(payload.reply_to).toBe("jo+truck@example.net");
      expect(payload.html).toContain("Reply by Email");
      expect(payload.html).toContain(`href="mailto:jo%2Btruck@example.net?subject=${SUBJECT}"`);
    }
  });

  test.each([undefined, null, "", "   "])(
    "without an email (%p): no button and no reply_to, but Call stays",
    async (email) => {
      expect((await post({ ...valid.ag1, email })).status).toBe(200);
      const { payload } = resendCalls[0];
      expect(payload).not.toHaveProperty("reply_to");
      expect(payload.html).not.toContain("Reply by Email");
      expect(payload.html).not.toContain("mailto:");
      expect(payload.html).toContain('href="tel:+18505550100"');
    },
  );

  test.each(["not-an-email", "a@b", "a@example.com?bcc=x@example.com", "a@example.com,b@example.com"])(
    "an invalid email (%p) never reaches an email",
    async (email) => {
      expect(await fieldErrors(await post({ ...valid.ag1, email }))).toHaveProperty("email");
      expect(resendCalls).toHaveLength(0);
    },
  );
});

describe("Google Ads click IDs", () => {
  const NONE = "No click ID (direct or organic visit)";
  const send = async (ids: Record<string, unknown>) => {
    expect((await post({ ...valid.ag1, ...ids })).status).toBe(200);
    return resendCalls[0].payload;
  };

  test("a gclid is trimmed and shown with the badge", async () => {
    const { html, text } = await send({ gclid: "  TEST123 ", gbraid: "", wbraid: "" });
    expect(html).toMatch(/<td[^>]*monospace[^>]*>TEST123<\/td>/);
    expect(html).toContain("From Google Ads");
    expect(html).not.toContain(NONE);
    expect(html).not.toContain("gbraid");
    expect(text).toContain("TEST123");
  });

  test.each(["gbraid", "wbraid"])("%s alone counts as Google Ads too", async (field) => {
    const { html } = await send({ gclid: "", [field]: "0AAAAA_b-c.d" });
    expect(html).toContain("0AAAAA_b-c.d");
    expect(html).toContain("From Google Ads");
  });

  test.each([{}, { gclid: "", gbraid: "", wbraid: "" }, { gclid: null }])(
    "no click ID (%p) shows the muted line and no badge",
    async (ids) => {
      const { html } = await send(ids);
      expect(html).toContain(NONE);
      expect(html).not.toContain("From Google Ads");
      expect(logged("contact.click_id_dropped")).toHaveLength(0);
    },
  );

  test.each(["<script>x</script>", "a b", "a\nb", "x".repeat(513), 42, { a: 1 }])(
    "an unusable gclid (%p) is dropped without blocking the lead",
    async (gclid) => {
      const { html } = await send({ gclid });
      expect(html).toContain(NONE);
      expect(logged("contact.click_id_dropped").join()).toContain("gclid");
    },
  );

  test("the gradient header has a solid blue fallback", async () => {
    const { html } = await send({});
    const gradients = html.match(/style="[^"]*linear-gradient[^"]*"/g) ?? [];
    expect(gradients.length).toBeGreaterThan(0);
    for (const style of gradients) expect(style).toContain("background-color:#0047AB");
  });
});

describe("failures", () => {
  test("both refused gives 502, isn't retried and is logged safely", async () => {
    const refused = resendError(403, "validation_error", "Not owner@example.org, key re_abc123");
    resendReplies(FIRST, refused);
    resendReplies(SECOND, refused);
    const response = await post(valid.ag1);
    expect(response.status).toBe(502);
    expect((await response.json()).error).toEqual({
      code: "email_failed",
      message: expect.stringContaining("(850) 972-9646"),
    });
    expect(resendCalls).toHaveLength(2);

    const logs = logLines.join("\n");
    expect(logged("contact.send_failed")).toHaveLength(2);
    for (const secret of ["@example", "re_abc123", "re_test", "Jordan", "555-0100"]) {
      expect(logs).not.toContain(secret);
    }
  });

  test("a temporary error is retried with the same idempotency key", async () => {
    resendReplies(FIRST, resendError(500, "internal_server_error"));
    expect((await post(valid.ag1)).status).toBe(200);
    const toFirst = resendCalls.filter((call) => call.payload.to[0] === FIRST);
    expect(toFirst).toHaveLength(2);
    expect(toFirst[0]).toEqual(toFirst[1]);
    expect(resendCalls).toHaveLength(3);
  });

  test("a network failure gives 502 after two attempts each", async () => {
    const down = () => Promise.reject(new Error("ECONNREFUSED"));
    resendReplies(FIRST, down, down);
    resendReplies(SECOND, down, down);
    expect((await post(valid.ag1)).status).toBe(502);
    expect(resendCalls).toHaveLength(4);
  });

  test.each(["FROM_EMAIL", "RESEND_API_KEY"])("a missing %s gives 500", async (name) => {
    process.env[name] = "";
    const response = await post(valid.ag1);
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain(name);
    expect(logged("contact.misconfigured").join()).toContain(`${name} is missing`);
    expect(resendCalls).toHaveLength(0);
  });
});
