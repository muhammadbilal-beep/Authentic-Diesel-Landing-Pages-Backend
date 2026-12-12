import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from "react-email";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { CLICK_ID_FIELDS, type ContactSubmission } from "@/lib/contact/schema";

// React escapes every value below, so what the customer typed can't add markup.
// Section, Row and Column render as tables, and styles are inline, because many
// email clients drop <style> tags and don't support flexbox or grid.

interface ContactLeadProps {
  adGroup: string;
  domain: string;
  hasEngine: boolean;
  hasTruckType: boolean;
  submission: ContactSubmission;
  submissionId: string;
  receivedAt: Date;
}

const color = {
  navy: "#0B2A5B",
  blue: "#0047AB",
  brightBlue: "#1B6AD6",
  paleBlue: "#DCE8FB",
  mist: "#F3F8FF",
  page: "#E9F0FA",
  line: "#D5E1F3",
  text: "#14233B",
  muted: "#51627D",
  white: "#FFFFFF",
};

const styles = {
  body: {
    margin: 0,
    padding: "24px 12px",
    backgroundColor: color.page,
    fontFamily: "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  },
  container: { width: "100%", maxWidth: "600px", margin: "0 auto" },
  header: {
    padding: "26px 28px 28px",
    // Outlook ignores the gradient and shows the solid blue.
    backgroundColor: color.blue,
    backgroundImage: `linear-gradient(135deg, ${color.navy} 0%, ${color.blue} 50%, ${color.brightBlue} 100%)`,
    borderRadius: "14px",
  },
  brand: {
    paddingRight: "12px",
    color: color.paleBlue,
    fontSize: "14px",
    lineHeight: "24px",
    fontWeight: 600,
    verticalAlign: "middle",
  },
  badgeCell: { textAlign: "right", verticalAlign: "middle" },
  badge: {
    display: "inline-block",
    padding: "3px 11px",
    backgroundColor: color.white,
    borderRadius: "999px",
    color: color.blue,
    fontSize: "12px",
    lineHeight: "18px",
    fontWeight: 700,
    whiteSpace: "nowrap",
  },
  title: {
    margin: "16px 0 0",
    color: color.white,
    fontSize: "28px",
    lineHeight: "34px",
    fontWeight: 700,
    wordBreak: "break-word",
  },
  subtitle: {
    margin: "6px 0 22px",
    color: color.white,
    fontSize: "16px",
    lineHeight: "24px",
  },
  // The cell is white too, because Outlook only colors the text of a link.
  actionCell: { backgroundColor: color.white, borderRadius: "8px", textAlign: "center" },
  actionGap: { width: "2%", fontSize: "1px", lineHeight: "1px" },
  actionButton: {
    display: "block",
    boxSizing: "border-box",
    width: "100%",
    padding: "14px 10px",
    backgroundColor: color.white,
    borderRadius: "8px",
    color: color.blue,
    fontSize: "17px",
    lineHeight: "22px",
    fontWeight: 700,
    textAlign: "center",
    textDecoration: "none",
  },
  cardGap: { padding: "14px 0 0" },
  card: {
    padding: "20px 24px",
    backgroundColor: color.white,
    border: `1px solid ${color.line}`,
    borderRadius: "14px",
  },
  heading: {
    margin: "0 0 6px",
    color: color.blue,
    fontSize: "17px",
    lineHeight: "24px",
    fontWeight: 700,
  },
  labelCell: {
    width: "36%",
    padding: "10px 12px 10px 0",
    color: color.muted,
    fontSize: "14px",
    lineHeight: "22px",
    verticalAlign: "top",
  },
  valueCell: {
    padding: "10px 0",
    color: color.text,
    fontSize: "16px",
    lineHeight: "22px",
    fontWeight: 600,
    verticalAlign: "top",
    wordBreak: "break-word",
  },
  divider: { borderTop: `1px solid ${color.line}` },
  empty: { color: color.muted, fontWeight: 400 },
  link: { color: color.blue, textDecoration: "underline" },
  message: {
    margin: 0,
    color: color.text,
    fontSize: "16px",
    lineHeight: "25px",
    wordBreak: "break-word",
  },
  clickIdLabel: {
    margin: "8px 0 6px",
    color: color.muted,
    fontSize: "14px",
    lineHeight: "20px",
  },
  clickIdBox: {
    padding: "12px 14px",
    backgroundColor: color.mist,
    border: `1px solid ${color.blue}`,
    borderRadius: "8px",
    color: color.navy,
    fontFamily: "Consolas, Menlo, Monaco, 'Courier New', monospace",
    fontSize: "14px",
    lineHeight: "21px",
    wordBreak: "break-all",
    // One click selects the whole ID in the clients that support it.
    userSelect: "all",
  },
  noClickId: { margin: 0, color: color.muted, fontSize: "15px", lineHeight: "22px" },
  footer: { padding: "18px 24px 0" },
  footerText: {
    margin: 0,
    color: color.muted,
    fontSize: "13px",
    lineHeight: "20px",
    textAlign: "center",
  },
} satisfies Record<string, CSSProperties>;

// Stacks the buttons on phones. Clients that drop <style> keep them side by side.
const STACK_ACTIONS = `@media (max-width: 480px) {
  .action { display: block !important; width: 100% !important; }
  .action-gap { display: block !important; width: 100% !important; height: 12px !important; }
}`;

const REPLY_SUBJECT = "Re: Your quote request \u2013 Authentic Diesel";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "full",
  timeStyle: "long",
  timeZone: "America/Chicago",
});

