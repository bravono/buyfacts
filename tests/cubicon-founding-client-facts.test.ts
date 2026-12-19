import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const BUYFACTS_ROOT = path.resolve(__dirname, "..");

test("Cubicon Founding Client Facts & Sections Verification Suite", async (t) => {
  const cubiconPagePath = path.join(BUYFACTS_ROOT, "app", "cubicon", "page.tsx");

  assert.ok(fs.existsSync(cubiconPagePath), "app/cubicon/page.tsx must exist");
  const rawContent = fs.readFileSync(cubiconPagePath, "utf-8");
  // Normalize whitespace for text comparison across multiline JSX blocks
  const normalizedContent = rawContent.replace(/\s+/g, " ");

  await t.test("1. CUBICON FOUNDING CLIENT INVITATION Section Presence & Copy", () => {
    // Section anchor and title
    assert.ok(
      rawContent.includes('id="founding-client-invitation"'),
      "Must have section id='founding-client-invitation'"
    );
    assert.ok(
      normalizedContent.includes("Cubicon Founding Client Invitation"),
      "Must include 'Cubicon Founding Client Invitation' title"
    );

    // Subtitle copy
    assert.ok(
      normalizedContent.includes(
        "Become a Founding client and experience the future of survey participant validation."
      ),
      "Must include exact invitation subtitle"
    );

    // Body copy with invitation details
    assert.ok(
      normalizedContent.includes("BuyFacts is inviting qualified organizations to become the first users of") &&
         normalizedContent.includes("Cubicon") &&
        normalizedContent.includes("revolutionary validation method, designed to ensure genuine human survey participation prior to pending commercial launch."),
      "Must include exact body copy for founding client invitation"
    );

    // Apply Now button linking to form on the same page
    assert.ok(
      rawContent.includes('id="invitation-apply-now-btn"'),
      "Exclusive invitation section must include 'invitation-apply-now-btn'"
    );
    assert.ok(
      rawContent.includes('href="#founding-client"'),
      "Apply now button must link to #founding-client anchor"
    );
    assert.ok(
      normalizedContent.includes("Apply Now"),
      "Must display 'Apply Now' button text"
    );

    // Founding Client Benefits button linking to benefits section on the same page
    assert.ok(
      rawContent.includes('id="invitation-benefits-btn"'),
      "Exclusive invitation section must include 'invitation-benefits-btn'"
    );
    assert.ok(
      rawContent.includes('href="#founding-client-benefits"'),
      "Benefits button must link to #founding-client-benefits anchor"
    );
    assert.ok(
      normalizedContent.includes("Founding Client Benefits"),
      "Must display 'Founding Client Benefits' button text"
    );
  });

  await t.test("2. WHY WE CREATED CUBICON Section Copy Verification", () => {
    assert.ok(
      normalizedContent.includes("Why We Created Cubicon"),
      "Must include 'Why We Created Cubicon' heading"
    );

    // Section rationale description
    assert.ok(
      normalizedContent.includes(
        "Organizations are placing increasing reliance on online research. Before people can place confidence in what people say, there must be confidence that people, rather than automated bots are the participants."
      ),
      "Must contain updated rationale statement"
    );

    // Visual validation methods card copy
    assert.ok(
      normalizedContent.includes(
        "Cubicon improves human survey participation through visual validation methods that automated bots are incapable evaluating."
      ),
      "Must contain exact visual validation statement"
    );

    // Real data from real people
    assert.ok(
      normalizedContent.includes("Real data from real people"),
      "Must contain 'Real data from real people'"
    );
  });

  await t.test("3. FOUNDING CLIENT BENEFITS Section Copy Verification", () => {
    assert.ok(
      rawContent.includes('id="founding-client-benefits"'),
      "Benefits section id must exist"
    );
    assert.ok(
      normalizedContent.includes("Founding Client Benefits"),
      "Must include 'Founding Client Benefits' heading"
    );

    // Benefit 1: Founding Client per-touch rate (replaces the old 30% wholesale claim)
    assert.ok(
      normalizedContent.includes(
        "your starting rate for future Cubicon projects is $0.005 per touch (half a cent)"
      ),
      "Must include Benefit 1: $0.005 per-touch Founding Client rate"
    );
    assert.ok(
      !/wholesale/i.test(normalizedContent),
      "Must not promise wholesale pricing (conflicts with the per-touch rate)"
    );

    // Benefit 2: Taste Test
    assert.ok(
      normalizedContent.includes(
        "A taste test including one use with an upcoming survey or online activity allowing you to evaluate Cubicon under real world conditions using your own project"
      ),
      "Must include Benefit 2: Taste test evaluation"
    );

    // Benefit 3: Referral Bonus
    assert.ok(
      normalizedContent.includes(
        "One additional free survey validation test for introducing a new corporate client to Cubicon after a paid survey validation."
      ),
      "Must include Benefit 3: Additional survey validation test referral bonus"
    );

    // Benefit 4: Priority Access
    assert.ok(
      normalizedContent.includes(
        "Priority access to future Cubicon enhancements and other BuyFacts innovations"
      ),
      "Must include Benefit 4: Priority access to innovations"
    );
  });

  await t.test("4. FOUNDING CLIENT REQUIREMENTS Section Copy Verification", () => {
    assert.ok(
      normalizedContent.includes("Founding Client Requirements"),
      "Must include 'Founding Client Requirements' heading"
    );

    // Requirement 1: US Headquarter B-2-B Organization
    assert.ok(
      normalizedContent.includes("Registration to US headquarter B-2-B organization"),
      "Must include Requirement 1: US headquarter B-2-B organization"
    );

    // Requirement 2: $100 taste test, payable in advance and nonrefundable
    assert.ok(
      normalizedContent.includes(
        "The $100 fee is payable in advance and is nonrefundable."
      ),
      "Must include Requirement 2: $100 fee is payable in advance and nonrefundable"
    );
    assert.ok(
      !normalizedContent.includes("fully refundable") &&
        !normalizedContent.includes("Refund Guarantee"),
      "Must not promise a refund"
    );
    assert.ok(
      !normalizedContent.includes("Cubitron") &&
        !normalizedContent.includes("Cubriton"),
      "Misspellings Cubitron/Cubriton must be removed"
    );

    // Requirement 3: 60-day start requirement
    assert.ok(
      normalizedContent.includes("Your project must begin within 60 days of purchase."),
      "Must include Requirement 3: 60-day start requirement"
    );
  });

  await t.test("4b. Homepage Founding Client banner uses Robert's verbatim copy", () => {
    const homeContent = fs
      .readFileSync(path.join(BUYFACTS_ROOT, "app", "page.tsx"), "utf-8")
      .replace(/\s+/g, " ");
    for (const line of [
      "Become one of twelve Cubicon™ Founding Clients",
      "Before you can feel confident in what survey participants tell you, you want to feel confident about who took part. Cubicon uses short visual puzzles designed to be straightforward for people and difficult for automated systems.",
      "BuyFacts® is inviting twelve U.S.-headquartered B2B organizations to try Cubicon on an upcoming survey or online activity. For a total of $100, you can evaluate it on your own project. Afterward, you’ll receive a one-page summary showing how many validation attempts were made, how many were completed successfully, and what BuyFacts recommends for future use.",
      "The $100 fee is payable in advance and is nonrefundable. Your project must begin within 60 days of purchase.",
      "Your Price for Future Cubicon Projects",
      "As a registered Founding Client, your starting rate for future Cubicon projects is $0.005 per touch (half a cent). Each attempt to complete a Cubicon puzzle counts as one touch, whether it succeeds or fails. If a participant tries twice, that counts as two touches.",
      "Your per-touch rate may increase by no more than 10% over the previous year’s rate. This pricing benefit stays with you if you change employers and cannot be transferred to another person.",
    ]) {
      assert.ok(homeContent.includes(line), `Homepage must include: ${line.slice(0, 60)}...`);
    }
    for (const banned of ["30% Wholesale Discount", "Risk-Free Taste Test", "100% Refund Guarantee"]) {
      assert.ok(!homeContent.includes(banned), `Homepage must not include '${banned}'`);
    }
  });

  await t.test("5. Navigation Anchors and Target IDs Consistency", () => {
    // Verify required navigation targets are intact
    assert.ok(rawContent.includes('id="founding-client"'), "id='founding-client' intact");
    assert.ok(rawContent.includes('id="founding-client-form"'), "id='founding-client-form' intact");
    assert.ok(rawContent.includes('id="register-form"'), "id='register-form' intact");
    assert.ok(rawContent.includes('id="cubicon-registration-form"'), "id='cubicon-registration-form' intact");
  });

  await t.test("6. Zero-Emoji Compliance across Modified and Test Files", () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

    const filesToCheck = [
      cubiconPagePath,
      path.join(BUYFACTS_ROOT, "tests", "cubicon-founding-client-facts.test.ts"),
    ];

    for (const filePath of filesToCheck) {
      const content = fs.readFileSync(filePath, "utf-8");
      assert.equal(
        content.match(emojiRegex),
        null,
        `File ${path.basename(filePath)} must not contain emojis`
      );
    }
  });
});
