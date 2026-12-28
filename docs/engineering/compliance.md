# Rules and Kucino: what is met, what is missing, who does it

Written on 26 December 2026. Corrected on 27 December against commit `4384f18`, after another assistant checked it. **This is not legal advice.** It was written by a coding assistant, not by a lawyer, a doctor, a food safety expert or a religious authority, and none of them has read it. "Met" means only that the file named beside it does what the rule seems to ask. Nothing here is an approval. A rule marked "from a search extract, not read" comes from a page we could not open. Someone must open it before relying on it.

How Kucino holds up against Apple's and Google's design and store rules is in [platform-checklist.md](platform-checklist.md). This page adds food, privacy, AI labels and rights. The market review before a launch is in [worldwide.md](worldwide.md).

## Do these first

"Now" means it already matters, because anyone can open the web copy at kucino.nasrinai.com. Whether that copy already runs this version was not checked.

| | What | Why | Who | When |
| --- | --- | --- | --- | --- |
| 1 | **Have the new allergy facts checked.** Sesame, celery, mustard, lupin and sulphites were added on 27 December 2026, and "wheat" is now "gluten (wheat, rye, barley)". | The facts come from reading recipes and from estimates. | A food expert, with Codex | Now |
| 2 | **Have a food expert read the allergen lists.** | They now follow the written ingredients, but no expert has read them. | Owner finds one | Now, the 200 book recipes are in the app |
| 3 | **Check "vegetarian" on dishes with hard cheese.** | Parmesan is made with calf rennet (from a search extract, not read). [Nine dishes](#vegetarian-and-halal) marked vegetarian use it or a cheese like it. | Owner decides, code changes | Now |
| 4 | **Have a lawyer read the privacy policy and the terms, then put them on the live site.** | The texts are written and built ([docs/legal](../legal/README.md)): a policy, terms, an erase page and help, with two contact addresses. No lawyer has read them, and they are not on the live site yet. Apple requires the policy. So does Google (from a search extract, not read). | Owner says yes, lawyer reads, Codex publishes | Now for the web copy, required for the stores |
| 5 | **Decide on the halal mark.** | On a card it says only "HALAL", which can be read as a certificate. | Owner, with a halal authority | Now |
| 6 | **Confirm your rights** to the logo, the four tab icons, the halal mark, the pictures, the recipe book and the voice. | We have no proof of any of them. The halal mark's maker is unknown. | Owner | Before a store, the book now |
| 7 | **Ask a lawyer about the chefs' faces and names.** | A photo licence does not cover the person in it. | Lawyer | Before a store |
| 8 | **Try the iPhone backup on a real phone.** | The code now keeps the answers out of it. Nobody has seen it work. | Codex | Before a store |
| 9 | **Let people erase their answers without internet.** | "Erase my data" stops when offline, and the allergies stay. The new settings pages (branch `work/ux`) clear the device at once and tell the server later, and the legal texts already say so: they must be merged together. | Code | Soon |
| 10 | **Label AI pictures on cards, the first questions and the top of a dish page.** | They carry no label there. | Code, lawyer for the EU | Soon |
| 11 | **Have people read the allergy, safety and privacy words** in the 71 machine-translated languages. | No native speaker has read them. | Owner finds readers | Before a store |

**Fixed since the first version:**

- "Erase my data" left the cooking history on the server. It now removes everything held for the person, except cooking tied to the pantry record, which is built never to be deleted. Notes go even there. No screen uses that record yet (`apps/api/store.ts`). The web copy may run on more than one server, and erasing reaches only the one that answers. The others forget at a restart.
- The iPhone's own backup could have copied allergies and diet to iCloud. The app now marks that folder as not to be backed up (`apps/native/ios/App.swift`). **Not tried on a phone.**
- Nine book recipes held an allergen our list left out. All nine lists were corrected (`content/menu/diet.json`).
- The first questions, the plan page and Settings now say where the answers go. The welcome says its voice and pictures are AI.
- **28 December:** there was no privacy policy, no terms, no page on erasing, no help with a contact address and no licences page. All five now exist as pages of the app (`#/legal/privacy`, `#/legal/terms`, `#/legal/delete`, `#/legal/licences`, `#/help`) and four of them as public pages in the web build (`/privacy`, `/terms`, `/delete-data`, `/support`). Each sentence of the policy is set against the code in [docs/legal/README.md](../legal/README.md). **No lawyer has read them, and nothing was put on the live site.**
- **28 December:** the video part of a dish now says "YouTube gets your internet address." before play is pressed (`apps/mobile/videos/player.ts`).

## What Kucino keeps, and where

Read from the code, not measured on a phone or at the web host.

| What | Where | Until | Seen in |
| --- | --- | --- | --- |
| **Allergies, foods left out, favourites** | This device, `kucino-food` | Erased | `apps/mobile/plan/wish.ts` |
| **How you eat (vegetarian, halal), countries** | This device, `kucino-diet` | Erased | `apps/mobile/diet/choice.ts` |
| Chosen meat, budget, household, weekly planner | This device, `kucino-ui-meat`, `kucino-plan`, `kucino-week` | Erased | `apps/mobile/meats/choice.ts`, `week/store.ts` |
| Yes or no to the AI reader | This device, `kucino-plan-reader` | Withdrawn or erased | `apps/mobile/plan/wish.ts` |
| Language, colours and other looks | This device, other `kucino-` keys | Cleared in the browser | `apps/mobile/settings/look.ts` |
| **Your last plan and week, with allergies and diet**, and recipes for offline use | This device, encrypted | Used offline for 24 hours. Not deleted then: it stays until erased or replaced | `apps/mobile/data.ts`, `apps/mobile/offline/` |
| Hearts, cooking and history | Our server, under a random number | Erased. The web copy also forgets at a restart | `db/migrations/`, `apps/api/hosted/index.ts` |
| A cookie that holds that random number | This browser | 7 days | `apps/api/http.ts` |
| Looks and saved recipes only | The person's own iCloud, iPhone app only | Saved recipes: erased. Looks stay | `apps/mobile/shell/cloud.ts`, `apps/native/ios/CloudOrder.swift` |

**Kucino's own iCloud copy holds no planner, allergies, diet or meat: met** in the code. The iPhone's backup leaves them out too, in code only. No real iPhone has been tried. Android's backup is switched off (`AndroidManifest.xml`). A list of saved recipes could still hint at how someone eats.

### What leaves the phone

- **To our server, with every plan:** allergies, foods left out, favourites, how you eat, meat, household, budget, prices, foods at home, the hour, the country and any typed words. The code neither stores nor logs them.
- **To the web host:** the web copy's server is in Singapore (`tools/host.ts`). The store build of the phone apps opens the same address (`apps/native/store.json`); without `--store` they open only a test server on the same machine. The host sees internet addresses. What it logs and for how long was not checked.
- **To YouTube:** nothing until someone presses play. Then Google gets the internet address. The app says so beside the video since 28 December, and the privacy policy says what YouTube may do after play. The phone apps let the video frame reach youtube.com, youtube-nocookie.com, googlevideo.com, ytimg.com, ggpht.com, googleapis.com, google.com, gstatic.com and **two advertising addresses of Google's, static.doubleclick.net and googleads.g.doubleclick.net** (`apps/native/ios/Network.json`, `apps/native/android/Navigation.java`). `PrivacyInfo.xcprivacy` says "no tracking". Codex must check that this still holds, and what the store forms need.
- **To an outside AI company:** nothing today. The reader is off. If it is switched on, each person is asked first, the company is named, and only the typed line and a list of foods are sent (`apps/api/reader.ts`, `apps/mobile/plan/consent.ts`).
- **Voice:** the phone itself listens, only after "Talk" is pressed, and no sound is sent (`apps/native/ios/Voice.swift`, `Voice.java`). Not tried on a real phone.
- **Camera and location:** never used.

## Food

### Allergens

Kucino knows fourteen: milk, egg, fish, shellfish, peanut, nuts, soy, gluten, sesame, coconut, celery, mustard, lupin and sulphites (`packages/contracts/nutrition.ts`). `tools/allergy-facts.ts` reads them out of the written recipes.

| List | What we lack |
| --- | --- |
| United States, 9 (from a search extract, not read) | None of the nine |
| European Union, 14 (from a search extract, not read) | None of the fourteen, but molluscs and crustaceans are one choice for us, two in the EU. |
| Philippines | Allergens must be named on packed food (from a search extract, not read). We could not see the list. |

These laws bind companies that sell food, probably not a recipe app. They are still the best yardstick, and people expect them.

**In the book**, by a word search that can miss some. Each dish now carries the allergen it holds, so the app can warn a person who is allergic:

| Allergen | Recipes, by their number in the book |
| --- | --- |
| Celery or celeriac | 5, 7, 10, 91, 110, 122, 125, 127, 135, 173, 198 |
| Mustard | 69, 109, 121, 123, 126, 155, 166, 170 |
| Rye, barley, oats or beer | 61, 64, 69, 71, 73, 81, 95, 96, 126, 133, 141, 142, 170, 199 |
| Wine or dried fruit, so perhaps sulphites | 3, 7, 12, 14, 19, 23, 31, 60, 102, 112, 113, 115, 116, 125, 132, 172, 173, 187 |

The nine allergens Kucino knew first were wrong for nine book recipes (21, 59, 80, 93, 104, 116, 166, 170, 173). All nine are corrected. Kranjska Klobasa (170) says only "may contain wheat", though it is served with rye bread, which holds gluten.

Of the older twenty recipes, falafel holds sesame seeds and tahini. Eight others name sesame, mustard or celery as possible traces.

**Met:** "Always check the label. This list may miss some." stands on the dish page and where allergies are chosen (`apps/mobile/facts/allergy.ts`). The short warnings on cards and in plans do not carry it. A typed allergy Kucino does not know stops the plan instead of being ignored (`apps/mobile/plan/reply.ts`).

All of these now carry the allergen on the dish, checked by number on 27 December 2026, and so does the falafel its sesame. Six recipes still tell in their safety line which packet to read.

**Met:** "Always check the label. This list may miss some." stands wherever allergens are shown (`apps/mobile/facts/allergy.ts`). A typed allergy Kucino does not know stops the plan instead of being ignored (`apps/mobile/plan/reply.ts`).

### Vegetarian and halal

- **Hard cheese.** Parmigiano Reggiano may be made only with calf rennet (from a search extract, not read). The book uses it or a cheese like it in nine dishes marked vegetarian: 1 Spaghetti al Limone, 4 Trofie al Pesto, 15 Culurgiones d'Ogliastra, 33 Soufflé au Fromage, 40 Barbajuan, 103 Käsespätzle, 115 Fondue Moitié-Moitié, 118 Älplermagronen and 120 Käsknöpfle. Either ask for a vegetarian cheese in the recipe or take the mark away. For softer cheeses it depends on the label.
- **Halal, met:** the sheet says "Not a halal certificate" and what to check (`apps/mobile/halal/about.ts`).
- **Halal, missing:** the same on the card. A Muslim scholar or halal authority has not read our rule. Book recipes 44, 109, 167, 188 and 194 count as halal and use wine or sherry vinegar, on which opinions differ.
- In the Philippines the official halal logo needs approval, Republic Act 10817 (from a search extract, not read). Ours must not look like it. A lawyer should confirm "Halal-friendly" in each country.

### Heat, eggs and storage

The book's kitchen notes agree with the United States chart (from a search extract, not read): 74 °C for poultry and leftovers, 71 °C for minced meat and egg dishes, 63 °C for fish, and 63 °C plus three minutes' rest for whole cuts. A search through the 200 recipes found no temperature below these. Recipes that leave egg soft or raw (13, 24, 171) use pasteurised eggs.

- At least fifteen slow-cooked meat dishes give no temperature, only "tender". An expert should say whether that is enough.
- Other countries advise other numbers. A food safety expert has read neither the book nor the app.

### "Nobody has cooked this yet", and nutrition

- **Met for the menu recipes, the book's too:** "New recipe. Nobody at Kucino has cooked it yet." (`apps/mobile/menu/recipe.ts`). The book says the same of itself.
- **Missing:** the sinigang versions were not cooked either (`content/recipes/README.md`), and their pages do not say so.
- **Met:** nutrition is called an estimate, with its source and "Not medical advice." (`apps/mobile/facts/nutrition.ts`). The book gives no salt or sugar.

## Privacy, by place

Being allergic is health information. "Halal" can show a religion. Many laws guard both more strictly than a name. Whether they apply to Kucino is for a lawyer. This is what to ask.

| Place | What seems to apply | Today | Missing |
| --- | --- | --- | --- |
| **Philippines**, Data Privacy Act (from a search extract, not read) | Health and religion are "sensitive". Consent for a stated purpose, before use. Registration may be due from 1,000 people. | We keep little, people choose to answer, and the purpose is stated first | A lawyer's reading of the policy written on 28 December, a decision on registering |
| **European Union**, GDPR (from a search extract, not read) | "Explicit consent" for health and belief. The EU court counts information that only hints at them. A firm outside the EU may need a representative inside it. | Purpose stated first, no separate "yes" asked | A lawyer's reading of the policy, a decision on that "yes", agreements with the host and a legal basis for Singapore |
| **European Union**, Accessibility Act (from a search extract, not read) | Online shops and some other services. Very small firms offering services are exempt. | Nothing is sold | Decide before selling anything |
| **United States** (from a search extract, not read) | The federal rule on leaks of health data can reach health apps. Washington State has its own health data law, small firms included. | We send nothing to advertisers. The YouTube player can, see above | A lawyer's view on whether a recipe app with allergies counts |

**Erase my data** clears the answers, the planner, the offline copy and what the server holds, with the pantry limit named above. It works only online (`apps/mobile/data.ts:344`). Language and colours stay.

## App stores

Only what [platform-checklist.md](platform-checklist.md) does not already say.

| Rule | State | Who |
| --- | --- | --- |
| Apple 5.1.2(i): ask before sending personal data to outside AI | Met by design, reader is off | |
| Apple 5.1.3(ii): no personal health information in iCloud | Met in code, the phone's backup included. Not tried on a phone | |
| Apple 5.1.1(v), and Google (from a search extract, not read): account deletion | Not needed, there are no accounts | |
| Apple 5.1.1(ix): apps that need sensitive information should come from a company, not a person | **Open.** Which name is the store account in? | Owner |
| Apple privacy labels: health, and belief as "sensitive information" | **Open.** An answer used once and not kept may not count as "collected". Hearts and history will, once a real database keeps them. `PrivacyInfo.xcprivacy` declares a user ID, other user content and product interaction since 28 December, for the hearts and the cooking, and no health data. Codex confirms. | Codex |
| Google: Data safety form, and a health declaration that every app must fill in (from a search extract, not read) | **Open** | Codex, owner signs |
| Google (from a search extract, not read): a way to report a bad AI answer | Missing. Needed only if the AI reader is switched on. | Code |
| Names in the store listing | Do not use chefs' names, "certified", "AI" or health promises | Owner |

**Before subscriptions, which are not built:** use the store's own payment inside the apps. Say what people get, the price and the renewal before they pay. Apple asks for lasting value and at least seven days. Then the Accessibility Act, consumer law, refunds and tax need a lawyer.

## What AI made

| What | Label today |
| --- | --- |
| Pictures in the strip on a dish page, enlarged pictures | "AI image made for Kucino". **Met.** |
| The welcome: voice and pictures | "Voice and pictures made with AI" (`apps/mobile/intro/film.ts`). **Met.** |
| Cards on Home and Explore, the first questions, the large picture or 3D dish on top of a page | None there |

Since 2 August 2026 the EU's AI Act asks for a visible or audible label on AI pictures and sound that could pass for real (from a search extract, not read). Whether a picture of food counts is for a lawyer. A short label everywhere is the safe answer.

## Rights

[credits.md](credits.md) held against what is really in the repository:

| Item | State | Who |
| --- | --- | --- |
| Logo, tab icons, halal mark | Traced from files the owner supplied. Origin not confirmed. Trademark not checked. | Owner, lawyer |
| Dish pictures and 3D dishes | **credits.md contradicts the app.** It says "the owner's own overhead photographs", while the app says AI made them. One must change. | Owner confirms, then code |
| Recipe book, 200 recipes and its pictures | Already in the app and in this public repository. Not in credits.md. The owner should confirm the text is theirs to publish. | Owner |
| Welcome voice | The maker's free plan does not allow business use (from a search extract, not read). Which plan was in use when it was recorded? | Owner |
| Music and kitchen sounds | Our own script, and public domain by the package's word | |
| Portraits of 11 chefs | Free licences, credited in the app, with "Not affiliated with Kucino" on the chef pages and beside "Also cooked by" (`content/chefs/manifest.json`). No consent from the chefs. platform-checklist.md still says seventeen. | Lawyer |
| Older recipes | From Wikibooks, "share alike", credited on the page. That licence asks that our changed versions stay under it too (from memory, not read). Not in credits.md. | Lawyer |
| YouTube videos | Played from YouTube, not copied. Its terms were not opened. Not in credits.md. | Codex |
| Fonts, icons, glass kit | Free to use if the licence is shown. Shown in full on the licences page of the app since 28 December (`#/legal/licences`, `tools/licences.ts`). | |
| Other building blocks: three, motion, zod, meshoptimizer, and the AI company's kit on the server | Free licences. What ships in the app (three, motion and its parts, meshoptimizer's decoder, the glass kit) is on the licences page. zod and the AI company's kit run only on the server and are not shown. | |

