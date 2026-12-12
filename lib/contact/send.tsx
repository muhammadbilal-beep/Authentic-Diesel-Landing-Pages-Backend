import { render } from "react-email";
import { Resend } from "resend";
import { ContactLead } from "@/emails/contact-lead";
import { MainSiteLead } from "@/emails/main-site-lead";
import type { MailConfig, Recipient } from "./config";
import { FORMS, MAIN_FORM, MAIN_SOURCE } from "./forms";
import { log, redact } from "./log";
import type { LeadContent } from "./schema";

const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 500;
const ATTEMPT_TIMEOUT_MS = 8000;

export type Lead = LeadContent & {
  submissionId: string;
  receivedAt: Date;
};

interface LeadEmail {
  subject: string;
  html: string;
  text: string;
}

/** Picks the template and the subject for the form the lead came from. */
function composeLeadEmail(lead: Lead) {
  const { submissionId, receivedAt } = lead;
  if (lead.source === MAIN_SOURCE) {
    const { submission } = lead;
    return {
      subject: `New lead: ${submission.name} - ${submission.service} (${MAIN_FORM.name})`,
      email: (
        <MainSiteLead
          domain={MAIN_FORM.domains[0]}
          submission={submission}
          submissionId={submissionId}
          receivedAt={receivedAt}
        />
      ),
    };
  }

  const { submission } = lead;
  const form = FORMS[lead.source];
  const name = `${submission.first_name} ${submission.last_name}`;
  const email = (
    <ContactLead
      adGroup={form.adGroup}
      domain={form.domain}
      hasEngine={Boolean(form.engines)}
      hasTruckType={Boolean(form.truckTypes)}
      submission={submission}
      submissionId={submissionId}
      receivedAt={receivedAt}
    />
  );
  return { subject: `New lead: ${name} - ${submission.service} (${form.adGroup})`, email };
}

export async function renderLeadEmail(lead: Lead): Promise<LeadEmail> {
  const { subject, email } = composeLeadEmail(lead);
  const [html, text] = await Promise.all([render(email), render(email, { plainText: true })]);
  return { subject, html, text };
}

async function sendToRecipient(
  resend: Resend,
  from: string,
  { variable, address }: Recipient,
  email: LeadEmail,
  { submissionId, source, submission }: Lead,
): Promise<boolean> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // The SDK returns API and network errors instead of throwing them.
    const { data, error } = await resend.emails.send(
      { from, to: [address], replyTo: submission.email, ...email },
      {
        // Same key on the retry, so a slow first attempt can't send it twice.
        // It names the recipient because each one is a separate email.
        idempotencyKey: `contact-lead/${submissionId}/${variable}`,
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
      },
    );

    if (!error) {
      log("info", "contact.sent", {
        submissionId,
        source,
        recipient: variable,
        resendId: data.id,
        attempt,
      });
      return true;
    }

    const status = error.statusCode ?? null;
    const temporary =
      status === null ||
      status >= 500 ||
      error.name === "rate_limit_exceeded" ||
      error.name === "concurrent_idempotent_requests";
    const willRetry = temporary && attempt < MAX_ATTEMPTS;

    log(willRetry ? "warn" : "error", "contact.send_failed", {
      submissionId,
      source,
      recipient: variable,
      attempt,
      willRetry,
      status,
      name: error.name,
      message: redact(String(error.message)),
    });

    if (!willRetry) return false;
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }

  return false;
}

/**
 * Emails the lead to each recipient separately, so a problem with one address
 * can't block the other. Returns true if at least one email was accepted.
 */
export async function sendLead(lead: Lead, config: MailConfig): Promise<boolean> {
  const { submissionId, source } = lead;
  const email = await renderLeadEmail(lead);
  const resend = new Resend(config.apiKey);

  const results = await Promise.allSettled(
    config.recipients.map((recipient) =>
      sendToRecipient(resend, config.from, recipient, email, lead),
    ),
  );

  results.forEach((result, index) => {
    if (result.status === "fulfilled") return;
    const { reason } = result;
    log("error", "contact.send_failed", {
      submissionId,
      source,
      recipient: config.recipients[index].variable,
      message: redact(reason instanceof Error ? reason.message : String(reason)),
    });
  });

  return results.some((result) => result.status === "fulfilled" && result.value);
}
