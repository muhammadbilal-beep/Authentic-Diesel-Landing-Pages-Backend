import { Link } from "react-email";
import type { MainSiteSubmission } from "@/lib/contact/schema";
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

// A service request from the main website's form.

interface MainSiteLeadProps {
  domain: string;
  submission: MainSiteSubmission;
  submissionId: string;
  receivedAt: Date;
}

// UTC, because the customer picked a calendar day and not a moment in time.
const dayFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });

export function MainSiteLead({ domain, submission, submissionId, receivedAt }: MainSiteLeadProps) {
  return (
    <LeadLayout
      name={submission.name}
      shortName={submission.name}
      phone={submission.phone}
      email={submission.email}
      service={submission.service}
      subtitle="New service request from the main website"
      submissionId={submissionId}
    >
      <Card title="Contact">
        <Fields
          rows={[
            ["Name", submission.name],
            ["Phone", <PhoneLink key="phone" phone={submission.phone} />],
            ["Email", <EmailLink key="email" email={submission.email} />],
            ["Prefers contact by", submission.contact],
          ]}
        />
      </Card>

      <Card title="Vehicle and service">
        <Fields
          rows={[
            ["Vehicle / equipment", submission.vehicle],
            ["Year / make / model", submission.ymm],
            ["Service needed", submission.service],
            ["Preferred date", submission.date && dayFormat.format(new Date(submission.date))],
          ]}
        />
      </Card>

      <MessageCard message={submission.description} />

      <Card title="Where it came from">
        <Fields
          rows={[
            [
              "Website",
              <Link key="domain" href={`https://${domain}`} style={styles.link}>
                {domain}
              </Link>,
            ],
            ["Received", formatReceived(receivedAt)],
          ]}
        />
      </Card>
    </LeadLayout>
  );
}

MainSiteLead.PreviewProps = {
  domain: "authenticdieselservice.com",
  submission: {
    name: "Jordan Sample",
    phone: "(850) 555-0100",
    email: "jordan@example.com",
    vehicle: "Pickup",
    ymm: "2017 Ford F-250 6.7L",
    service: "Diesel Diagnostics",
    description: "Check engine light is on.\nStarted last week.",
    date: "2026-01-20",
    contact: "Text",
  },
  submissionId: "00000000-0000-4000-8000-000000000000",
  receivedAt: new Date("2026-01-15T15:30:00Z"),
} satisfies MainSiteLeadProps;

export default MainSiteLead;
