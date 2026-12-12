import { Column, Link, Row, Text } from "react-email";
import { Fragment, type ReactNode } from "react";
import { CLICK_ID_FIELDS, type ContactSubmission } from "@/lib/contact/schema";
import {
  Card,
  EmailLink,
  Fields,
  LeadLayout,
  MessageCard,
  PhoneLink,
  formatReceived,
  styles,
} from "./lead-layout";

// A lead from one of the ag1 to ag4 landing pages.

interface ContactLeadProps {
  adGroup: string;
  domain: string;
  hasEngine: boolean;
  hasTruckType: boolean;
  submission: ContactSubmission;
  submissionId: string;
  receivedAt: Date;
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
  const [subdomain, ...parentDomain] = domain.split(".");
  const clickIds = CLICK_ID_FIELDS.filter((field) => submission[field]);

  return (
    <LeadLayout
      name={`${submission.first_name} ${submission.last_name}`}
      shortName={submission.first_name}
      phone={submission.phone}
      email={submission.email}
      service={submission.service}
      subtitle={`New quote request from the ${adGroup} page`}
      badge={clickIds.length > 0 ? "From Google Ads" : undefined}
      submissionId={submissionId}
    >
      <Card title="Contact">
        <Fields
          rows={[
            ["First name", submission.first_name],
            ["Last name", submission.last_name],
            ["Phone", <PhoneLink key="phone" phone={submission.phone} />],
            ["Email", submission.email && <EmailLink key="email" email={submission.email} />],
          ]}
        />
      </Card>

      <Card title="Truck and service">
        <Fields
          rows={[
            ["Vehicle", submission.vehicle],
            ...(hasEngine ? [["Engine", submission.engine] as [string, ReactNode]] : []),
            ...(hasTruckType ? [["Truck type", submission.truck_type] as [string, ReactNode]] : []),
            ["Service needed", submission.service],
          ]}
        />
      </Card>

      <MessageCard message={submission.message} />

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
            ["Received", formatReceived(receivedAt)],
          ]}
        />
      </Card>
    </LeadLayout>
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
