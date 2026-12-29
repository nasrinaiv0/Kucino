# Store pack: files, forms and rules

Everything App Store Connect and Google Play Console ask for when Kucino is listed: texts, [privacy answers](#privacy-answers), [the other forms](#the-other-forms) and [review rules](#review-rules). The owner's steps, in order, are in [OWNER.md](OWNER.md).

**These are drafts.** Nothing here has been sent to a store, and nothing is sent by itself. No lawyer has read any of it. The answers describe the code in this repository. Nobody has looked into a signed build or at what it sends, and the iPhone app has never run. Store rules were read on 27 December 2026: Apple's on its own pages, Google's only in search summaries, because its pages could not be opened. Where an answer rests on memory, it says so.

## Where each file goes

**App Store Connect**, on the page of the app version:

| File | Field |
| --- | --- |
| `listing/app-store/name.txt` | Name (30 letters) |
| `listing/app-store/subtitle.txt` | Subtitle (30) |
| `listing/app-store/promotional-text.txt` | Promotional Text (170) |
| `listing/app-store/keywords.txt` | Keywords (100) |
| `listing/app-store/description.txt` | Description (4,000) |
| `listing/app-store/whats-new.txt` | What's New in This Version. Apple asks for it from the second version on |
| `listing/app-store/review-notes.txt` | App Review Information, Notes. Leave *Sign-in required* unticked |

The App Store icon comes from the uploaded build. Type these in by hand:

| Field | Value |
| --- | --- |
| Primary category | Food & Drink |
| Privacy Policy URL | `https://kucino.nasrinai.com/privacy` |
| Support URL | `https://kucino.nasrinai.com/support` |
| Price | Free to download. Two in-app purchases, the monthly and the yearly plan, once they exist in the store: [the owner's clicks](../docs/engineering/store-listing.md#in-app-purchases-the-two-plans). Their prices are set in the two consoles and written nowhere here |
| Copyright | The year and the legal name of the owner of Kucino. **Missing**: the owner gives the legal name |
| Contact for App Review | A name, a telephone number and an e-mail of the owner's. Not kept in this public repository |
| Custom License Agreement | Leave empty. Apple's standard agreement then applies next to our own terms |

**Google Play Console**, under the main store listing:

| File | Field |
| --- | --- |
| `listing/google-play/title.txt` | App name (30 letters) |
| `listing/google-play/short-description.txt` | Short description (80) |
| `listing/google-play/full-description.txt` | Full description (4,000) |
| `listing/google-play/whats-new.txt` | Release notes, on the page of the release (500) |
| `google-play/icon.png` | App icon, 512 × 512. Cut from the owner's icon in the iPhone app |

Category: Food & Drink. Privacy policy: `https://kucino.nasrinai.com/privacy`. Data deletion: `https://kucino.nasrinai.com/delete-data`. Account deletion: `https://kucino.nasrinai.com/delete-account` (it says there is no account yet). E-mail for the listing: `support@nasrinai.com`.

`node tools/store.ts` holds every text to its limit and to the wording rules below. `tests/unit/store.test.ts` runs it.

### What the texts must keep to

- They say what is true today. Change them when the app changes.
- No chef's name. No "certified" and no health promise. "AI" only in "made with AI": the app makes nothing with AI while it runs.
- Nothing about an account, a sign-in or a paid plan, except that there is none.
- Apple's texts name no other phone platform (rule 2.3.10).
- Google's full description says that Kucino is not a medical device and tells people to ask a healthcare professional.
- The texts are English. The app offers 74 languages, 71 of them machine translated, so listing more languages in a store needs a native reader first.

### Pictures: missing

No screenshots exist. They must be photographs of the finished version, never drawings, and without a chef's name or a real person's data.

| Store | What | Size |
| --- | --- | --- |
| Apple | iPhone, large | 1320 × 2868 |
| Apple | iPad 13-inch. The app is built for iPad too, so Apple asks for these | 2064 × 2752 |
| Google | Phone, 2 to 8 | 1440 × 2560 |
| Google | 7-inch and 10-inch tablet | 2560 × 1440 |
| Google | Feature graphic | 1024 × 500 |

The sizes are the ones in the owner's Vayad pack. They were not read on the consoles for Kucino. Each console refuses a wrong size at upload.

## Privacy answers

Both stores publish these answers beside the listing, so they have to match the build that is uploaded and the policy at `/privacy`.

**The two stores do not mean the same by "collect".**

- **Apple** counts data as collected when it leaves the device and we, or a company working for us, can read it for longer than it takes to answer the request. Data that only passes through is not collected ([Apple's definitions](https://developer.apple.com/app-store/app-privacy-details/), read on its page).
- **Google** counts everything that leaves the device. Data that only passes through still goes into the form, marked as *processed ephemerally* (read in a search summary of [Google's help page](https://support.google.com/googleplay/android-developer/answer/10787469), not on the page).

So allergies and diet are in Google's form and not in Apple's. Both answers are right only while the server keeps none of them.

### Apple: App Privacy

`apps/native/ios/PrivacyInfo.xcprivacy` lists the same four types, and `tests/native/check.py` holds the two together.

- **Do you or your partners collect data?** Yes.
- **Is any of it used for tracking?** No. There is no advertising or analytics code, and `NSPrivacyTracking` is false. See [what stays open](#what-stays-open-for-codex).
- **What is every type below used for?** App Functionality, and nothing else.

| Data type | Linked to the person | What it is | Why this answer |
| --- | --- | --- | --- |
| Product Interaction | Yes, to be careful | Hearts, the step and timers of cooking in progress, and cooked dishes with their time and portions | The server keeps them so they can be shown again, which is longer than one request (`apps/api/store.ts`). There is no name or e-mail, but they are kept under a number that belongs to one person's app, and Apple's own examples of unlinked data take such a number away first |
| User ID | Yes | A random number. The app holds a random key in a cookie for 7 days, and the server keeps a hash of it | It is sent with every request and kept beside the rows above (`apps/api/http.ts`) |
| Other Diagnostic Data | Yes, to be careful | The web host's own record of a request: internet address, time and path | Our code writes no log. A web host keeps one, and the host works for us. The host is Vercel: the log it shows us is kept for one day, and it names no period for its own records of addresses (`content/legal/documents.json`) |
| Purchase History | Yes | Which of the two plans a person bought, until when it runs, and the store's number of the purchase | The server keeps it beside the person who is signed in, so the plan can be honoured on every device (`apps/api/shop`). No card, no bank and no amount: the store takes the money and tells us none of that. The code is in the build from now on, so the answer is given now, though nothing is sold until the plans exist in the store |

Answer **No** to the rest, for these reasons:

| Data | Why it is not collected, in Apple's meaning |
| --- | --- |
| Allergies, diet, foods left out (Health, and Sensitive Info for a diet kept for belief) | Sent with each request for a plan so the server can do the sums. The code neither stores nor logs them (`apps/api/server.ts`). They are kept on the device only |
| Budget, household, own prices, the hour, and the country worked out from the time zone | The same. No position is ever read |
| Words typed to the plan page (Other User Content) | The same |
| Voice (Audio Data) | The phone turns speech into words on the device. No sound is sent (`Voice.swift`, `requiresOnDeviceRecognition`) |
| Saved recipes and looks in iCloud | They go to the person's own iCloud. We cannot read them. Off unless the build carries the entitlement |
| Name, e-mail, telephone, contacts, photos, camera, location, advertising number | Never asked for |

Change the answers before a build or a server setting that does one of these. The AI reader is a setting of the web host (`KUCINO_READER`, `apps/api/reader.ts`), so it can change with no upload; nobody here has looked at the host's settings:

| When Kucino… | Also declare |
| --- | --- |
| keeps or logs allergies or diet on the server, in a database, a log line or an error report | Health, and Sensitive Info |
| switches on the outside AI reader for the plan page | Other User Content, and name the company in the policy. Rule 5.1.2(i) wants a yes from each person first |
| adds an account | Email Address or whatever it asks for, and account deletion (rule 5.1.1(v)) |
| adds crash or usage reporting | Crash Data, Performance Data, and the company in the policy |
| sells anything besides the two plans | Look at Purchase History again |

### Google: Data safety

- **Does the app collect or share data?** It collects. We answer **No** for sharing: the web host works for us. YouTube is the open point below.
- **Is all data encrypted in transit?** Yes. The store build allows no plain connection (`apps/native/android/build.py` writes `cleartextTrafficPermitted="false"`).
- **How do people create an account?** They do not. There is none.
- **Can people ask for their data to be deleted?** Yes: *Erase my data* in Settings, and `https://kucino.nasrinai.com/delete-data`. It is live since 28 December.
- **What is every type below used for?** App functionality.

| Data type | Collected | Only processed for a moment | Required or optional | What it is | Why this answer |
| --- | --- | --- | --- | --- | --- |
| Health info | Yes | Yes | Optional | Allergies, diet and foods left out | They leave the phone with each request for a plan, and Google counts that. The server uses them for the sums and neither stores nor logs them (`apps/api/server.ts`). Google's list does not name allergies or diet; Health info is the careful choice. Nobody has to answer the questions |
| Other user-generated content | Yes | Yes | Optional | Words typed to the plan page | The same: sent with the request, read by fixed rules, not kept |
| Other info (Personal info) | Yes | Yes | Optional | Budget, household, own prices, the hour and the country worked out from the time zone | The same. No type fits well. **Codex decides** whether this row is needed |
| App interactions (App activity) | Yes | No | Optional | Hearts, cooking in progress and cooked dishes | Kept on the server so they can be shown again (`apps/api/store.ts`). The app works without a heart or a cooked dish |
| Device or other IDs | Yes | No | Required | The random number | Kept beside the rows above, and sent with every request (`apps/api/http.ts`). No account, name or advertising number |
| Purchase history (Financial info) | Yes | No | Optional | Which plan was bought, until when, and Google's token for the purchase | Kept on the server beside the person who is signed in (`apps/api/shop`). Nobody has to buy a plan |
| Diagnostics (App info and performance) | Yes, to be careful | No | Required | The web host's record of requests: internet address, time and path | Our code writes no log, but a web host keeps one. The host is Vercel: the log it shows us is kept for one day, and it names no period for its own records of addresses (`content/legal/documents.json`) |

Answer **No** to location, contacts, photos and videos, files, calendar, messages, web browsing and installed apps. Under financial info only *Purchase history* is yes; payment info, credit score and other financial info are no: Google Play takes the money and tells us nothing of the card. Answer **No** to audio: `RECORD_AUDIO` is asked for, but speech is turned into words on the phone (`Voice.java`, `createOnDeviceSpeechRecognizer`) and no sound is sent. **Not tried on a phone.**

### What stays open for Codex

- **YouTube against "no tracking".** A cooking video plays in YouTube's own player. Nothing is asked of YouTube until someone presses play. Then the frame may reach youtube.com, googlevideo.com and others, and **two advertising addresses of Google's**: `static.doubleclick.net` and `googleads.g.doubleclick.net` (`apps/native/ios/Network.json`, `apps/native/android/Navigation.java`). Apple says that data collected by web content in an app has to be declared. Three ways out: block the two addresses and prove on a phone that videos still play; or declare what YouTube collects, with tracking; or open videos in the browser. Until one is chosen, "No tracking", Google's "not shared" and the ads answer are not certain.
- **The host's log.** If the host keeps nothing, the Diagnostics rows can go.
- **Linked or not.** "Yes, to be careful" may be more than Apple asks of data kept under a random number with no account.
- **A real database.** The hosted copy keeps hearts and cooked dishes in memory and forgets them at a restart. The answers above already describe a server that keeps them.
- **The cookie ends after 7 days.** The rows of the old number then stay on a server with a database, and *Erase my data* can no longer reach them. A policy cannot honestly promise erasure until old rows are removed by a rule.

## The other forms

### Google: Health apps declaration

Every app has to fill it in. Tick **Nutrition and Weight Management** and nothing under Medical. Google names planning meals, managing diets and specific dietary needs under it, which is what the plan page, the diet choice, the allergy warnings and the nutrition estimates do. Kucino reads no sensor, keeps no health record and connects to no health service. The full description carries the sentence Google asks of such apps. (Read in search summaries, not on Google's page.)

### Google: the rest of App content

| Form | Answer |
| --- | --- |
| Privacy policy | `https://kucino.nasrinai.com/privacy` |
| App access | All of the app works without a sign-in |
| Ads | Kucino has no advertising code. A YouTube video may carry YouTube's adverts, so **Yes** is the careful answer until Codex decides the point above |
| Content rating | No violence, fear, sexual content, gambling or bad language. No talk between people and nothing people write is shown to others. Hearts are counts. Yes to references to alcohol: wine, beer and rum are ingredients in some recipes |
| Target audience | 18 and over. The terms say Kucino is made for adults |
| News, government, financial features | No |
| Advertising ID | **No.** The form is asked of every app that aims at Android 13 or later. The manifest asks for no `AD_ID` permission and the app has no advertising code. See the YouTube point above. (From memory of the console, not from the rules that were read) |

### Apple: Content Rights

Under App Information, App Store Connect asks whether the app contains, shows or reaches third-party content. Answer **Yes**: cooking videos play in YouTube's player, and chefs' names and pictures are shown. It then asks whether you hold the rights to that content or may otherwise use it. Only the owner can answer that, and it has to be a true yes before review: see rule 5.2 below. (From memory of the form, not from the rules that were read.)

### Apple: age rating

Apple asked every app to answer its new questions by 31 January 2026. Only part of that page could be read, so answer from the form as it is today.

| Question | Answer |
| --- | --- |
| Violence, fear, sexual content, bad language, gambling, contests | None |
| Alcohol, tobacco or drug use or references | Infrequent or mild: wine, beer and rum as ingredients |
| Medical or treatment information | None. Kucino gives no advice |
| Health or wellness topics, if the form asks | Yes: nutrition estimates and allergy warnings |
| Unrestricted web access | No. The app opens only its own site. A listed source opens in the browser after a question |
| User-generated content, messaging, chat | No |
| Advertising | None of our own. Say that YouTube videos may carry adverts, if the form asks about third parties |
| AI that makes text, pictures or sound for the person, if the form asks | No. Pictures were made beforehand, and plans come from fixed rules |
| Age category | Not applicable. Not *Made for Kids* |
| Parental controls, age checks in the app | None |

### Apple: encryption

`ITSAppUsesNonExemptEncryption` is false in `Info.plist`, so App Store Connect should not ask. If it does: the app uses only the encryption of the system, which is HTTPS and the browser's own for the offline copy. It has none of its own, so no document is needed. (From memory. Apple's export page was not read.)

## Review rules

What a reviewer is likely to check, and where Kucino stands. **Missing** means do not submit yet.

### App Store ([guidelines](https://developer.apple.com/app-store/review/guidelines/))

| Rule | What it asks | Where Kucino stands |
| --- | --- | --- |
| 1.2 | Apps where people post content, and AI content apps, filter it, take reports and show a contact | Nobody posts anything. Hearts are counts. Nothing is generated while the app runs. **Missing** only if the outside AI reader is switched on: a way to report an answer |
| 1.4.1 | Health information must be accurate, and people are reminded to ask a doctor | Allergy warnings and nutrition are marked as estimates. The description says to read the label and to ask a doctor |
| 2.1(a) | A finished app with working links and a live server | **Missing**: the iPhone app has never been built by Xcode or run on a device. The live site must carry this release. The server forgets hearts at a restart |
| 2.3.1 | No hidden features, and the texts describe the app | The tab is called "AI Plan" while fixed rules make the plan. The review notes say so. A plainer tab name would remove the question |
| 2.3.3 | Screenshots show the app in use | **Missing**: no screenshots |
| 2.3.6 | Honest age rating | Answers above |
| 2.3.7 | Name of 30 letters at most | Met, checked by `tools/store.ts` |
| 2.3.10 | Name no other phone platform, in the texts and in the app | Texts: met, checked. **Not checked**: the pages of the app and the legal pages |
| 2.5.6 | Web content is shown with WebKit | Met, `WKWebView` |
| 2.5.14 | Ask before recording, and show that it is on | iOS asks after *Talk* is pressed, and the page says "Listening". Not tried on a phone |
| 3.1.1 | Sell digital things only by in-app purchase, and offer a way to restore | The two plans are sold with StoreKit 2 and with nothing else (`Shop.swift`); `restore` is one of the orders of the channel. **Not tried**: no purchase was ever made, and the plan page with its *Restore* button is other work |
| 3.1.2 | A subscription works on all the person's devices, and the page says what one gets before asking | The plan is kept on the server for the person signed in. The wording of the plan page is other work, and Schedule 2 of the agreement asks for the length, the price and links to the terms and the privacy policy on it |
| 4.2 | More than a website in a frame | **The highest risk.** See [OWNER.md](OWNER.md#risks) |
| 5.1.1(i) | Privacy policy in App Store Connect and easy to reach in the app | **Missing** until `/privacy` is live and the page in the app is merged. On 27 December the address answered "not found" |
| 5.1.1(ii) | A yes before data is collected, and a way to take it back | The microphone asks. Hearts are a press of the person's own. *Erase my data* takes everything back |
| 5.1.1(v) | Apps with accounts let people delete them | No account. *Erase my data* is there all the same |
| 5.1.1(ix) | Apps that need sensitive information should come from a company | **Open**: is the Apple account a company's or a person's? |
| 5.1.2(i) | Name any outside AI company and ask first | None receives anything while the web host has no `KUCINO_READER` set. That is a server setting, not part of a build, and was **not checked** at the host. [OWNER.md](OWNER.md) asks the owner to look before review |
| 5.1.3(ii) | No health information in iCloud | Met in code. The iCloud copy holds saved recipes and looks only, and the backup leaves the answers out. Not tried on a phone |
| 5.2 | Only content we may use | **Open** for the owner: chefs' names and pictures in the app, the recipe book, and AI-made pictures (`docs/engineering/credits.md`) |
| Upload | Built with Xcode 26 or later and an iOS 26 SDK; a privacy file | Xcode 27.2 is pinned in both pipelines, and `check_ipa.py` refuses an older one. The privacy file is in the app |

### Google Play

Read in search summaries, not on Google's pages. Read the linked page before you answer.

| Policy | What it asks | Where Kucino stands |
| --- | --- | --- |
| [Target API level](https://support.google.com/googleplay/android-developer/answer/11926878) | New apps aim at Android 16 (API 36) | Met: bundletool reads 36 from the bundle. It is compiled against API 35 and was **not tried** on Android 16 |
| [16 KB pages](https://developer.android.com/guide/practices/page-sizes) | Native libraries support 16 KB pages | Met: the bundle holds Java code only |
| [User data](https://support.google.com/googleplay/android-developer/answer/10144311) | A privacy policy, in the console and in the app | **Missing** until `/privacy` is live and the page in the app is merged |
| User data, microphone | A clear explanation in the app before the system asks | **Missing**: a press on *Talk* leads straight to Android's question. One screen before it has to say that the phone listens only after *Talk* and that no sound leaves it |
| [Health apps](https://support.google.com/googleplay/android-developer/answer/14738291) | The declaration, and the "not a medical device" sentence | Category above. The sentence is in the description, checked |
| [AI-generated content](https://support.google.com/googleplay/android-developer/answer/13985936) | Apps that generate content take reports in the app | Kucino only shows pictures made beforehand. **Missing** only if the reader is switched on |
| [Spam and web views](https://support.google.com/googleplay/android-developer/answer/9899034) | No app that only shows a website without the owner's leave | It is the owner's own site, with voice, haptics and an error screen in the app. Keep proof that the site is the owner's |
| Data deletion | The form asks how people delete their data | *Erase my data*, and `/delete-data`, live since 28 December |
| [Testing](https://support.google.com/googleplay/android-developer/answer/14151465) | A new personal account tests with 12 people for 14 days first | **Open**: which kind of account is it? |
| Large screens | From April 2027 apps fill a folded and unfolded screen | The app follows the screen and locks nothing. Not tried on a foldable |

## Notes for App Review

`listing/app-store/review-notes.txt`. They say what is native, that there is no account, what was made with AI, how the voice works and that the content is the live site. **Try every sentence on a real iPhone before pasting them**, and take out what does not hold: they were written from the code, and the iPhone app has never run.
