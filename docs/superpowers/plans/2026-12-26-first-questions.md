# First questions: plan

**Goal:** ask how a person eats before any dish is shown, and keep to it everywhere.
**Spec:** [design](../specs/2026-12-26-first-questions-design.md)
**Architecture:** `packages/domain/diet.ts` holds the rule. `Kitchen.cards` and `comingSoon()` give out only what suits. The server filters the same way for a plan and a week. The questions are a full-screen dialog under the welcome.

## Review focus

- An offline start, before the list of coming dishes has arrived: the questions still work, without photographs.
- A saved or half-cooked meat dish after switching to vegetarian: nothing is lost, and cooking goes on.
- iCloud must not read a hidden dish as "no longer saved".
- An older app that sends no `diet`: the server treats it as "anything".
- 320 px wide, large text, right-to-left.

## Tasks

- [x] **1. The rule.** `suits(ingredients, diet, {halal, allergens})`, `DIETS`, `Diet`. Unit test: which of the recipes suit each diet, and an unknown ingredient suits neither.
- [x] **2. Facts of coming dishes.** `content/menu/diet.json`: `{ [id]: { vegetarian, halal, contains } }`, with `null` for unsure. `tools/menu.ts` validates it and packs `suits` and `contains`. Unit test: no dish whose `main` names a meat or seafood is vegetarian, none with pork is halal, and none is missing.
- [x] **3. What is kept.** `apps/mobile/diet/choice.ts`: `readDiet()`, `keepDiet()`, `forgetDiet()`, `asked()`. Key `kucino-diet`. Unit test for damaged values.
- [x] **4. One gate.** `Kitchen.cards` filtered, `Kitchen.every` for cooking and iCloud. `comingSoon()` filtered. Address of a hidden dish. No pork in the choice of meats.
- [x] **5. Server.** Optional `diet` in both requests, applied beside the allergies.
- [x] **6. Warning signs** on cards, and chosen countries first.
- [x] **7. The screens** and the row in Settings.
- [x] **8. Browser tests**, 71 languages, notes for review, pictures for the owner.