## Words to change

No native speaker has read the Filipino or the Italian. Whether the law also wants a separate "yes" for allergies and diet is for the lawyer.

**Done**, in all 74 languages of the app:

| Where | What it says now |
| --- | --- |
| First questions, `apps/mobile/diet/steps.ts:72` | Kept only on this device. Sent to Kucino just to make your plan, never stored there. |
| Plan page, `apps/mobile/plan/privacy.ts:38` | Your answers, allergies and diet too, go to Kucino's server for the sums. It keeps nothing. |
| Settings, `apps/mobile/settings/privacy.ts` | Kept only on this device. Sent to Kucino just to make your plan, never stored there. Hearts and cooked dishes are also on Kucino's server, under a random number. |
| Chefs and picks, `apps/mobile/shell/notice.ts:9` | Recipes are recreated or written for Kucino. No chef made them. |
| Welcome, `apps/mobile/intro/film.ts:22` | Voice and pictures made with AI |
| Dish page, `apps/mobile/chefs/mark.ts:42` | Not affiliated with Kucino. |

"Only on this device" is true on an iPhone only if the backup fix works, so try that first.

**Done on 28 December**, in English, Filipino and Italian. The other 71 languages are still to be added:

| Where | English | Filipino | Italian |
| --- | --- | --- | --- |
| `apps/mobile/videos/player.ts`, under "From YouTube" | YouTube gets your internet address. | Nakukuha ng YouTube ang internet address mo. | YouTube riceve il tuo indirizzo internet. |