/** "(850) 555-0100 ext 12" becomes "tel:+18505550100". */
function telHref(phone: string): string {
  const digits = phone.replace(/(?:x|ext\.?|extension)\s*\d+$/i, "").replace(/\D/g, "");
  return `tel:+${digits.length === 10 ? `1${digits}` : digits}`;
}

/** Encodes each side of the @ by itself, because mail apps expect a plain @. */
function replyHref(email: string): string {
  const address = email.split("@").map(encodeURIComponent).join("@");
  return `mailto:${address}?subject=${encodeURIComponent(REPLY_SUBJECT)}`;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section style={styles.cardGap}>
      <Section style={styles.card}>
        <Heading as="h2" style={styles.heading}>
          {title}
        </Heading>
        {children}
      </Section>
    </Section>
  );
}

function Fields({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return rows.map(([label, value], index) => {
    const divider = index > 0 ? styles.divider : undefined;
    return (
      <Row key={label}>
        <Column style={{ ...styles.labelCell, ...divider }}>{label}</Column>
        <Column style={{ ...styles.valueCell, ...divider }}>
          {value || <span style={styles.empty}>Not provided</span>}
        </Column>
      </Row>
    );
  });
}

export function ContactLead({
  adGroup,
  domain,
  hasEngine,
  hasTruckType,
  submission,
  submissionId,
  receivedAt,
}: ContactLeadProps) {
  const name = `${submission.first_name} ${submission.last_name}`;
  const callHref = telHref(submission.phone);
  const [subdomain, ...parentDomain] = domain.split(".");
  const clickIds = CLICK_ID_FIELDS.filter((field) => submission[field]);

  return (
    <Html lang="en">
      <Head>
        <style>{STACK_ACTIONS}</style>
      </Head>
      <Body style={styles.body}>
        <Preview>{`${submission.service}. Call ${submission.phone}.`}</Preview>
        <Container style={styles.container}>
          <Section style={styles.header}>
            <Row>
              <Column style={styles.brand}>Authentic Diesel Services</Column>
              {clickIds.length > 0 && (
                <Column style={styles.badgeCell}>
                  <span style={styles.badge}>From Google Ads</span>
                </Column>
              )}
            </Row>
            <Heading as="h1" style={styles.title}>
              {name}
            </Heading>
            <Text style={styles.subtitle}>New quote request from the {adGroup} page</Text>
            <Row>
              <Column
                className="action"
                style={{ ...styles.actionCell, width: submission.email ? "49%" : "100%" }}
              >
                <Button href={callHref} style={styles.actionButton}>
                  Call {submission.phone}
                </Button>
              </Column>
              {submission.email && (
                <>
                  <Column className="action-gap" style={styles.actionGap}>
                    &nbsp;
                  </Column>
                  <Column className="action" style={{ ...styles.actionCell, width: "49%" }}>
                    <Button href={replyHref(submission.email)} style={styles.actionButton}>
                      Reply by Email
                    </Button>
                  </Column>
                </>
              )}
            </Row>
          </Section>

          <Card title="Contact">
            <Fields
              rows={[
                ["First name", submission.first_name],
                ["Last name", submission.last_name],
                [
                  "Phone",
                  <Link key="phone" href={callHref} style={styles.link}>
                    {submission.phone}
                  </Link>,
                ],
                [
                  "Email",
                  submission.email && (
                    <Link key="email" href={replyHref(submission.email)} style={styles.link}>
                      {submission.email}
                    </Link>
                  ),
                ],
              ]}
            />
          </Card>

          <Card title="Truck and service">
            <Fields
              rows={[
                ["Vehicle", submission.vehicle],
                ...(hasEngine ? [["Engine", submission.engine] as [string, ReactNode]] : []),
                ...(hasTruckType
                  ? [["Truck type", submission.truck_type] as [string, ReactNode]]
                  : []),
                ["Service needed", submission.service],
              ]}
            />
          </Card>

          <Card title="What's going on">
            <Text style={styles.message}>
              {submission.message ? (
                submission.message.split("\n").map((line, index) => (
                  <Fragment key={index}>
                    {index > 0 && <br />}
                    {line}
                  </Fragment>
                ))
              ) : (
                <span style={styles.empty}>Not provided</span>
              )}
            </Text>
          </Card>

          <Card title="Google Ads Tracking">
            {clickIds.length > 0 ? (
              clickIds.map((field) => (
                <Fragment key={field}>
                  <Text style={styles.clickIdLabel}>{field}</Text>
                  <Row>
                    <Column style={styles.clickIdBox}>{submission[field]}</Column>
                  </Row>
                </Fragment>
              ))
            ) : (
              <Text style={styles.noClickId}>No click ID (direct or organic visit)</Text>
            )}
          </Card>

          <Card title="Where it came from">
            <Fields
              rows={[
                ["Ad group", adGroup],
                [
                  "Domain",
                  <Link key="domain" href={`https://${domain}`} style={styles.link}>
                    {/* On phones, wrap after the subdomain and not mid-word. */}
                    {subdomain}.<wbr />
                    {parentDomain.join(".")}
                  </Link>,
                ],
                ["Received", dateFormat.format(receivedAt)],
              ]}
            />
          </Card>

          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              {submission.email
                ? `Reply to this email to write back to ${submission.first_name}.`
                : "No email address was given, so call to follow up."}
            </Text>
            <Text style={styles.footerText}>Reference: {submissionId}</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

ContactLead.PreviewProps = {
  adGroup: "Truck Brands",
  domain: "dieseltrucks.authenticdieselservice.com",
  hasEngine: true,
  hasTruckType: false,
  submission: {
    first_name: "Jordan",
    last_name: "Sample",
    phone: "(850) 555-0100",
    email: "jordan@example.com",
    vehicle: "2016 Chevy 2500HD Duramax",
    engine: "Chevy / GMC Duramax",
    service: "Check Engine Light / Limp Mode",
    message: "Goes into limp mode on the highway.\nStarted last week after a fill-up.",
    gclid: "TEST123",
  },
  submissionId: "00000000-0000-4000-8000-000000000000",
  receivedAt: new Date("2026-01-15T15:30:00Z"),
} satisfies ContactLeadProps;

export default ContactLead;
