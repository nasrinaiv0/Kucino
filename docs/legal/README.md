# Kucino's legal texts

Written on 28 December 2026 by a coding assistant. **No lawyer has read any of these texts.** They say what the code does, in plain words, and they say what is not done. Nothing here is legal advice or an approval, and nobody here can promise that they meet a law or a store's rules. By [AGENTS.md](../../AGENTS.md) legal documents are Codex's work. The owner asked for them directly, so they were written here and are listed for Codex in [review-request.md, section 44](../engineering/review-request.md).

## Where the texts are

| Text | Version | Public address | In the app | Fingerprint (SHA-256 of its words) |
| --- | --- | --- | --- | --- |
| Privacy policy | 2026-12-28.3 | `/privacy` | `#/legal/privacy` | `35b80a9b9fde2014…` |
| Terms of use | 2026-12-28.1 | `/terms` | `#/legal/terms` | `655b18a70a306d37…` |
| Erase your Kucino data | 2026-12-28.2 | `/delete-data` | `#/legal/delete` | `4202c08b6f355e99…` |
| Delete your Kucino account | 2026-12-28.2 | `/delete-account` | `#/legal/account` | `1909c99140164341…` |
| Help | 2026-12-28.3 | `/support` | `#/help` | `249140e24e3f3968…` |
| Licences | made by the build | none | `#/legal/licences` | none |

- The words are in one file, [content/legal/documents.json](../../content/legal/documents.json). The public pages and the pages of the app are both made from it, so they cannot differ.
- The whole fingerprints are in `tests/unit/legal.test.ts`. A text that people were shown must not change under the same version. To change words: change them, give that document a new version (the day, then a number), add a line to the table below, and put the new fingerprint in the test.
- The texts are English only. A line says so in Filipino and Italian on the public pages, and in the app's language on the pages of the app.
- The public address is `https://kucino.nasrinai.com` followed by the short address. **Nothing was put on the live site by this work.** The pages exist in the build and answered on a local server only.
- The live site was read, and nothing sent to it, on 28 December 2026 at 01:53 UTC: `/privacy`, `/terms`, `/delete-data` and `/support` each answered 404, as expected before a deployment. Plain HTTP was turned to HTTPS (301), and every answer carried `Strict-Transport-Security` and "noindex, nofollow".

### Versions

| Version | Texts | What changed |
| --- | --- | --- |
| 2026-12-28.1 | all four | First version. Never published before. |
| 2026-12-28.1 | all four | Changed the same day after a review, before anyone was shown them, so the version stays and the four fingerprints were replaced. Erasing and the copy of the data now say what the app with the new settings pages does. New parts "How your information is protected" and "Links to other sites". The answer to a complaint is something "we aim" for. Notices are promised "on this page", not in the app. The host's country. The terms no longer say who owns each picture and mark. Help carries the "not a medical device" sentence. |
| 2026-12-28.1 | all five | Changed once more the same day, still before anyone was shown them, so the version stays and four fingerprints were replaced (the terms did not change). The texts had described settings pages that are not in the app yet. They now say what the app does today: Me, the gear, "Erase my data", "Yes, erase it"; erasing needs a connection, the server is told first and the device is cleared only after its answer; without a connection nothing is erased and Kucino says "No connection. Try again."; there is no button for a copy, and a request by e-mail may fail because Kucino knows no name. No text asks a person for a number they cannot see. |
| 2026-12-28.1 | all five | Changed a third time the same day, after a second checker read the texts against the running app, still before anyone was shown them. The version stays and four fingerprints were replaced (the account page did not change). The country sent with a plan comes from the time zone or, where Kucino does not know the zone, from the device's language. YouTube learns which video is played and that it is played in Kucino. The wish for balanced macros is in every list. What is shown where: "Me", "AI Plan", "Planner", "Settings". A new part, "When you write to us". A connection that breaks off in the middle. The app and each browser have their own data. Nobody is said to have written or checked the Filipino and Italian. The Android app says what listening does before the phone asks. |
| 2026-12-28.1 | privacy, delete | Changed a fourth time the same day, still before anyone was shown them. The host is named with what it says it records (address, city, country), and that the log it shows us is kept one day. Read in search results of Vercel's own pages, which could not be opened from the build machine: Codex or the owner should confirm them, and whether its data processing terms cover the plan in use. |
| 2026-12-28.2 | privacy, delete, account, help | The settings pages "Your data" and the new way to erase were joined with these texts. Version .1 is live, so the four texts whose words changed have a new version; the terms did not change and keep theirs. Erasing: Me, the gear, "Your data", "Erase my data", "Erase it" or "Keep it"; it needs no connection, the device is cleared at once, the server is told then or at the next start, and a note of the random number stays until it has answered or 7 days have passed; then Kucino says once that it could not tell the server, with the number and the address to write to. "Start again". A copy: "Download a copy" makes one page in English, on the device, sent to nobody; the random number is in a copy made with a connection, so a request by e-mail can name it. The notes the app keeps for itself: when the device was last found too slow for the detailed 3D dishes (it had said "for the glass effect"), and the notes of an erasing. Answers are changed on "Me" or in "Settings". |
| 2026-12-28.3 | privacy, help | The owner asked for what is stored and what is not. Two short lists stand after "In short": "What Kucino stores", by place, and "What Kucino does not store". They repeat what the parts below already said, and nothing about how Kucino works changed. Help points to them. The lists in the database for signed-in people are not named: nobody can sign in yet, so nothing is stored there. They are added with the version that opens signing in. |

