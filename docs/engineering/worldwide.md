# Worldwide welcome and market review

## Scope and handoff

On 21 December 2026 UTC the owner requested a worldwide welcome, expressly including France, with particular care for Italian culinary traditions. Codex (GPT-6, sessions task) owns this policy, its tests and this review guide. The lead session owns integration. Independent review, human legal judgment and release authorization remain outstanding.

This work starts on `feature/immersive-recipes` from `e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2`. The architecture PR #1 baseline had no market policy. No scoped overrides were present. External release triggers remain unknown. Changes are limited to `packages/domain/availability.ts`, `tests/unit/availability.test.ts` and this record. There are no production, store, catalog, website, telemetry or location changes in this task.

The order is to check official texts, test worldwide access and release safeguards with synthetic evidence, then implement the local policy and rerun checks. Risks include accidental exclusion, treating language or cuisine as nationality, mistaking a documentation checklist for legal approval, and relying on stale or out-of-scope reviews.

## Who can use the demo

Everyone is welcome, including people in France, Italy, the Philippines and countries or territories with no dedicated examples below. The local demo has no country selector or visitor eligibility test in this policy. It requires no GPS, IP geolocation, SIM, flag, address or device-region lookup. Keep language and measurement choices independent of access. (Outside this policy, the app asks which countries' food a person likes, and the planner sends the country the device is set to. Neither limits who gets in.) A cuisine, a language, a name or a chosen unit says nothing reliable about a visitor's nationality, faith, ethnicity, dietary needs or cooking skill.

`demoAvailability` is a frozen declaration. It never varies by visitor. It describes the intended local experience and makes no promise about storefront coverage, translations or distribution. The [recipe adaptations](../../content/recipes/README.md) include English, Filipino and Italian texts. Localized marketing, safety, privacy and legal copy still need qualified review. Access controls for private sessions and content rights remain in force.

## Reviewing a candidate

[The policy module](../../packages/domain/availability.ts) exposes `reviewMarket(target, evidence, nowMs)`. This is a local check of evidence references. It never queries a visitor, loads a store account, changes territory settings or authorizes a release. No actual market has been cleared.

1. A release manager identifies a single proposed market and channel. Use the [UN Statistics Division country and area table](https://unstats.un.org/unsd/methodology/m49/overview/) as a reference for alpha-2 codes. The tool validates the code format. Local counsel must confirm its legal and territorial scope, including any separately governed territories, and verify the storefront mapping. The three named supplements are examples. Every other market still requires all general checks.
2. Bind the review to the SHA-256 of the exact release bundle, including a manifest of every recipe version, translation, asset, SDK and applicable document. Supply every edition as `id@version`. New content, code, store metadata or a changed feature requires a fresh assessment of the affected candidate. Verify the manifest against the actual build outside this tool.
3. Retain signed decisions privately, including reviewer qualifications, jurisdiction, applicability analysis, legal basis, sources and effective dates, tested behavior, approved copy, restrictions, exceptions and review or revocation dates. For an inapplicable provision, record the qualified reviewer's rationale. Do not skip the area. Use one current record per required area and edition where applicable.
4. Supply only the market, channel, build hash, area, optional edition, decision, evidence digest, opaque UUID of the human sign-off and review/expiry times in UTC milliseconds. Resolve the sign-off and verify its signer, scope, current status and underlying evidence outside this repository. Never enter a name, customer record, precise location, allergy profile, credential or signed document in the tool.
5. Missing, duplicate, withdrawn, premature, expired or mismatched references block the checklist. Bad target inputs fail closed. Even complete references return `awaiting-human-review` and `productionEnabled` stays false. A checklist cannot authenticate approvals or establish compliance. Require independent review, qualified human approval for each market and separate explicit owner authorization before any external action.

From the repository root, inspect a synthetic example entirely offline. The absent evidence leaves this example blocked.

```sh
node --input-type=module <<'JS'
import { reviewMarket } from './packages/domain/availability.ts'
console.log(reviewMarket({
  market: 'FR',
  channel: 'web',
  buildSha256: 'a'.repeat(64),
  editions: ['sample@edition.1'],
}))
JS
```

## Evidence for every market

Each area below needs a qualified reviewer. The checks are project safeguards. Legal applicability depends on the operator, audience, service, territory and current law.

| Area | Required evidence |
| --- | --- |
| Local and cross-border law | Counsel's assessment of the entity, actual offering, intended audience, applicable jurisdictions, minors, consumer rights, disclosures, sanctions, distribution restrictions, complaint channels and remedies. Reassess commerce, rewards, advertising, health claims, automation and user content before enabling them. |
| Privacy and security | Data inventory covering local storage, session IDs, logs, narration, backups, SDKs and transfers. Document necessity, legal basis, separate consent where required, retention, rights, deletion, incident response, access controls and tests. Check whether any allergy, medical or religious information would be sensitive. Avoid collecting it for this demo. |
| Language and accessibility | Human review of local terminology, spelling, units, decimal conventions, prices if introduced, safety instructions and legal notices. Test screen readers, keyboard, captions, text scaling, bidirectional scripts, low motion, offline text and a complete alternative to 3D. Track [WCAG 2.2](https://www.w3.org/TR/WCAG22/) as an engineering target and separately assess applicable accessibility law. |
| Distribution | Review the exact release channel, local rules, store listing or website disclosures, age rating, third-party code, support route and country settings. Store support and access to a web service are separate decisions. |
| Each recipe edition | Provide independent culinary provenance, content rights and food-safety records. The reviewer must examine text, model, ingredient quantities, order, substitutions, narration and translations together. Cover all represented communities regardless of the market chosen for distribution. |

### Respectful culinary review

For each dish, record the source edition, language, credited contributor or community, regional context where evidenced, alternative names, variant and every adaptation. Preserve native names and diacritics. Show substitutions and adaptations plainly. Avoid ranking communities, accents used as jokes, caricatures, flags as language labels and claims of singular authenticity or endorsement. Include a way to report inaccurate attribution or harmful representation. Pause affected content for unresolved rights or safety issues.

For Italian cooking, the [Italian National Commission for UNESCO, 12 December 2025](https://www.unesco.it/it/iniziative-dellunesco/patrimonio-culturale-immateriale/la-cucina-italiana-tra-sostenibilita-e-diversita-bioculturale/) describes variation over time and geography, domestic transmission and cultural exchange. Ask a practitioner familiar with the specific tradition and an Italian-language editor to check the name, technique, ingredients, serving context and visual depiction. For example, a changed sauce should identify the documented version and describe the change. A single household recipe cannot speak for all of Italy. UNESCO recognition provides no app endorsement, recipe certification or permission to use a logo.

Apply the same care to French, Filipino, diasporic, regional and mixed traditions. Leave disputed origins open and record competing accounts. Follow community protocols and seek permission before depicting restricted, sacred or community-specific material. The [WIPO overview of traditional cultural expressions](https://www.wipo.int/en/web/traditional-knowledge/traditional-cultural-expressions/index) explains why cultural context and local protections deserve separate review.

## Official sources and applicability

All linked external sources here were consulted on **21 December 2026 UTC**. Any additional dates identify the publication or instrument. These are selected starting points. Verify current consolidated law, implementing rules, enforcement guidance and store terms again with qualified local reviewers at release.

### European Union, including France and Italy

- Read the [GDPR text published by CNIL](https://www.cnil.fr/fr/reglement-europeen-protection-donnees) and [Your Europe guidance](https://europa.eu/youreurope/business/governance-and-sustainability/digital-and-data-compliance/data-protection-gdpr/index_en.htm). Assess establishment, offering services to people in the Union or monitoring their behavior under Article 3. Review minimization, legal basis, children, special categories, transparency, rights, design, processors, security, impact assessments and transfers under Articles 5–9, 12–22, 25, 28, 32, 35 and Chapter V. Assess device storage under the relevant national rules too.
- The Commission's [geo-blocking overview](https://digital-strategy.ec.europa.eu/en/policies/geoblocking) addresses Regulation 2018/302. Assess scope, exceptions and any legal reason for restrictions or redirection before cross-border trading. The [European Accessibility Act overview](https://commission.europa.eu/strategy-and-policy/policies/justice-and-fundamental-rights/disability/european-accessibility-act-eaa_en) includes e-commerce among covered services. Check national implementation and exemptions for the actual offering.
- The Commission explains [Regulation 1169/2011](https://food.ec.europa.eu/food-safety/labelling-and-nutrition/food-information-consumers-legislation_en) and [distance selling](https://food.ec.europa.eu/food-safety/labelling-and-nutrition/food-information-consumers-legislation/distance-selling_en). Determine whether Kucino or a partner acts as a food business operator. If food sales are introduced, review ingredients, allergens, mandatory information before purchase and at delivery, and country-specific rules for non-prepacked food. A recipe caution does not fulfill a seller's disclosure duties.
- Check protected names, specifications, ingredient references and marks under the [Commission's quality schemes guidance](https://agriculture.ec.europa.eu/farming/geographical-indications-and-quality-schemes/geographical-indications-and-quality-schemes-explained_en), including Regulation 2024/1143. Verify any PDO, PGI or traditional speciality claim in the relevant registers. Avoid suggesting a substituted ingredient holds a protected designation.

**France.** The [DGCCRF guidance of 12 October 2020](https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/lemploi-de-la-langue-francaise) discusses the French language law of 4 August 1994. Review French offers, advertising, consumer information and safe-use instructions where applicable. Preserve original culinary names with clear explanations. [CNIL's tracker guidance](https://www.cnil.fr/fr/cookies-et-autres-traceurs/que-dit-la-loi) covers Article 82, websites and apps. Classify each storage operation, document any strictly necessary exception and provide prior consent and easy withdrawal where required.

**Italy.** [Consumer Code Article 9](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-09-06;206~art9) addresses Italian-language consumer information, visibility, legibility and common foreign expressions. Review the exact information covered, including instructions and safety copy. Apply the [Garante's guidance of 10 June 2021](https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/9677876) when assessing technical storage, profiling and other tracking. Test the user choice before adding nonessential tracking.

### Philippines

The National Privacy Commission publishes the [Data Privacy Act, RA 10173](https://privacy.gov.ph/data-privacy-act/). Assess scope and extraterritorial application, lawful and sensitive processing, rights, security and accountability under sections 4, 6, 11–13, 16 and 20–21. Review current implementing rules and NPC issuances. The [Food Safety Act, RA 10611](https://www.officialgazette.gov.ph/2013/08/23/republic-act-no-10611/) addresses food business activities and safety information. Review the operator's role under sections 4–5 and current implementing rules before any food supply, preparation or sale. The [Intellectual Property Code, RA 8293](https://www.officialgazette.gov.ph/1997/06/06/republic-act-no-8293/) distinguishes original works, adaptations and unprotected subject matter in sections 172–175. Check subsequent amendments and local rights.

### International safety, rights and distribution

- The [WHO Five Keys to Safer Food, 15 May 2006](https://www.who.int/publications/i/item/9789241594639) provides general hygiene guidance. Have a food-safety professional verify local temperatures, holding, storage, cross-contact, ingredients, allergen terminology and instructions for the specific dish. Unspecified amounts remain unknown. Timers cannot prove doneness. Do not promise allergy safety, medical benefits or universally safe adaptations.
- [WIPO's copyright FAQ](https://www.wipo.int/en/web/copyright/faq-copyright) distinguishes protected expression from ideas and methods and stresses territorial law. Check rights for text, translations, narration, photographs, textures, models, names and marks independently. For the Wikibooks adaptations follow [Wikimedia reuse terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) and [CC BY-SA 4.0 sections 2–3](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en). Preserve attribution, source history, license, modifications and applicable ShareAlike terms. Check downstream restrictions and third-party exceptions.
- For iOS, review [Apple's App Review Guidelines, updated 16 October 2026](https://developer.apple.com/app-store/review/guidelines/) including 1.1, 5.1 and 5.2, [privacy details](https://developer.apple.com/app-store/app-privacy-details/) and [availability](https://developer.apple.com/help/app-store-connect/manage-your-apps-availability/manage-availability-for-your-app-on-the-app-store/). Confirm respectful content, rights, in-app and metadata privacy disclosures, SDK practices, permission necessity and in-app account deletion where account creation is supported.
- For Android, review [Google Play User Data](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en) and [distribution settings](https://support.google.com/googleplay/android-developer/answer/7550024?hl=en). Verify the privacy policy, Data safety disclosures, SDK behavior, prominent disclosures and consent where required. Apps supporting in-app account creation need a discoverable deletion request path inside and outside the app. Review current audience, content, health, billing and child-safety policies as features change.

## Outstanding decisions

No counsel, local language specialist, community practitioner, rights holder, food-safety specialist or store has approved this release through this work. Direct EUR-Lex and Légifrance text retrieval was unavailable during this check. The European Commission, CNIL and DGCCRF guidance above informed the review. Confirm effective national and EU texts independently. Other jurisdictions require their own first-party sources and qualified assessments. Storefront activation, legal publication, production data, account deletion guarantees, deployment and launch remain outside this task.

## Development verification

On 21 December 2026 UTC, `node --test --test-isolation=none tests/unit/availability.test.ts` passed seven synthetic tests. `npm run typecheck` and `node_modules/.bin/biome check packages/domain/availability.ts tests/unit/availability.test.ts` passed on the working tree. The offline example returned 11 outstanding checks and no production permission. Tests include France, Italy, the Philippines and five additional markets. They cover channel and build scope, per-edition review, missing, expired, duplicate, withdrawn and malformed records, and the separation of the local welcome from release decisions.
