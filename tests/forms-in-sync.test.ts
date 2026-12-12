// Compares lib/contact/forms.ts with the real forms. An option that is changed
// on a landing page but not here would make the backend reject real leads.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FORMS, MAIN_FORM, SOURCE_IDS } from "@/lib/contact/forms";

const FOLDERS = {
  ag1: "ag1-diesel-repair",
  ag2: "ag2-truck-brands",
  ag3: "ag3-fuel-turbo",
  ag4: "ag4-fleet-semi",
};

function optionsOf(form: string, name: string): string[] | undefined {
  const select = form.match(new RegExp(`<select name="${name}"[\\s\\S]*?</select>`))?.[0];
  if (!select) return undefined;
  return [...select.matchAll(/<option>([^<]+)<\/option>/g)].map((match) =>
    match[1].replaceAll("&amp;", "&"),
  );
}

describe("backend options match the main website", () => {
  const component = join(
    import.meta.dir,
    "../../authentic-diesel-main-website/src/components/RequestServiceForm.tsx",
  );

  test.skipIf(!existsSync(component))("main", () => {
    const form = readFileSync(component, "utf8");
    const listOf = (name: string) =>
      [...form.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\]`))![1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(listOf("SERVICE_OPTIONS")).toEqual([...MAIN_FORM.services]);
    expect(listOf("CONTACT_METHODS")).toEqual([...MAIN_FORM.contactMethods]);

    const names = [...form.matchAll(/<(?:input|select|textarea)\b[^>]*?\sname="(\w+)"/g)].map((m) => m[1]);
    expect(names.sort()).toEqual(
      ["name", "phone", "email", "vehicle", "ymm", "service", "description", "date", "contact", "website"].sort(),
    );
  });
});

describe("backend options match the landing pages", () => {
  for (const source of SOURCE_IDS) {
    const page = join(import.meta.dir, "../..", FOLDERS[source], "app/page.js");

    // The landing pages aren't there when the backend is checked out alone.
    test.skipIf(!existsSync(page))(source, () => {
      const form = readFileSync(page, "utf8").match(/<QuoteForm[\s\S]*?<\/QuoteForm>/)![0];
      const { services, engines, truckTypes } = FORMS[source];

      const config = readFileSync(join(page, "../config.js"), "utf8");
      expect(config).toContain(`SOURCE = '${source}'`);

      expect(optionsOf(form, "service")).toEqual([...services]);
      expect(optionsOf(form, "engine")).toEqual(engines && [...engines]);
      expect(optionsOf(form, "truck_type")).toEqual(truckTypes && [...truckTypes]);

      const names = [...form.matchAll(/<(?:input|select|textarea) name="(\w+)"/g)].map((m) => m[1]);
      expect(names.filter((name) => name !== "website" && name !== "source").sort()).toEqual(
        [
          "first_name",
          "last_name",
          "phone",
          "email",
          "vehicle",
          "service",
          "message",
          ...(engines ? ["engine"] : []),
          ...(truckTypes ? ["truck_type"] : []),
        ].sort(),
      );
    });
  }
});