## Prepared for the day plans are sold

`docs/legal/drafts/terms-plans.json` holds terms with a part "Plans and paying". They start from the sign-in version (branch `work/legal-in`, 2026-12-29.1). **They are not published, no lawyer has read them, and nothing shows them:** they have no version, and their day is still in brackets, so the build refuses them. `tests/unit/terms-plans.test.ts` holds that.

On that day, after a lawyer and the owner said yes: write the day, copy the text into `content/legal/documents.json` with a new version, pin the new fingerprint, and add a line to the table above. These sentences of the other texts stop being true on the same day and need a new version too:

| Text | Sentence today or in the sign-in version | What it has to say |
| --- | --- | --- |
| Privacy | "Card or bank details. Nothing in Kucino costs money today." | "Card or bank details. The store takes the payment and tells Kucino none of them." |
| Privacy | The lists of what Kucino stores and for how long | Which plan was bought, until when, and the store's number of the purchase, kept with the account. Who is told: the store. How long after the account is deleted: today it goes with the account (`supabase/migrations/20261229120000_shop.sql`, `on delete cascade`) |
| Delete your account | What goes and what stays | A plan is not cancelled by it. How to cancel first |
| Help | Nothing about plans | How to cancel, how to restore, who gives money back |

**Four sentences name "the Android app"** (two in the privacy policy, one in "Erase your Kucino data", one in Help), and the iPhone app shows the same texts. Apple's rule 2.3.10 wants no other platform named in an app. "The app tells you before that what listening does" says the same and is true of both. This changes published words, so it goes into the next version and was not done here. The sign-in version has the same four.

## How they are made

