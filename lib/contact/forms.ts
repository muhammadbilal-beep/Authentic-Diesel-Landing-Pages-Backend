// One entry per landing page. The option lists must match the <option> text in
// that page's app/page.js; tests/forms-in-sync.test.ts fails when they drift.

const ENGINES = [
  "Ford Powerstroke",
  "Chevy / GMC Duramax",
  "Ram / Dodge Cummins",
  "Other diesel",
] as const;

const TRUCK_TYPES = [
  "Semi / tractor",
  "Box or straight truck",
  "Work or service truck",
  "Pickup",
  "Fleet (more than one truck)",
  "Other",
] as const;

export const SOURCE_IDS = ["ag1", "ag2", "ag3", "ag4"] as const;
export type SourceId = (typeof SOURCE_IDS)[number];

export interface FormDefinition {
  adGroup: string;
  domain: string;
  services: readonly string[];
  /** Set only when the form has this (required) field. */
  engines?: readonly string[];
  truckTypes?: readonly string[];
}

export const FORMS: Record<SourceId, FormDefinition> = {
  ag1: {
    adGroup: "Diesel Repair",
    domain: "dieselrepair.authenticdieselservice.com",
    services: [
      "Diesel Engine Repair",
      "Diesel Diagnostics / Check Engine Light",
      "Electrical Problem",
      "DPF / Regen Problem",
      "Transmission Service",
      "Preventive Maintenance / Oil Service",
      "Fleet Service",
      "Breakdown / Towed-In Truck",
      "Not Sure Yet",
    ],
  },
  ag2: {
    adGroup: "Truck Brands",
    domain: "dieseltrucks.authenticdieselservice.com",
    engines: ENGINES,
    services: [
      "Engine Repair / Head Gasket",
      "Fuel Pump (CP4) / Fuel System",
      "Injectors",
      "Turbo",
      "EGR / DPF / DEF Problem",
      "Check Engine Light / Limp Mode",
      "Transmission",
      "Not Sure Yet",
    ],
  },
  ag3: {
    adGroup: "Fuel & Turbo",
    domain: "fuelandturbo.authenticdieselservice.com",
    engines: ENGINES,
    services: [
      "Injectors",
      "CP4 / High-Pressure Fuel Pump",
      "Injection Pump",
      "Lift Pump / Fuel Filters",
      "Water or Bad Fuel",
      "Turbo",
      "Low Power / Boost Problem",
      "Not Sure Yet",
    ],
  },
  ag4: {
    adGroup: "Semi & Fleet",
    domain: "fleet.authenticdieselservice.com",
    truckTypes: TRUCK_TYPES,
    services: [
      "Engine Repair",
      "Diagnostics / Check Engine Light",
      "Derate / Limp Mode",
      "DPF, DEF or SCR Problem",
      "Electrical Problem",
      "Brakes & Suspension",
      "Preventive Maintenance",
      "Fleet Service",
      "Breakdown / Towed-In Truck",
      "Not Sure Yet",
    ],
  },
};

/** The main website's request form (src/lib/request-form.ts in that project). */
export const MAIN_SOURCE = "main";
export type LeadSource = SourceId | typeof MAIN_SOURCE;

export const MAIN_FORM = {
  name: "Main Website",
  domains: ["authenticdieselservice.com", "www.authenticdieselservice.com"],
  services: [
    "Light-Duty Diesel Repair",
    "Medium-Duty Diesel Repair",
    "Heavy-Duty Diesel Repair",
    "Diesel Diagnostics",
    "Electrical Diagnostics & Repair",
    "DPF System Services",
    "Forced Regeneration",
    "Emissions System (DEF / SCR / EGR)",
    "Transmission Services",
    "Preventive Maintenance",
    "Oil & Filter Services",
    "Fleet Maintenance",
    "Mobile Diesel Service",
    "Breakdown & Emergency Service",
    "Other",
  ],
  contactMethods: ["Phone", "Text", "Email"],
} as const;

function isSourceId(value: unknown): value is SourceId {
  return SOURCE_IDS.includes(value as SourceId);
}

/**
 * Works out which site a submission came from. A site's own domain always
 * wins, because the browser sets Origin and the page can't fake it. The `source` field decides for shared origins such as localhost.
 */
export function resolveSource(origin: string, claimed: unknown): LeadSource | null {
  const { hostname } = new URL(origin);
  if (MAIN_FORM.domains.some((domain) => domain === hostname)) return MAIN_SOURCE;
  const byDomain = SOURCE_IDS.find((id) => FORMS[id].domain === hostname);
  if (byDomain) return byDomain;
  return claimed === MAIN_SOURCE || isSourceId(claimed) ? claimed : null;
}