**Open:**

| Where | English | Filipino | Italian |
| --- | --- | --- | --- |
| Settings, rows that lead to the texts, which now exist (`apps/mobile/legal`). Built with the new settings pages, in another branch. | Privacy policy · Terms of use · Erase your data · Help · Licences | Patakaran sa privacy · Mga tuntunin ng paggamit · Burahin ang datos mo · Tulong · Mga lisensya | Informativa sulla privacy · Termini di utilizzo · Cancella i tuoi dati · Aiuto · Licenze |

## Sources, all seen on 26 December 2026

**Opened and read:**

- [Apple, App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), last updated 16 October 2026
- [Apple, App privacy details](https://developer.apple.com/app-store/app-privacy-details/)
- [Google, Declare your app's data use](https://developer.android.com/privacy-and-security/declare-data-use)

**From a search extract, not read.** These pages could not be opened from here.

- Google Play: [AI-generated content](https://support.google.com/googleplay/android-developer/answer/13985936), [User data](https://support.google.com/googleplay/android-developer/answer/10144311), [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111), [Health declaration](https://support.google.com/googleplay/android-developer/answer/14738291). YouTube: [required functionality](https://developers.google.com/youtube/terms/required-minimum-functionality)
- Philippines: [Data Privacy Act](https://privacy.gov.ph/data-privacy-act/), [its rules](https://privacy.gov.ph/implementing-rules-regulations-data-privacy-act-2012/), [food labels, AO 2014-0030](https://faolex.fao.org/docs/pdf/phi174223.pdf), [halal, RA 10817](https://elibrary.judiciary.gov.ph/thebookshelf/showdocs/2/67125)
- European Union: [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng), court cases [C-184/20](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62020CJ0184) and [C-21/23](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A62023CJ0021), [AI Act, article 50](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-50), [Accessibility Act](https://eur-lex.europa.eu/eli/dir/2019/882/oj) and [its small-firm guide, Ireland](https://www.ccpc.ie/business/enforcement/accessibility/european-accessibility-act-guidelines-for-microenterprises/), [allergen list](https://www.legislation.gov.uk/eur/2011/1169/annex/II). Sesame and sulphites on that list are from memory.
- United States: [sesame, FDA](https://www.fda.gov/food/food-allergies/faster-act-sesame-ninth-major-food-allergen), [cooking temperatures](https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures), [health data leaks, FTC](https://www.ftc.gov/business-guidance/resources/complying-ftcs-health-breach-notification-rule-0), [Washington health data law](https://app.leg.wa.gov/RCW/default.aspx?cite=19.373&full=true)
- Others: [Parmigiano Reggiano rules](https://backend.parmigianoreggiano.com/uploads/disciplinare_PR_EN_clean_02072025_55f8b10686.pdf), [ElevenLabs, business use](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform)

## What was not checked

- No phone, browser or screen reader was used, and no test was run. The findings come from reading the code.
- The book was searched by program for words and temperatures. Nobody read all 200 recipes for this page.
- What the web host logs, the owner's contracts, and the origin of the pictures and marks.
- The laws of any other country, consumer law, tax and children's rules.
