import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const BUYFACTS_ROOT = path.resolve(__dirname, "..");

function read(relativePath: string) {
  return fs.readFileSync(path.join(BUYFACTS_ROOT, relativePath), "utf-8");
}

function normalize(content: string) {
  return content.replace(/\s+/g, " ");
}

test("Requested copy changes (founding offer, spelling, Research Libs, contact form, leadership)", async (t) => {
  const homeRaw = read("app/page.tsx");
  const cubiconRaw = read("app/cubicon/page.tsx");
  const resendRaw = read("lib/resend.ts");
  const home = normalize(homeRaw);
  const cubicon = normalize(cubiconRaw);
  const resend = normalize(resendRaw);

  await t.test("1. Refund guarantee and risk-free claims are gone; $100 taste test replaces them", () => {
    for (const [name, content] of [
      ["app/page.tsx", home],
      ["app/cubicon/page.tsx", cubicon],
      ["lib/resend.ts", resend],
    ] as const) {
      assert.ok(!content.includes("Risk-Free Taste Test"), `${name} must not say Risk-Free Taste Test`);
      assert.ok(!content.includes("100% Refund Guarantee"), `${name} must not say 100% Refund Guarantee`);
      assert.ok(!content.includes("fully refundable"), `${name} must not promise a refund`);
      assert.ok(
        !content.includes("refund if Cubicon does not detect"),
        `${name} must not tie a refund to bot detection`
      );
    }

    // Homepage founding-client banner carries the replacement offer
    assert.ok(
      home.includes("Try Cubicon in your own survey for a total of $100"),
      "Homepage founding-client offer must read 'Try Cubicon in your own survey for a total of $100'"
    );
    // Client confirmation email privilege list
    assert.ok(
      resend.includes("Taste Test:</strong> Try Cubicon in your own survey for a total of $100."),
      "Client confirmation email must offer the $100 taste test"
    );
    // Founding client requirements card
    assert.ok(
      cubicon.includes("Try Cubicon in your own survey for a total of $100"),
      "Cubicon requirements must offer the $100 taste test"
    );
  });

  await t.test("2. Cubicon spelling and 'Founding Client Requirements' heading", () => {
    assert.ok(!cubicon.includes("Cubitron"), "app/cubicon/page.tsx must not say Cubitron");
    assert.ok(!cubicon.includes("Cubriton"), "app/cubicon/page.tsx must not say Cubriton");
    assert.ok(
      cubicon.includes("see how Cubicon verifies that human respondents"),
      "Preview slide copy must name Cubicon"
    );
    assert.ok(
      cubicon.includes("users of Cubicon&apos;s revolutionary validation method"),
      "Invitation copy must name Cubicon"
    );
    assert.ok(
      cubicon.includes("Founding Client Requirements"),
      "Heading must read Founding Client Requirements"
    );
    assert.ok(
      !cubicon.includes("Foundation Client Requirements"),
      "Heading must no longer read Foundation Client Requirements"
    );
  });

  await t.test("3. Research Libs recall claim is sourced and the 50 percent goal is scoped to Research Libs", () => {
    assert.ok(!home.includes("twenty-fold"), "The twenty-fold claim must be removed");
    assert.ok(
      home.includes(
        "Readers tend to remember stories better than explanatory text, according to a meta-analysis by Raymond Mar and colleagues covering more than 33,000 participants."
      ),
      "Must carry the sourced story-recall statement"
    );
    assert.ok(
      home.includes("Research Libs gives marketers a way to tell the story behind their survey findings."),
      "Must explain what Research Libs does with the story"
    );
    assert.ok(
      home.includes(
        "Research Libs is designed to reduce the time marketers spend creating educational content from survey findings by up to 50 percent."
      ),
      "Must scope the 50 percent goal to Research Libs content creation"
    );
    assert.ok(
      home.includes("Basis for the design goal: BuyFacts Prospective Client Interviews, 2026."),
      "Must cite the basis for the design goal"
    );
    assert.ok(
      home.includes("Saving that time matters because"),
      "Must use 'Saving that time matters because'"
    );
    assert.ok(!home.includes("That time savings matter"), "Legacy phrasing must be gone");
    assert.ok(!home.includes("at least 50 percent"), "The old 'at least 50 percent' claim must be gone");
  });

  await t.test("4. Contact form offers Story-based Surveys and the inquiry carries it to the staff email", () => {
    assert.ok(
      homeRaw.includes('<option value="Story-based Surveys">'),
      "Area of Interest menu must include a Story-based Surveys option"
    );
    // Server accepts any interest string, persists it, and the verified inquiry
    // email prints it as the Area of Interest and in the subject line.
    assert.ok(
      resend.includes('subject: `[Verified Inquiry] ${data.interest || "General Inquiry"} from ${data.name}`'),
      "Verified inquiry subject must include the selected area of interest"
    );
    assert.ok(
      resend.includes('Area of Interest:</strong> ${escapeHtml(data.interest || "General Inquiry")}'),
      "Verified inquiry email must print the selected area of interest"
    );
  });

  await t.test("5. Leadership name and About wording", () => {
    assert.ok(
      homeRaw.includes('alt="Gunduspa Kumar"'),
      "Image description must read Gunduspa Kumar"
    );
    assert.ok(
      homeRaw.includes("<h3 className={styles.memberName}>Gunduspa Kumar</h3>"),
      "Heading must read Gunduspa Kumar"
    );
    assert.ok(
      home.includes("Gunduspa translates raw data patterns into predictive models."),
      "Biography must read Gunduspa Kumar"
    );
    assert.ok(!home.includes("Guduspa Kumar"), "Misspelled Guduspa Kumar must be gone");
  });
});
