import { getAllowedOrigins, getMailConfig, getRateLimitConfig } from "@/lib/contact/config";
import { corsHeaders, getAllowedOrigin, preflightHeaders } from "@/lib/contact/cors";
import { MAIN_SOURCE, resolveSource } from "@/lib/contact/forms";
import { log, redact } from "@/lib/contact/log";
import { checkRateLimit, getClientIp } from "@/lib/contact/rate-limit";
import { CLICK_ID_FIELDS, HONEYPOT_FIELD, validateSubmission } from "@/lib/contact/schema";
import { sendLead } from "@/lib/contact/send";

const MAX_BODY_BYTES = 32 * 1024;
const CALL_US = "Please call us at (850) 972-9646.";

function fail(
  status: number,
  code: string,
  message: string,
  headers: Record<string, string> = {},
  fields?: Record<string, string>,
) {
  return Response.json({ ok: false, error: { code, message, fields } }, { status, headers });
}

function rejectOrigin(request: Request) {
  if (getAllowedOrigins().length === 0) {
    log("error", "contact.misconfigured", { problems: ["ALLOWED_ORIGINS is missing"] });
  } else {
    log("warn", "contact.origin_rejected", {
      origin: request.headers.get("origin")?.slice(0, 200) ?? null,
    });
  }
  return fail(403, "origin_not_allowed", "This origin is not allowed.", { Vary: "Origin" });
}

/** Reads the body, giving up as soon as it passes the limit. */
async function readBody(request: Request): Promise<string | null> {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function OPTIONS(request: Request) {
  const origin = getAllowedOrigin(request);
  if (!origin) return rejectOrigin(request);
  return new Response(null, { status: 204, headers: preflightHeaders(origin) });
}

export async function POST(request: Request) {
  const origin = getAllowedOrigin(request);
  if (!origin) return rejectOrigin(request);

  const headers = corsHeaders(origin);
  const submissionId = crypto.randomUUID();

  try {
    const limits = getRateLimitConfig();
    const limit = checkRateLimit(getClientIp(request, limits.trustedProxies), limits);
    if (!limit.allowed) {
      log("warn", "contact.rate_limited", { submissionId });
      return fail(429, "rate_limited", `Too many requests. Try again later. ${CALL_US}`, {
        ...headers,
        "Retry-After": String(limit.retryAfterSeconds),
      });
    }

    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return fail(415, "unsupported_media_type", "Send the form as application/json.", headers);
    }

    const text = await readBody(request);
    if (text === null) {
      return fail(413, "payload_too_large", "The request is too large.", headers);
    }

    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error();
      body = parsed as Record<string, unknown>;
    } catch {
      return fail(400, "invalid_json", "The request body must be a JSON object.", headers);
    }

    const honeypot = body[HONEYPOT_FIELD];
    if (honeypot !== undefined && honeypot !== null && honeypot !== "") {
      // Looks like a success, so the bot has no reason to try again.
      log("warn", "contact.honeypot", { submissionId });
      return Response.json({ ok: true, id: submissionId }, { headers });
    }

    const source = resolveSource(origin, body.source);
    if (!source) {
      return fail(422, "validation_failed", "Some fields need attention.", headers, {
        source: "Source must be ag1, ag2, ag3, ag4 or main.",
      });
    }

    const result = validateSubmission(source, body);
    if (!result.ok) {
      return fail(422, "validation_failed", "Some fields need attention.", headers, result.fields);
    }

    const { lead } = result;
    const droppedIds =
      lead.source === MAIN_SOURCE
        ? [] // That form has no click ID fields.
        : CLICK_ID_FIELDS.filter((field) => body[field] && !lead.submission[field]);
    if (droppedIds.length > 0) {
      log("warn", "contact.click_id_dropped", { submissionId, source, fields: droppedIds });
    }

    const mail = getMailConfig();
    if (!mail.ok) {
      log("error", "contact.misconfigured", { submissionId, source, problems: mail.problems });
      return fail(500, "server_error", `We couldn't send your request. ${CALL_US}`, headers);
    }
    if (mail.problems.length > 0) {
      log("warn", "contact.recipient_skipped", { submissionId, source, problems: mail.problems });
    }

    const sent = await sendLead(
      { ...lead, submissionId, receivedAt: new Date() },
      mail.config,
    );
    if (!sent) {
      return fail(502, "email_failed", `We couldn't send your request. ${CALL_US}`, headers);
    }

    return Response.json({ ok: true, id: submissionId }, { headers });
  } catch (error) {
    log("error", "contact.unexpected_error", {
      submissionId,
      name: error instanceof Error ? error.name : "unknown",
      message: redact(error instanceof Error ? error.message : String(error)),
    });
    return fail(500, "server_error", `We couldn't send your request. ${CALL_US}`, headers);
  }
}