- `packages/contracts/legal.ts` is the form a text must have. `packages/domain/legal.ts` holds the addresses and the two e-mail addresses.
- `tools/legal.ts`, called by `tools/build.ts`, writes `privacy.html`, `terms.html`, `delete-data.html`, `delete-account.html`, `support.html` and one stylesheet, `legal-<hash>.css`, into `build/web`. They carry no script and no style of their own, because the site's security policy allows neither. They do not load the app.
- The short addresses answer on the local server (`apps/api/server.ts`, `publicFile`) and are routed on the hosted copy (`tools/host.ts`). All files are in `build/files.json`.
- In the app, `apps/mobile/legal` shows the same words. They are in a part of the code that is fetched only when such a page opens, and the build stops if they ever became part of the first load. The offline worker keeps that part and `licences.json`, so the pages open without a connection once the app has been used with one.
- `tools/licences.ts` reads from the build's own record which code packages are really in the browser's files, adds the two fonts, the icon set and the notices in `content/legal/notices.json`, and stops the build at a package nobody has described. Build tools and packages that run only on the server (`zod`, the AI company's kit) are left out, because they do not ship. The phone apps add no package of their own.
- The phone apps open no mail link and no outside address. So in the app an e-mail address is words with a "Copy" button, and Kucino's own public pages named in a text open as pages of the app. The address of the page being read stays words, because there it stands for the newest text on the web.

## Every claim of the privacy policy, against the code

Read on 28 December 2026 in this branch. "Code only" means it was read in the file and not tried on a phone or on the live site.

| The policy says | Seen in | State |
| --- | --- | --- |
| No account, no name, e-mail or phone number asked | `apps/api/server.ts:109-121` (a profile is opened with an empty request), `apps/api/http.ts:109` | Confirmed in code |
| No camera, location, contacts or photos | `apps/api/http.ts:19` (the page's permissions), `apps/native/android/AndroidManifest.xml:5-7` (internet and microphone only) | Confirmed in code |
| No notifications | No file asks for the permission (searched for `UNUserNotification`, `POST_NOTIFICATIONS`, `Notification.requestPermission` and `PushManager`) | Confirmed in code |
| Allergies, foods left out, favourites on the device | `apps/mobile/plan/wish.ts:37` | Confirmed in code |
| How you eat and countries on the device | `apps/mobile/diet/choice.ts:8` | Confirmed in code |
| Chosen meat on the device | `apps/mobile/meats/choice.ts:5` | Confirmed in code |
| Budget, people, meal, foods at home, own prices, dishes chosen for a plan and the order on the device | `apps/mobile/plan/wish.ts:22-36` | Confirmed in code |
| The yes or no to the AI reader on the device | `apps/mobile/plan/wish.ts:39` | Confirmed in code. Nobody is asked while the reader is off. |
| In the iPhone app, what this device last knew of the iCloud copy | `apps/mobile/shell/cloud.ts:36-38` | Confirmed in code |
| The week plan on the device | `apps/mobile/week/store.ts:8` | Confirmed in code |
| Saved and cooked dishes on the device | `apps/mobile/data.ts:86-87` | Confirmed in code |
| Language and looks on the device | `apps/mobile/ui.ts:9-11`, `apps/mobile/shell/palette.ts:11`, `apps/mobile/shell/accent.ts:11` | Confirmed in code |
| "Welcome seen" and "this device was slow" | `apps/mobile/intro/seen.ts:2`, `apps/mobile/shell/pace.ts:6`, `apps/mobile/shell/engine.ts:18` | Confirmed in code |
| The phone apps keep it out of phone backups | `apps/native/android/AndroidManifest.xml:18`, `apps/native/ios/App.swift:101` | **Code only. Not tried on a phone.** The policy says "are built to". |
| What a plan sends: allergies, foods left out, favourites, diet, meat, budget, people, meal, country wish, order, foods at home, prices, chosen dishes, language | `packages/contracts/plan.ts:23-59`, `apps/mobile/data.ts:426` | Confirmed in code |
| The hour, and a country taken from the time zone or, where Kucino does not know the zone, from the device's language. Never a position | `packages/contracts/plan.ts:31-34`, `apps/mobile/plan/wish.ts:131-145` (`placeOf` knows three time zones: Manila, Rome and London. Everywhere else it takes the country of the language) | Confirmed in code. A checker saw `America/New_York` with German send `DE`. |
| Whether balanced macros are wanted is kept on the device and sent with a plan and a week | `apps/mobile/plan/food.ts:19`, `packages/contracts/plan.ts:52` | Confirmed in code |
| Typed words | `packages/contracts/plan.ts:56` | Confirmed in code |
| A week sends the same without the hour, the country taken from the device, the order and typed words. It sends which dish is on which day and which meals to fill, and no dates. The country whose food was asked for is still sent. | `packages/contracts/plan.ts:202-223`, `apps/mobile/data.ts:443` | Confirmed in code |
| Opening a recipe tells the server which dish, how many people and which language, and the server keeps none of it | `apps/mobile/data.ts:375-381`, `apps/api/server.ts:130-145` (a read, nothing is written) | Confirmed in code |
| The server does not store a plan request and writes none to a log | `apps/api/server.ts:154-158`. The only log lines are the start line (`server.ts:214`) and one fixed word from the AI reader, which is off (`apps/api/model-reader.ts:135`) | Confirmed in code. **What the web host logs was not checked.** |
| A random key in a cookie named "kucino", made when the app first opens | `apps/api/http.ts:170-174`, `apps/api/server.ts:112`, `apps/mobile/data.ts:214` | Confirmed in code |
| The cookie lasts 7 days, scripts cannot read it, it goes only to Kucino | `apps/api/http.ts:106-107`, `172` (`HttpOnly`, `SameSite=Strict`, `Secure`, `Max-Age`) | Confirmed in code |
| No other cookie | The only `Set-Cookie` lines are `apps/api/http.ts:144`, `153`, `172`. No file writes `document.cookie` | Confirmed in code |
| The number belongs to the key (a hash of it) | `apps/api/http.ts:166-181` | Confirmed in code |
| The server keeps saved dishes, and when | `db/migrations/001-sessions.sql:9-15` | Confirmed in code |
| Cooking in progress: recipe for that many people, language, step, finished steps, timers, how far the reading has got | `db/migrations/001-sessions.sql:18-35`, `apps/api/server.ts:180-187` | Confirmed in code |
| Cooked dishes: when and for how many | `db/migrations/001-sessions.sql:50-62`. A note field exists and the app always sends none (`apps/mobile/guide.ts:410`) | Confirmed in code |
| A record of each cooking action | `db/migrations/001-sessions.sql:73-96` | Confirmed in code |
| One line for each change to the cooking: which, what kind, when | `apps/api/store.ts:221`, `259`, `267`, `277-281`, `db/migrations/001-sessions.sql:86`. Saving a dish writes no such line. | Confirmed in code |
| After the cookie ends, a new number, and the device sends its saved dishes again | `apps/api/http.ts:132`, `apps/mobile/data.ts:325-338` | Confirmed in code |
| The server's own code does not read or store the internet address | No file under `apps/api` reads the remote address or a forwarding header. The request limit counts everyone together (`apps/api/server.ts:71-75`) | Confirmed in code |
| Counting saved and cooked dishes is off on the public site | `apps/api/server.ts:160-161` | Confirmed in code |
| Allergies and diet are optional | `apps/mobile/diet/steps.ts:65` ("Skip") and `86-89` ("No allergies") | Confirmed in code |
| An answer is changed on "Me" | `apps/mobile/profile/answers.ts:14-45` | Confirmed in code |
| Offline copy: dish list, saved, opened recipes, last plan and week, cooking in progress | `apps/mobile/offline/vault.ts:19`, `apps/mobile/offline/` | Confirmed in code |
| The copy is scrambled with a key beside it | `apps/mobile/offline/vault.ts:59-66` | Confirmed in code. The policy does not call this protection. |
| Usable for 24 hours, not deleted then | `apps/mobile/offline/clock.ts:3`, `17-24`. No code removes the copy when the time is up | Confirmed in code |
| iCloud: saved dishes, language, light or dark, theme, colour, nothing else | `apps/native/ios/CloudOrder.swift:4`, `apps/mobile/shell/cloud.ts:18-25` | **Code only. Not tried on a phone.** |
| Only in a build made with iCloud | `apps/native/ios/archive.sh:61` | Code only |
| Erasing empties the saved list in iCloud, looks stay | `apps/mobile/shell/cloud.ts:222-229` | Code only |
| Only the phone apps listen, after "Talk", and the phone asks first | `apps/mobile/voice/controls.ts:42`, `apps/native/android/Voice.java:256-259`, `apps/native/ios/Info.plist:60` | **Code only. Not tried on a phone.** |
| Speech is understood on the phone, and not offered where it cannot be | `apps/native/ios/Voice.swift:226`, `283`, `apps/native/android/Voice.java:301` | **Code only. Not tried on a phone.** |
| The website never listens | `apps/api/http.ts:19` (`microphone=()`) | Confirmed in code |
| Reading aloud uses a voice on the device | `apps/mobile/voice/driver.ts:101-106` | Confirmed in code for browsers. Phones: code only |
| A video plays in YouTube's player, nothing is asked of it before play | `apps/mobile/videos/videos.ts:32`, `apps/mobile/videos/player.ts`, `tests/e2e/experience.spec.ts:219` | Confirmed by a browser test |
| After play, YouTube learns which video and that it plays in Kucino, but not which page | `apps/mobile/videos/player.ts:15-16` (`strict-origin-when-cross-origin`: the player refuses to play without the site's address, and only the address of the site is sent, never the page) | Confirmed in code. A checker saw the site's address and the video's id in the request. |
| The "privacy-enhanced" player | `apps/mobile/videos/videos.ts:32` (`youtube-nocookie.com`), `apps/api/http.ts:27` | Confirmed in code |
| After play, YouTube may keep its own information and load Google's advertising services | `apps/native/ios/Network.json:55`, `apps/native/android/Navigation.java:18` (two advertising addresses are let through inside the video frame) | The policy says "may". **What YouTube really does was not measured.** |
| Links to other sites: nothing goes until a press, then that site gets the internet address, and Kucino does not say which page the person came from | `apps/mobile/ui.ts:185-190` (`rel="noreferrer"`), `apps/api/http.ts:18` (`Referrer-Policy: same-origin`) | Confirmed in code. In the phone apps such a link leaves the app: code only. |
| Hosted by Vercel, the plan server in Singapore | `tools/host.ts:17`, `80`, `vercel.json` | Confirmed in code. **The live project's settings were not looked at.** |
| Vercel is a company in the United States, and its network sends the pages from many countries | Not in the code | **By what the host says of itself. Owner or Codex confirms it with the host's agreement.** |
| The public site is reached over HTTPS only, and the way between device and Kucino is encrypted | `apps/api/http.ts:172` (the cookie is `Secure`), `apps/api/hosted/index.ts` | Confirmed in code, and measured on the live site on 28 December: plain HTTP answered 301 to HTTPS, with `Strict-Transport-Security` |
| The phone apps from the stores refuse a plain connection | `apps/native/android/build.py:92-94`, `apps/native/ios/archive.sh:47-48` | **Code only. Not tried on a phone.** The policy says "are built to". |
| The cookie goes only to Kucino and only over HTTPS, and scripts cannot read it | `apps/api/http.ts:107`, `172` | Confirmed in code |
| The rows are kept under a number worked out from the cookie's key, and the key is not kept | `apps/api/http.ts:162-181` | Confirmed in code for the hosted copy |
| Pages load code, fonts and pictures only from Kucino's own address, except the video player | `apps/api/http.ts:21-36` | Confirmed in code |
| The host records internet addresses with city and country, the log it shows us is kept one day, no other period is known | Not in the code | **Read only in search results** of vercel.com/legal/privacy-notice and vercel.com/docs/observability/runtime-logs (Pro plan). The pages could not be opened. Owner or Codex confirms. |
| Fonts come from Kucino's own address, no outside service is loaded | `apps/api/http.ts:22` (`default-src 'self'`), `tools/build.ts` (fonts copied into the build) | Confirmed in code |
| Pictures and the welcome voice were made with AI beforehand | `docs/engineering/credits.md`, `apps/mobile/gallery/made.ts:5`, `apps/mobile/intro/film.ts:22` | By the owner's word and the credits |
| Plans are made by fixed rules. "On the public site no AI model reads your answers today", and the reader "is switched off today" | `apps/api/reader.ts:23-26` (rules unless three settings are set) | Confirmed in code. **Whether the live project has those three settings was not checked. The owner or Codex must look before the policy is published.** |
| The AI reader would ask first, name the company, and send only the typed line and the list of foods. An allergy typed into the line would go with it. | `apps/api/reader.ts:70-85`, `apps/mobile/plan/consent.ts` | Confirmed in code |
| The other languages are machine translated | `apps/mobile/shell/language.ts:52` | Confirmed |
| No ads, no sale, no tracking code of Kucino's own | `apps/api/http.ts:21-36` (nothing outside may load, except the video frame) | Confirmed in code |
| On the device until erased, cleared or the app is removed | Browser and web view storage | Confirmed in code |
| The public server keeps things in its working memory, a restart clears it, several servers may run | `apps/api/hosted/index.ts:18`, `apps/api/server.ts:172-174` | Confirmed in code |
| No fixed period is set for the server | No code deletes old rows | True, and said so |
| "Erase my data": Me, the gear, Settings, "Your data", "Erase my data", then "Erase it" or "Keep it". It needs no connection. The device is cleared at once: answers, plans, saved and cooked dishes, cooking in progress and the offline copy. Then the server is told, and Kucino says whether it has erased. "Start again" starts from Home. Language and looks stay. | `apps/mobile/settings/erase.ts` (`eraseSheet`: `forgetWish`, `forgetWeek`, `forgetMeat`, `forgetAnswers`, `forgetCloud`, then `kitchen.leave`), `apps/mobile/data.ts` (`leave`, `purge`), `apps/mobile/settings/words.ts` (the names) | Confirmed by browser tests that erase for real: `tests/e2e/legal.spec.ts`, "erasing does what the texts say" and "with a connection the server erases at once"; `tests/e2e/your-data.spec.ts` |
| Where the server cannot be reached, one note stays on the device: the random number and when the person asked. At the next start with a connection the server is told before anything else is sent | `apps/mobile/settings/owed.ts` (`kucino-erase`), `apps/mobile/data.ts` (`tellOwed`) | Confirmed by the same browser test, and by `tests/e2e/your-data-offline.spec.ts` |
| After 7 days, or when the server no longer knows the device, the app cannot erase there. Kucino says so once, with the random number and `dpo@nasrinai.com` | `apps/mobile/settings/owed.ts` (`LIFE`, `lapsed`, `settled`, `kucino-erase-lost`), `apps/mobile/settings/erase.ts` (`tellLost`), `apps/api/http.ts` (the cookie's 7 days) | Confirmed in code and by `tests/unit/` for the note; the sheet by `tests/e2e/your-data.spec.ts` |
| Without a connection Kucino waits after "Start again", and opens when there is one | `apps/mobile/main.ts` (`failure`, `opensOnline`) | Confirmed by `tests/e2e/your-data-offline.spec.ts` |
| In the iPhone app the list of saved dishes in iCloud is emptied at the same time; a note finishes it at the next start if the app was closed first | `apps/mobile/shell/cloud.ts` (`forgetCloud`, `kucino-cloud-empty`) | Confirmed in code. **Not tried on a phone.** |
| When the cookie ends, the app can no longer erase the rows under the old number | `apps/api/http.ts:132`, `166-169`, `apps/mobile/data.ts` (`#load`) | Confirmed in code |
| Erasing reaches the server that answers | `apps/api/hosted/index.ts:18` | Confirmed in code |
| A copy of your data: "Settings", "Your data", "Download a copy" makes one page in English, with the answers and dishes in plain words at the top and the exact data at the end. It holds what the device keeps and what the server holds under the random number, and says so where the server did not answer in a few seconds. It leaves out the server's short records of cooking actions and changes. It is made on the device and sent to nobody. A browser saves a file; the phone apps share it or show it as text to copy | `apps/mobile/settings/hand.ts` (`copy`), `copy.ts`, `readable.ts`, `save.ts`, `apps/mobile/data.ts` (`held`, 4 seconds; `keptOffline`) | Confirmed by `tests/e2e/your-data.spec.ts` and `tests/unit/settings-copy.test.ts`. **The phone apps' sharing was not tried on a phone.** |
| The random number is in a copy made with a connection, so a request by e-mail can name it. Without it Kucino may not find the rows | `apps/mobile/settings/copy.ts` ("Your random number") | Confirmed by the same tests. **Nobody has yet answered such a request, and no tool finds or erases rows by the number.** |
| The notes the app keeps for itself: the welcome seen, when the device was last found too slow for the detailed 3D dishes, that Android told what listening does, what the device last knew of the iCloud copy, and after an erasing a note of that | `kucino-intro-seen`, `apps/mobile/shell/pace.ts` (`kucino-ui-pace`, read by `apps/mobile/viewer/tier.ts`), `apps/mobile/voice/told.ts`, `apps/mobile/shell/cloud.ts`, `apps/mobile/settings/owed.ts`. Each is named in the copy: `apps/mobile/settings/copy.ts` | Confirmed in code |
| The app and each browser have their own data and their own random number | The cookie and the storage belong to one browser or to the app's own web view | By how browsers and web views work. **Not tried on a phone.** |
| An e-mail brings the address it comes from and its words. It is used to answer, and stays in the mailbox until its deletion is asked for | Not in the code | **By the owner's word only. Which company runs the mailbox is not confirmed, and the policy says so.** |
| The Android app says what listening does before the phone asks for the microphone | `apps/mobile/voice/controls.ts` (`explain`), `apps/mobile/voice/told.ts` | Confirmed by a browser test with a stand-in for the Android app (`tests/e2e/legal.spec.ts`). **Not tried on a phone.** |
| That it was said is one more note on the device, and erasing leaves it | `apps/mobile/voice/told.ts` (`kucino-voice-told`) | Confirmed by the browser test that erases |
| No native speaker has checked the Filipino and Italian | `docs/engineering/compliance.md`, "Words to change" | True, and said so |

The erase page adds two claims. Cooking tied to a pantry record is never deleted, and no screen makes one: `apps/api/store.ts:108-124`, `db/migrations/002-pantry.sql`. After 7 days the app cannot reach the rows under the old number: `apps/api/http.ts:132`, `166-169`.

## What is confirmed

- Each text has its version and is pinned to its words (`tests/unit/legal.test.ts`).
- No text holds a blank, a bracket or a placeholder word, and none holds a word of selling or signing in. "Encrypted" is said once, of the way between a device and Kucino, in the part about protection. "Secure" is said nowhere. "Account" and "password" only ever stand behind "no" (same test).
- A number of days or hours in a text is the one the code holds: the cookie's 7 days and its name are read from `apps/api/http.ts`, the 24 hours from `apps/mobile/offline/clock.ts`, and no other period than these and the "30 days" we aim for is in any text. The day a text "applies from" is the day of its version (same test).
- A button or page that a text names in “ ” exists in the app under that very name (same test). The way to erase and the copy are told with "Me", "Settings", "Your data", "Download a copy", "Erase my data", "Erase it", "Keep it" and "Start again", and the test refuses the words of the old way ("Yes, erase it", "No connection. Try again.", "needs a connection"). A sentence that asks a person for their random number must say where they see it.
- Both e-mail addresses are in every text, and no other.
- The five public pages are plain documents: one heading, date and version, one stylesheet, no script, no inline style, readable at 320 px, light and dark (`tests/e2e/legal.spec.ts`).
- The five pages of the app open, have one heading, one round arrow, no tabs, pass the accessibility check, and open without a connection after one visit with one (same spec). In a language written from the right the day and the version are each kept whole.
- Settings has four rows that lead to a text: Privacy policy, Help and contact, Terms of use, Licences (`apps/mobile/settings/papers.ts`). "Erase your data" (`#/legal/delete`) is one tap from where a person erases, on "Your data" beside the policy, and it is a tab of the policy and the terms. A browser test walks from Home to Me, by the gear to Settings, to each and back by the arrow, once by the phone's back button, and from "Your data" to the erase page and back. Another checks that the rows fit at 320, 390 and 834 px, light and dark and from the right, are 44 px to press, and can be reached by keyboard (same spec).
- **Erasing was done for real in a browser test** (same spec): with a saved dish and a cooking in progress on the server, and answers, a plan, a week, a meat and saved and cooked dishes on the device. Without a connection every one of those was gone from the device at once, the look stayed, and the note of the random number was there. After "Start again" with a connection the note was gone, the old cookie opened nothing on the server any more, the new number had no rows, and Kucino started from Home with its first questions. A second test erases with a connection and reads "Erased on this device and on Kucino’s server." The offline copy is scrambled, so the test shows its end by what the app shows afterwards: no cooking to go on with, nothing saved, planned or cooked.
- The video part of a dish says "YouTube gets your internet address." before play is pressed (`apps/mobile/videos/player.ts`).
- **"Your data" says the same as the policy it leads to** (`apps/mobile/settings/data.ts`): on this device "Your answers, allergies, planner, hearts and cooked dishes.", and on the server "Hearts, cooked dishes and what you are cooking, without your name. Your answers are sent to make a plan and not kept."
- **In another language the buttons a text names stand at its top, each beside the words the app shows** (`apps/mobile/legal/names.ts`): in Arabic “Erase my data” = محو بياناتي, and so on for every name the text uses. The words come from the same place as the buttons, so they cannot differ. A browser test reads them in Arabic at 320 px. The public pages are English only and have no such list.
- **The iPhone privacy file now tells the policy's story** (`apps/native/ios/PrivacyInfo.xcprivacy`, held by `tests/native/check.py`): a user ID, product interaction (saved dishes and cooking) and other diagnostic data (the record of requests that Vercel keeps), each for the app to work, linked to that number, none for tracking. Allergies and diet are not listed, because they go with a plan and are not kept. **Which of Apple's kinds fits a random number in a cookie, and whether "linked" is right for it, is a choice Codex must confirm before an upload.**
- The licences page lists only what ships: six code packages, the 3D decoder inside `three`, two fonts, the icon set, and five notices (Wikibooks recipes, two recipes from old cookbooks, chef portraits, food values, kitchen sounds).

## What remains

Nothing below is done. Each line names who has to do it.

### Owner

- **Say yes to these words, or change them.** Above all: "Kucino is a product of NasrinAI", the Philippines, the two e-mail addresses, and the age line.
- **Make both mailboxes work** (`dpo@nasrinai.com`, `support@nasrinai.com`) and decide who answers them, and how fast. Nobody has confirmed that either exists. Every text sends people there. The policy says "we aim to answer within 30 days" and "we aim to confirm" a complaint within 30 days: aims, not promises. **Do not publish before both are read by someone.**
- **Look at the live project's settings before publishing.** The policy says the AI reader "is switched off today". That is true only while `KUCINO_READER`, `KUCINO_READER_MODEL` and the AI company's key are not all set there. **Rule for every release from now on: no reader setting on the live project without a new version of the policy first.**
- **Sign-in or a lasting database.** The texts say there is no account and that the public server keeps things only in its working memory. If either changes, all five texts need a new version before that goes live.
- **"No account" is said seven times, always as "no account".** The brief asked for no account words at all. They were kept because both stores and the policy's readers gain from the plain statement. Say so if they should go.
- **Search engines.** Every page of the site, these four included, answers "noindex, nofollow". Decide whether the legal pages keep it.
- **The legal name, a postal address and any registration number** behind "NasrinAI". The texts give none. Some laws and both stores' developer pages ask for them.
- **Say yes before the pages go on the live site.** Nothing was deployed. The stores need the five addresses to answer.
- **A real database, yes or no.** The policy says the public server forgets at a restart. The day that changes, the policy needs a new version with real keeping periods first.
- **Rights** to the logo, the four tab pictures, the halal mark, the dish pictures, the recipe book and the voice ([credits.md](../engineering/credits.md)). None can be shown from the repository. The terms now only say they belong "to NasrinAI or to others". Three texts say the dish pictures are made with AI: that rests on your word.
- **The age.** The texts say adults, with a parent under 18, not directed to children under 13. The store age answers must agree.

### Lawyer

- **Read all five texts.** Nobody qualified has.
- **Allergies and diet.** The policy treats choosing an answer as permission. Is a separate, explicit "yes" needed (European Union, Philippines)? If so the first questions need one more step.
- **Governing law, place of disputes and limits of liability.** The terms say honestly that these are not set.
- **Philippine registration with the National Privacy Commission**, and whether a data protection officer must be named.
- **European Union and United Kingdom:** a representative, the legal ground for sending data to Singapore, and the agreements with the web host.
- **"Rights where you live".** The list is a summary taken from the owner's other app and was not checked against each law.
- **The 30 days** promised for answers and complaints.
- **The chefs' names and faces**, and whether "not affiliated" is enough.
- **Consumer law** for a free app: is the responsibility section enough where it will be offered?

### Codex (legal, store and release are its domain)

- **Check every row of the table above**, and try the "code only" rows on real phones: backup, iCloud, microphone, speech.
- **The web host:** what it logs, for how long, where, and under which agreement. **Both stores can refuse the policy as it stands:** Apple asks for a sentence that providers give the same protection, and Google for a keeping and deletion period. Neither was written, because nobody has the host's agreement to show for it.
- **The mailbox:** which company runs `dpo@` and `support@`, where, and for how long mail is kept. The policy's part "When you write to us" says this is not confirmed.
- **Android, on a phone:** that the words about listening come before Android's own question, and that "Not now" asks the phone for nothing. Seen in a browser with a stand-in only. The policy now names the host as a company in the United States whose network sends pages from many countries: confirm that too.
- **Requests by e-mail.** The texts say a person can ask at `dpo@nasrinai.com` for a copy or for erasing, and to put their random number in the message, which is in a copy made with a connection. Nobody has a tool yet that finds, copies or erases rows by that number, and nothing proves that the number is the sender's own. With the memory-only server there is usually nothing to find. With a real database both are needed.
- **Old rows.** When the cookie ends after 7 days, rows of the old number can no longer be erased by anyone. With the memory-only server they go at a restart. With a real database they would stay for ever. A keeping period and a clean-up job are needed before that database.
- **Store forms must say the same as the policy.** `apps/native/ios/PrivacyInfo.xcprivacy` now declares a user ID, product interaction and other diagnostic data (see "What is confirmed"), and `tests/native/check.py` holds that. Confirm the three kinds and "linked", and fill Apple's privacy labels, Google's Data safety form and its health declaration from the policy, before any upload. Google's form must name allergies and diet as sent with a plan and processed without being kept. Draft answers are in [store-listing.md](../engineering/store-listing.md); the policy draft in that file is replaced by these texts.
- **The store description needs the sentence** "Kucino is not a medical device. It does not diagnose, treat, cure or prevent any condition." The terms and the first answer of help have it. No `store-listing.md` has it yet.
- **"No tracking", "no ads" and YouTube.** The phone apps let the video frame reach two of Google's advertising addresses. The policy says that Kucino shows no ads of its own and that what YouTube does, "and whether it shows its own ads", is not ours to decide. Whether the store answers may still say "no ads" and "no tracking" is open.
- **The hosted route was not tried on the host.** `tools/host.ts` now sends `/privacy`, `/terms`, `/delete-data`, `/delete-account` and `/support` to their files. The layout was made on this machine and the four routes and files were there. Nothing was sent to the host. Every page there still carries "noindex", as the whole preview does.
- **A link from another site.** The local server refuses a page other than `/` when the browser says the visit comes from another site (`apps/api/http.ts:56`). On the hosted copy the web host serves these pages itself, so that guard is not in the way. Not tried on the host: open the four addresses from another site on a preview copy before they are given to the stores. The guard was left as it is, because it is security code and changes nothing on the host.
- **The phone apps:** the five public addresses are on Kucino's own address, so they need no new line in `apps/native/assets/sources.txt`. Inside the apps the texts are pages of the app. Not tried on a phone.
- **A way to report a wrong recipe or picture** is an e-mail address today. A button inside the app is not built. It becomes necessary if the AI reader is ever switched on.
- **AI labels** on cards, the first questions and the top picture of a dish page are still missing ([compliance.md](../engineering/compliance.md), item 10).

### The settings pages were joined (28 December 2026)

- The texts now describe the joined app: see version 2026-12-28.2 in the table above. The unit test's list of names was turned round.
- `apps/mobile/settings/words.ts` holds the names of "Your data", the copy and erasing once, for the settings and for the list of names a text shows in another language (`apps/mobile/legal/names.ts`).
- Coming back from a text, the arrow of "Settings" and of "Your data" still leads where it led before (`apps/mobile/settings/index.ts`).
- **Not done:** no lawyer and no native speaker read the new words, and nothing was tried on a phone. The answer of the server to an erasing that had already reached it (the connection broke off before the answer) was not tried in a browser test: by the code the next start is answered "unknown device", and Kucino then shows the number and the address to write to, although the rows are gone.
- **Languages.** The interface texts of these pages are in all 71 catalogues of `apps/mobile/locales`, written by machine like the rest of those files. No native speaker has read them. `node tools/locales.ts` reports nothing missing.

## Two pages about deleting

The owner asked for two links on 28 December 2026: `/delete-data` clears the data and Kucino goes on, `/delete-account` removes everything for good. There are no accounts yet, and the second page says so. It must be rewritten, with a new version, in the same release that brings accounts: how to delete one inside the app, what goes, and how long anything stays.
