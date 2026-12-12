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

// The frame and building blocks shared by every lead email.
//
// React escapes every value below, so what the customer typed can't add markup.
// Section, Row and Column render as tables, and styles are inline, because many
// email clients drop <style> tags and don't support flexbox or grid.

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

export const styles = {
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

export function Card({ title, children }: { title: string; children: ReactNode }) {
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

export function Fields({ rows }: { rows: [label: string, value: ReactNode][] }) {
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

interface LeadLayoutProps {
  name: string;
  /** Used in the footer: "write back to Jordan". */
  shortName: string;
  phone: string;
  email?: string;
  service: string;
  subtitle: string;
  badge?: string;
  submissionId: string;
  children: ReactNode;
}

/** The header with its Call and Reply buttons, the cards, and the footer. */
export function LeadLayout({
  name,
  shortName,
  phone,
  email,
  service,
  subtitle,
  badge,
  submissionId,
  children,
}: LeadLayoutProps) {
  return (
    <Html lang="en">
      <Head>
        <style>{STACK_ACTIONS}</style>
      </Head>
      <Body style={styles.body}>
        <Preview>{`${service}. Call ${phone}.`}</Preview>
        <Container style={styles.container}>
          <Section style={styles.header}>
            <Row>
              <Column style={styles.brand}>Authentic Diesel Services</Column>
              {badge && (
                <Column style={styles.badgeCell}>
                  <span style={styles.badge}>{badge}</span>
                </Column>
              )}
            </Row>
            <Heading as="h1" style={styles.title}>
              {name}
            </Heading>
            <Text style={styles.subtitle}>{subtitle}</Text>
            <Row>
              <Column
                className="action"
                style={{ ...styles.actionCell, width: email ? "49%" : "100%" }}
              >
                <Button href={telHref(phone)} style={styles.actionButton}>
                  Call {phone}
                </Button>
              </Column>
              {email && (
                <>
                  <Column className="action-gap" style={styles.actionGap}>
                    &nbsp;
                  </Column>
                  <Column className="action" style={{ ...styles.actionCell, width: "49%" }}>
                    <Button href={replyHref(email)} style={styles.actionButton}>
                      Reply by Email
                    </Button>
                  </Column>
                </>
              )}
            </Row>
          </Section>

          {children}

          <Section style={styles.footer}>
            <Text style={styles.footerText}>
              {email
                ? `Reply to this email to write back to ${shortName}.`
                : "No email address was given, so call to follow up."}
            </Text>
            <Text style={styles.footerText}>Reference: {submissionId}</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export function PhoneLink({ phone }: { phone: string }) {
  return (
    <Link href={telHref(phone)} style={styles.link}>
      {phone}
    </Link>
  );
}

export function EmailLink({ email }: { email: string }) {
  return (
    <Link href={replyHref(email)} style={styles.link}>
      {email}
    </Link>
  );
}

/** What the customer wrote, with their line breaks kept. */
export function MessageCard({ message }: { message?: string }) {
  return (
    <Card title="What's going on">
      <Text style={styles.message}>
        {message ? (
          message.split("\n").map((line, index) => (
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
  );
}

export function formatReceived(receivedAt: Date): string {
  return dateFormat.format(receivedAt);
}
