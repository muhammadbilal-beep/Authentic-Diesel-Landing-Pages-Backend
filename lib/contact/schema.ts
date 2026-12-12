import { z } from "zod";
import {
  FORMS,
  MAIN_FORM,
  MAIN_SOURCE,
  type FormDefinition,
  type LeadSource,
  type SourceId,
} from "./forms";

/** Hidden field that people never see. Anything in it means a bot. */
export const HONEYPOT_FIELD = "website";

/** Google Ads click IDs. gbraid and wbraid replace gclid for some iOS traffic. */
export const CLICK_ID_FIELDS = ["gclid", "gbraid", "wbraid"] as const;

export interface ContactSubmission {
  first_name: string;
  last_name: string;
  phone: string;
  email?: string;
  vehicle?: string;
  engine?: string;
  truck_type?: string;
  service: string;
  message?: string;
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
}

/** The main website's form has its own fields. */
export interface MainSiteSubmission {
  name: string;
  phone: string;
  email: string;
  vehicle: string;
  /** Year / make / model. */
  ymm?: string;
  service: string;
  description?: string;
  /** Preferred date, as YYYY-MM-DD. */
  date?: string;
  /** Preferred contact method. */
  contact: string;
}

/** A valid submission, paired with the form it belongs to. */
export type LeadContent =
  | { source: SourceId; submission: ContactSubmission }
  | { source: typeof MAIN_SOURCE; submission: MainSiteSubmission };

// Control characters, and the invisible marks that reorder displayed text.
const UNSAFE_CHARS = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;

function cleanMultiLine(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(UNSAFE_CHARS, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// No line breaks can survive this, so the result is safe in an email subject.
function cleanSingleLine(value: string): string {
  return cleanMultiLine(value).replace(/\s+/g, " ");
}

function requiredText(label: string, max: number) {
  return z
    .string({ error: `${label} is required.` })
    .transform(cleanSingleLine)
    .pipe(
      z
        .string()
        .min(1, `${label} is required.`)
        .max(max, `${label} must be ${max} characters or fewer.`),
    );
}

function optionalText(label: string, max: number, clean = cleanSingleLine) {
  return z
    .string({ error: `${label} must be text.` })
    .transform(clean)
    .pipe(z.string().max(max, `${label} must be ${max} characters or fewer.`))
    .transform((value) => value || undefined)
    .nullish()
    .transform((value) => value ?? undefined);
}

function choice(label: string, options: readonly string[]) {
  return z
    .string({ error: `${label} is required.` })
    .transform(cleanSingleLine)
    .pipe(
      z
        .string()
        .min(1, `${label} is required.`)
        .refine((value) => value === "" || options.includes(value), {
          error: `${label} must be one of the listed options.`,
        }),
    );
}

/** Drops whatever was sent for a field that this page's form doesn't have. */
const notOnThisForm = z.unknown().optional().transform((): string | undefined => undefined);

const CLICK_ID_PATTERN = /^[\w.-]{1,512}$/;

/**
 * Never fails, because tracking must not cost us a lead. An ID that is too long
 * or has other characters in it is dropped whole: part of an ID is useless.
 */
const clickId = z
  .unknown()
  .optional()
  .transform((value): string | undefined => {
    const id = typeof value === "string" ? value.trim() : "";
    return CLICK_ID_PATTERN.test(id) ? id : undefined;
  });

const PHONE_PATTERN = /^\+?[\d\s().\-/]+(?:(?:x|ext\.?|extension)\s*\d{1,6})?$/i;

const phone = requiredText("Phone", 40).refine(
  (value) => {
    if (!PHONE_PATTERN.test(value)) return false;
    const digits = value.replace(/(?:x|ext\.?|extension)\s*\d+$/i, "").replace(/\D/g, "");
    return digits.length >= 10 && digits.length <= 15;
  },
  { error: "Enter a valid phone number with area code." },
);

const email = optionalText("Email", 254).pipe(
  z.email("Enter a valid email address.").optional(),
);

function buildSchema(form: FormDefinition) {
  // Unknown keys are dropped, so anything extra in the payload is ignored.
  return z.object({
    first_name: requiredText("First name", 80),
    last_name: requiredText("Last name", 80),
    phone,
    email,
    vehicle: optionalText("Vehicle", 120),
    engine: form.engines ? choice("Engine", form.engines) : notOnThisForm,
    truck_type: form.truckTypes ? choice("Truck type", form.truckTypes) : notOnThisForm,
    service: choice("Service", form.services),
    message: optionalText("Message", 3000, cleanMultiLine),
    gclid: clickId,
    gbraid: clickId,
    wbraid: clickId,
  });
}

const SCHEMAS = {
  ag1: buildSchema(FORMS.ag1),
  ag2: buildSchema(FORMS.ag2),
  ag3: buildSchema(FORMS.ag3),
  ag4: buildSchema(FORMS.ag4),
} satisfies Record<SourceId, unknown>;

const MAIN_SCHEMA = z.object({
  name: requiredText("Name", 120),
  phone,
  email: requiredText("Email", 254).pipe(z.email("Enter a valid email address.")),
  vehicle: requiredText("Vehicle / equipment", 160),
  ymm: optionalText("Year / make / model", 160),
  service: choice("Service", MAIN_FORM.services),
  description: optionalText("Description", 3000, cleanMultiLine),
  date: optionalText("Preferred date", 10).pipe(
    z.iso.date("Enter a valid preferred date.").optional(),
  ),
  contact: choice("Preferred contact method", MAIN_FORM.contactMethods),
});

export type ValidationResult =
  | { ok: true; lead: LeadContent }
  | { ok: false; fields: Record<string, string> };

function fieldMessages(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    fields[String(issue.path[0])] ??= issue.message;
  }
  return fields;
}

export function validateSubmission(source: LeadSource, body: unknown): ValidationResult {
  if (source === MAIN_SOURCE) {
    const result = MAIN_SCHEMA.safeParse(body);
    return result.success
      ? { ok: true, lead: { source, submission: result.data } }
      : { ok: false, fields: fieldMessages(result.error) };
  }
  const result = SCHEMAS[source].safeParse(body);
  return result.success
    ? { ok: true, lead: { source, submission: result.data } }
    : { ok: false, fields: fieldMessages(result.error) };
}
