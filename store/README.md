# Store pack: files, forms and rules

Everything App Store Connect and Google Play Console ask for when Kucino is listed: texts, [privacy answers](#privacy-answers), [the other forms](#the-other-forms) and [review rules](#review-rules). The owner's steps, in order, are in [OWNER.md](OWNER.md).

**These are drafts.** Nothing here has been sent to a store, and nothing is sent by itself. No lawyer has read any of it. The answers describe the code in this repository. Nobody has looked into a signed build or at what it sends, and neither app has run on a phone. Apple's rules were read again on its own pages on 29 December 2026, and so were Google Play's, on support.google.com and developer.android.com. Each point links to its page. Where an answer rests on memory, it says so.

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
| `listing/app-store/plans/…` | **Only on the day plans are sold**, in place of the file of the same name. See [The day plans are sold](#the-day-plans-are-sold) |

The App Store icon comes from the uploaded build. Type these in by hand:

| Field | Value |
| --- | --- |
| Primary category | Food & Drink |
| Privacy Policy URL | `https://kucino.nasrinai.com/privacy` |
| Support URL | `https://kucino.nasrinai.com/support` |
| Price | Free to download. Two in-app purchases, the monthly and the yearly plan, once they exist in the store: [the owner's clicks](../docs/engineering/store-listing.md#in-app-purchases-the-two-plans). Their prices are set in the two consoles and written nowhere here |
| Copyright | The year and the legal name of the owner of Kucino. **Missing**: the owner gives the legal name |
| Contact for App Review | A name, a telephone number and an e-mail of the owner's. Not kept in this public repository |
| License Agreement (*General → App Information → General Information*) | Leave as it is. Apple's standard agreement then applies next to our own terms. **Apple shows no link to it by itself on the product page** ([read on 29 December](https://developer.apple.com/help/app-store-connect/manage-app-information/provide-a-custom-license-agreement)), so the description carries one, in every language: `Terms of Use (EULA): …/stdeula/`. `tools/store.ts` refuses an Apple description without that line |

**Google Play Console**, under the main store listing:

| File | Field |
| --- | --- |
| `listing/google-play/title.txt` | App name (30 letters) |
| `listing/google-play/short-description.txt` | Short description (80) |
| `listing/google-play/full-description.txt` | Full description (4,000) |
| `listing/google-play/whats-new.txt` | Release notes, on the page of the release (500) |
| `listing/google-play/plans/…` | Only on the day plans are sold, as above. Google's texts need no link to Apple |
| `google-play/icon.png` | App icon, 512 × 512. Cut from the owner's icon in the iPhone app |

Category: Food & Drink. Privacy policy: `https://kucino.nasrinai.com/privacy`. Data deletion: `https://kucino.nasrinai.com/delete-data`. Account deletion: `https://kucino.nasrinai.com/delete-account` (it says there is no account yet). E-mail for the listing: `support@nasrinai.com`.

`node tools/store.ts` holds every text to its limit and to the wording rules below. `tests/unit/store.test.ts` runs it.

### What the texts must keep to

- They say what is true today. Change them when the app changes.
- No chef's name. No "certified" and no health promise. "AI" only in "made with AI": the app makes nothing with AI while it runs.
- Today: nothing about an account, a sign-in or a paid plan, except that there is none.
- **On the day signing in opens, before anything is sold**, "No account. Nothing to buy." is half wrong. Write instead: "You can use it without an account. Nothing to buy."
- The texts in `plans`: the name and length of each plan, what one gets, that it renews and how to cancel. Never "nothing to buy".
- **No price, in any text.** Only the store shows it (Apple's rule 2.3.7, and the owner's own).
- Every description links to our terms and our privacy policy. Apple's also links to Apple's agreement.
- Apple's texts name no other phone platform (rule 2.3.10).
- Google's full description carries Google's own sentence, word for word: "not a medical device and does not diagnose, treat, cure, or prevent any medical condition", and tells people to ask a healthcare professional ([Health Content and Services](https://support.google.com/googleplay/android-developer/answer/12261419)).
- The texts are English. The app offers 74 languages, 71 of them machine translated, so listing more languages in a store needs a native reader first.

### The day plans are sold

Everything on this list changes on the same day. One left behind is a refusal.

| What | Who |
| --- | --- |
| The files in the two folders `plans` replace the ones of the same name | Owner pastes |
| [Terms](../docs/legal/README.md#prepared-for-the-day-plans-are-sold) with the part "Plans and paying", and the sentences of the other texts that name no payment | A lawyer reads, the owner says yes, then Claude publishes |
| **A demo account for the reviewer.** Rule 2.1(a) asks for one as soon as something needs signing in. Kucino sends a code by e-mail, and the reviewer cannot open our mailbox. Google asks for the same and rules out one-time codes: the login has to be "reusable" and "accessible at all times". **Nothing is built for this yet.** The way that satisfies both: one review address with a fixed code of its own, which opens an account with nothing in it. A mailbox whose password goes into the notes would do for Apple only | Owner decides, Claude builds |
| **That account goes on the table of testers.** The reviewer buys without money, in Apple's test surroundings, and our server refuses such a purchase from everybody else (`shop_sandbox`). Without this the reviewer's purchase fails and the app is refused | Owner, one line in Supabase: [Testers](../docs/engineering/store-listing.md#on-the-web-host-vercel) |
| *Sign-in required*: tick it, and enter the demo account | Owner |
| Both subscriptions, each with a review picture and a note ([below](#the-review-picture-and-note-of-each-plan)), chosen on the version page | Owner |
| App Privacy: add **Email Address** and, if the week is kept, **Other User Content**. The branch `work/legal-in` has the answers and the iPhone's privacy file | Owner types them in |
| Play Console: *Sign-in details* gets a demo account that already has a plan, *Data safety* the e-mail address, and the address for deleting an account | Owner |

#### The review picture and note of each plan

App Store Connect asks for both at each subscription, under *Review Information*. The picture is a photograph of the plan page in the iPhone app with that plan chosen and the store's price on it. It is not shown to anybody but the reviewer. **It cannot be made yet**: the price comes from the store, so the products have to exist first. Take it on the test iPhone. The note:

> Found under Me, Kucino Premium. It gives all of Kucino without limits on every device where the person signs in. Please use the demo account from App Review Information: our server takes test purchases from that account only. Restore purchase and Manage plan are on the same page.

### Pictures: missing

No screenshots exist. They must be photographs of the finished version, never drawings, and without a chef's name or a real person's data.

| Store | What | Size |
| --- | --- | --- |
| Apple | iPhone, large | 1320 × 2868 |
| Apple | iPad 13-inch. The app is built for iPad too, so Apple asks for these | 2064 × 2752 |
| Google | Phone, 2 to 8 | 1440 × 2560 |
| Google | 7-inch and 10-inch tablet | 2560 × 1440 |
| Google | Feature graphic | 1024 × 500 |

Apple's two sizes were read on [its page](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications) on 29 December. Google's are from the owner's Vayad pack. Each console refuses a wrong size at upload.

## Privacy answers

Both stores publish these answers beside the listing, so they have to match the build that is uploaded and the policy at `/privacy`.

**The two stores do not mean the same by "collect".**

- **Apple** counts data as collected when it leaves the device and we, or a company working for us, can read it for longer than it takes to answer the request. Data that only passes through is not collected ([Apple's definitions](https://developer.apple.com/app-store/app-privacy-details/), read on its page).
- **Google** counts everything that leaves the device. Data that only passes through still goes into the form, marked as *processed ephemerally* ([Google's page](https://support.google.com/googleplay/android-developer/answer/10787469), read on 29 December: it "needs to be included in your form response, but … will not be disclosed" on the listing).

So allergies and diet are in Google's form and not in Apple's. Both answers are right only while the server keeps none of them.

### Apple: App Privacy

`apps/native/ios/PrivacyInfo.xcprivacy` lists the same four types, and `tests/native/check.py` holds the two together.

- **Do you or your partners collect data?** Yes.
- **Is any of it used for tracking?** No. There is no advertising or analytics code, and `NSPrivacyTracking` is false. See [what stays open](#what-stays-open).
- **What is every type below used for?** App Functionality, and nothing else.

| Data type | Linked to the person | What it is | Why this answer |
| --- | --- | --- | --- |
| Product Interaction | Yes, to be careful | Hearts, the step and timers of cooking in progress, and cooked dishes with their time and portions | The server keeps them so they can be shown again, which is longer than one request (`apps/api/store.ts`). There is no name or e-mail, but they are kept under a number that belongs to one person's app, and Apple's own examples of unlinked data take such a number away first |
| User ID | Yes | A random number. The app holds a random key in a cookie for 7 days, and the server keeps a hash of it | It is sent with every request and kept beside the rows above (`apps/api/http.ts`) |
| Other Diagnostic Data | Yes, to be careful | The web host's own record of a request: internet address, time and path | Our code writes no log. A web host keeps one, and the host works for us. The host is Vercel: the log it shows us is kept for one day, and it names no period for its own records of addresses (`content/legal/documents.json`) |
| Purchase History | Yes | On the day plans are sold: which of the two plans a person bought, until when it runs, and the store's number of the purchase | The server keeps it beside the person who is signed in, so the plan can be honoured on every device (`apps/api/shop`). No card, no bank and no amount: the store takes the money and tells us none of that. The code is in the build from now on, so the answer is given now, though nothing is sold until the plans exist in the store |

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
| opens signing in (built, off today) | Email Address, linked, for the app to work. The week plan is then kept too: Other User Content. Deleting the account is built (rule 5.1.1(v)) |
| adds crash or usage reporting | Crash Data, Performance Data, and the company in the policy |
| sells anything besides the two plans | Look at Purchase History again |

### Google: Data safety

- **Does the app collect or share data?** It collects. We answer **No** for sharing. The web host works for us, and Google names "a cloud provider hosting user data from your app" as such a service. A video starts only when somebody presses play, and Google's form leaves out what is passed on by "a specific user-initiated action, where the user reasonably expects the data to be shared" ([Data safety](https://support.google.com/googleplay/android-developer/answer/10787469)). Whether that covers YouTube's advertising addresses is our reading, not Google's word.
- **Is all data encrypted in transit?** Yes. The store build allows no plain connection (`apps/native/android/build.py` writes `cleartextTrafficPermitted="false"`).
- **How do people create an account?** Today they do not. On the day signing in opens: with an e-mail address and a code, and `https://kucino.nasrinai.com/delete-account` is the address for deleting it.
- **Can people ask for their data to be deleted?** Yes: *Erase my data* in Settings, and `https://kucino.nasrinai.com/delete-data`. It is live since 28 December.
- **What is every type below used for?** App functionality.

| Data type | Collected | Only processed for a moment | Required or optional | What it is | Why this answer |
| --- | --- | --- | --- | --- | --- |
| Health info | Yes | Yes | Optional | Allergies, diet and foods left out | They leave the phone with each request for a plan, and Google counts that. The server uses them for the sums and neither stores nor logs them (`apps/api/server.ts`). Google's list says "information about a user's health, such as medical records or symptoms" and does not name allergies or diet; Health info is the careful choice. Google also has "Political or religious beliefs", and *halal-friendly* can be read as one: tick it too, in the same way, to be careful. Nobody has to answer the questions |
| Other user-generated content | Yes | Yes | Optional | Words typed to the plan page | The same: sent with the request, read by fixed rules, not kept |
| Other info (Personal info) | Yes | Yes | Optional | Budget, household, own prices, the hour and the country worked out from the time zone | The same. No type fits well. **Open**: whether this row is needed |
| Email address (Personal info) | From the day signing in opens | No | Optional | The address somebody signs in with | Google's page: declare it for **Account management** as well as App functionality |
| App interactions (App activity) | Yes | No | Optional | Hearts, cooking in progress and cooked dishes | Kept on the server so they can be shown again (`apps/api/store.ts`). The app works without a heart or a cooked dish |
| Device or other IDs | Yes | No | Required | The random number | Kept beside the rows above, and sent with every request (`apps/api/http.ts`). No account, name or advertising number |
| Purchase history (Financial info) | Yes | No | Optional | Which plan was bought, until when, and Google's token for the purchase | Kept on the server beside the person who is signed in (`apps/api/shop`). Nobody has to buy a plan |
| Diagnostics (App info and performance) | Yes, to be careful | No | Required | The web host's record of requests: internet address, time and path | Our code writes no log, but a web host keeps one. The host is Vercel: the log it shows us is kept for one day, and it names no period for its own records of addresses (`content/legal/documents.json`) |

Answer **No** to location, contacts, photos and videos, files, calendar, messages, web browsing and installed apps. Under financial info only *Purchase history* is yes; payment info, credit score and other financial info are no: Google Play takes the money and tells us nothing of the card. Answer **No** to audio: `RECORD_AUDIO` is asked for, but speech is turned into words on the phone (`Voice.java`, `createOnDeviceSpeechRecognizer`) and no sound is sent. **Not tried on a phone.**

### What stays open

- **YouTube against "no tracking".** A cooking video plays in YouTube's own player. Nothing is asked of YouTube until someone presses play. Then the frame may reach youtube.com, googlevideo.com and others, and **two advertising addresses of Google's**: `static.doubleclick.net` and `googleads.g.doubleclick.net` (`apps/native/ios/Network.json`, `apps/native/android/Navigation.java`). Apple says that data collected by web content in an app has to be declared. Three ways out: block the two addresses and prove on a phone that videos still play; or declare what YouTube collects, with tracking; or open videos in the browser. Until one is chosen, "No tracking", Google's "not shared" and the ads answer are not certain. Apple's page, read on 29 December: "Data collected via web traffic must be declared, unless you are enabling the user to navigate the open web." **The owner decides.** The safest is to open videos in the browser or in YouTube's own app.
- **The host's log.** If the host keeps nothing, the Diagnostics rows can go.
- **Linked or not.** "Yes, to be careful" may be more than Apple asks of data kept under a random number with no account.
- **A real database.** The hosted copy keeps hearts and cooked dishes in memory and forgets them at a restart. The answers above already describe a server that keeps them.
- **The cookie ends after 7 days.** The rows of the old number then stay on a server with a database, and *Erase my data* can no longer reach them. A policy cannot honestly promise erasure until old rows are removed by a rule.

## The other forms

### Google: Health apps declaration

Every app has to fill it in. Tick **Nutrition and Weight Management** and nothing under Medical. Google names planning meals, managing diets and specific dietary needs under it, which is what the plan page, the diet choice, the allergy warnings and the nutrition estimates do. Kucino reads no sensor, keeps no health record and connects to no health service. The full description carries the sentence Google asks of such apps. ([Health apps declaration](https://support.google.com/googleplay/android-developer/answer/14738291), read on 29 December. *Monitor and improve → Policy and programs → App content → Health apps → Start*.)

### Google: the rest of App content

| Form | Answer |
| --- | --- |
| Privacy policy | `https://kucino.nasrinai.com/privacy` |
| Sign-in details (once called *App access*) | Today: all of the app works without one. From the plan day: a demo account that is **reusable, never runs out and needs no one-time code**, and that has a plan ([Google's requirements](https://support.google.com/googleplay/android-developer/answer/15748846)) |
| Ads | Kucino has no advertising code. Google's [examples of "contains ads"](https://support.google.com/googleplay/android-developer/answer/9859455) are banners, ads inside a feed and ads for one's own apps. They say nothing of a YouTube player. **Yes** is the careful answer, and puts "Contains ads" on the listing. The owner decides |
| [Content rating](https://support.google.com/googleplay/android-developer/answer/9859655) | No violence, fear, sexual content, gambling or bad language. No talk between people and nothing people write is shown to others. Hearts are counts. Yes to references to alcohol: ingredients of 32 dishes. Three mixed drinks come with the North American menu. Answer again when the dishes change enough to change an answer: Google asks for that |
| [Target audience](https://support.google.com/googleplay/android-developer/answer/9867159) | 18 and over, and nothing else. The terms say Kucino is made for adults. The page then offers *Restrict Minor Access*. Google [requires it](https://support.google.com/googleplay/android-developer/answer/16302250) only of gambling, dating and talking to strangers, so Kucino may leave it off. With it on, people under 18 cannot get the app at all, and our terms allow them with a parent |
| News, government, financial features | No |
| Advertising ID | **No.** The form is asked of every app that aims at Android 13 or later. The manifest asks for no `AD_ID` permission and the app has no advertising code. See the YouTube point above. (From memory of the console, not from the rules that were read) |

### Apple: Content Rights

Under App Information, App Store Connect asks whether the app contains, shows or reaches third-party content. Answer **Yes**: cooking videos play in YouTube's player, and chefs' names and pictures are shown. It then asks whether you hold the rights to that content or may otherwise use it. Only the owner can answer that, and it has to be a true yes before review: see rule 5.2 below. (From memory of the form, not from the rules that were read.)

### Apple: age rating

Under *App Information → Age Ratings → Set Up Age Ratings*. Apple's [list of questions and what follows from each](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions) was read on 29 December 2026. **With these answers the result is 13+.**

| Question | Answer | Gives |
| --- | --- | --- |
| Violence, fear, sexual content, bad language, gambling, contests | None | |
| Alcohol, tobacco or drug use or references | **Infrequent**, as we read it: wine, beer and spirits as ingredients. `content/menu/diet.json` marks 32 dishes cooked with alcohol. Three mixed drinks, for adults, come with the North American menu. Apple gives no number for "frequent", which would give 18+. **The owner decides**; look again when more drinks are added | 13+ |
| Medical or treatment information | None. Kucino gives no advice | |
| Health or wellness topics | **Yes**: nutrition estimates and planning what to eat | 9+ |
| Unrestricted web access | No. The app opens only its own site. A listed source opens in the browser after a question | |
| User-generated content, messaging, chat | No | |
| Advertising | None of our own. A YouTube video may carry adverts, so **Yes** is the careful answer until the YouTube point is decided | |
| Parental controls, age checks in the app | None | |
| Age category | Not applicable. Not *Made for Kids* | |

Our terms say that Kucino is made for adults and is not directed to children under 13, which fits 13+. A higher age can be chosen by hand on the same page. **The owner decides**, and Google's *Target audience* below should then say the same.

### Apple: regulated medical device

New, and easy to miss: *App Store Connect → General → App Compliance → Regulated Medical Devices → Declare*. Answer **No**. Kucino diagnoses and treats nothing. (Read on Apple's page on 29 December.)

### Apple: encryption

`ITSAppUsesNonExemptEncryption` is false in `Info.plist`, so App Store Connect should not ask. If it does: the app uses only the encryption of the system, which is HTTPS and the browser's own for the offline copy. It has none of its own, so no document is needed. (Read on Apple's page on 29 December.)

## Review rules

Read and compared with the code on 29 December 2026. **Met** says how it was checked. **Missing** means: do not submit yet. **Open** needs an answer first. "Plan day" is the day plans are sold.

### App Store ([guidelines](https://developer.apple.com/app-store/review/guidelines/), read on Apple's page)

| Rule | What it asks | State | How checked, or who |
| --- | --- | --- | --- |
| 1.2 | Filter and report what people post, or what an AI answers | Met | Nobody posts, and nothing is generated while the app runs. If the outside AI reader is ever switched on, a report button has to come first: Claude |
| 1.4.1 | Honest health information, and "ask a doctor" | Met | Estimates are marked, the description and the terms say it |
| 1.5 | A way to reach us, in the app and at the support address | Met | `/support` answered on the live site (curl) |
| 2.1(a) | A finished app, tried on a phone, with a live server | **Missing** | Neither app ran on a phone. The live site has to carry this release. Owner |
| 2.1(a) | A demo account where something needs signing in | Met today, **missing** for the plan day | Nothing needs signing in today: the live server says so. [The day plans are sold](#the-day-plans-are-sold) |
| 2.1(b) | Purchases complete, visible and working for the reviewer | Plan day: **missing** | Products, review pictures, and the reviewer on the table of testers. Owner |
| 2.3.1(a), 2.5.19 | No hidden features; new ones described in the notes | Met | The notes name "AI Plan" and the reader that is switched off. A plainer tab name would remove a question |
| 2.3.2 | The description says what costs extra | Met | `tools/store.ts` holds both sets of texts |
| 2.3.3 | Screenshots of the app in use | **Missing** | Owner, from a real build |
| 2.3.6 | Honest age rating | Ready, 13+ | [Answers above](#apple-age-rating). Owner types them in |
| 2.3.7 | Name of 30 letters; no price in name, subtitle, pictures or texts | Met | `tools/store.ts` |
| 2.3.8 | Texts and icon fit everybody | Met | Read |
| 2.3.10 | No other phone platform, in the texts and in the app | Listing met. App: **four sentences** in the legal texts and Help name "the Android app" | The list of kept data in Settings said it too and is put right. The legal texts need a new version: owner says yes, Claude publishes. [Which ones](../docs/legal/README.md#prepared-for-the-day-plans-are-sold) |
| 2.5.1, 2.5.2 | Public interfaces, no code loaded that changes the app | Met | The page comes from our own site in `WKWebView`, which 2.5.6 names. Read in `apps/native/ios` |
| 2.5.14 | Ask before recording, and show that it is on | Met in code | iOS asks after *Talk*, the page says "Listening". Not tried on a phone |
| 3.1.1 | Sell only by in-app purchase; restore | Met in code | `Shop.swift`, and "Restore purchase" on the plan page (browser test). No purchase was ever made |
| 3.1.1, 3.1.2(a) | Free trials go through the store | **Open** | Kucino's own free days are not the store's trial. Nothing forbids a free start, nothing allows it by name. A trial set up in App Store Connect is the safe way. Owner decides. [Why](../docs/engineering/store-listing.md#what-the-rules-say-about-sign-in-and-free-days) |
| 3.1.2(a) | 7 days at least, on all devices of the person | Met in code | 1 month and 1 year, kept with the account |
| 3.1.2(c), Schedule 2 | Beside the button: name, length, price, what one gets, links to the terms and the policy | Met | The plan page now has the plan's name and length, the store's price, how it renews and ends, and "Terms of Use", "Privacy Policy" and Apple's agreement right under the button. `tests/unit/plan-papers.test.ts`, `tests/e2e/plans.spec.ts` |
| 3.1.2, subscriptions page | The same two links in the App Store texts | Met | **This is what Apple wrote about the other app.** `tools/store.ts` refuses a description without them |
| 4.2 | More than a website in a frame | **Open, the highest risk** | [OWNER.md](OWNER.md#risks). Only the reviewer decides |
| 4.2.3(ii) | Say how much is downloaded if the first start needs it | **Open** | The first start loads the page from our site, like any web page. The size was not measured on a phone |
| 4.8 | A second way to sign in beside Google or Facebook | Does not apply | Only our own code by e-mail |
| 5.1.1(i) | Privacy policy in App Store Connect and in the app | Met | `/privacy` answered on the live site, and Settings shows the same text |
| 5.1.1(ii) | A yes before data is collected, and a way back | Met | The microphone asks. *Erase my data* takes everything back |
| 5.1.1(v) | Use without signing in where it is not needed; delete the account in the app | Met | Deleting is built and tested. New: somebody with a plan is told that deleting does not stop the store from charging, with "Manage plan" beside it. Apple asks for that |
| 5.1.1(ix) | Sensitive services come from a company | **Open** | Is the Apple account a company's or a person's? Owner |
| 5.1.2(i) | Name an outside AI company and ask first | Met while `KUCINO_READER` is not set | A setting of the web host, not seen here. Owner looks |
| 5.1.2(i) | No tracking without asking | **Open** | YouTube's two advertising addresses, [above](#what-stays-open). Owner |
| 5.1.3(ii) | No health information in iCloud | Met in code | The iCloud copy holds saved dishes and looks only |
| 5.2 | Only content we may use | **Open** | Chefs' names and pictures, the recipe book, AI-made pictures (`docs/engineering/credits.md`). Owner |
| 5.2.2, 5.2.3 | Other services by their own terms, nothing saved from YouTube | Met in code | YouTube's own player, no download. YouTube's terms could not be opened |
| Upload | Xcode 26 and the iOS 26 SDK; privacy file; reasons for certain interfaces | Met | Xcode 27.2 is pinned, `check_ipa.py` refuses an older one. No interface that needs a reason was found in the Swift files |
| EU | Trader status | **Missing** | Without it Apple does not offer the app in the European Union. Owner: *Business*, at *Digital Services Act*, press *Complete Compliance Requirements* |

### Google Play

Read on Google's own pages on 29 December 2026. Google announces changes on [one page](https://support.google.com/googleplay/android-developer/answer/12253906): nothing on it touches Kucino before February 2027.

| Policy | What it asks | State | How checked, or who |
| --- | --- | --- | --- |
| [Subscriptions](https://support.google.com/googleplay/android-developer/answer/9900533) | Before buying: price, how often it is charged, that it renews, how to cancel, and "whether a subscription is required to use the app", with no extra press | Met in code | The plan page. It said that the free days are over, and now also that Kucino needs a plan |
| Subscriptions | A way to end the plan "in your app's account settings (or equivalent page)" | Met in code | *Manage plan* stood on the plan page only. It is now on the account page as well, and opens Google Play's own list |
| Subscriptions | Price and terms wholly in the person's language | **Missing** | Three new sentences are English in 71 languages until they are translated. Claude |
| [Sign-in details](https://support.google.com/googleplay/android-developer/answer/15748846) | A login that works again and again, from anywhere, without a one-time code; and access to what lies behind a plan | Met today, **missing** for the plan day | Kucino signs people in with one-time codes only, so a demo account has to be built. [The day plans are sold](#the-day-plans-are-sold) |
| [User data](https://support.google.com/googleplay/android-developer/answer/10144311) | A privacy policy named so, at an open address and in the app, with a contact, what is kept and for how long | Met | `/privacy` answered on the live site, and Settings shows the same text |
| User data, microphone | A page in the app right before the system asks: what is heard, what for, and a clear yes. Leaving the page is no yes | Met in code | *Talk* opens it (`apps/mobile/voice/controls.ts`, browser test). Not tried on a phone |
| [Permissions](https://support.google.com/googleplay/android-developer/answer/9888170) | Only what a feature named in the listing needs, and a no is respected | Met | Internet and microphone. The listing names the voice. Every button works without it |
| [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111) | In the app and at a web address that works without the app, and "canceling a subscription … clearly outlined" where it comes first | Met today. Plan day: **missing** on the web page | *Delete my account* now says that the plan goes on. `/delete-account` has to say the same in its next version: owner says yes, Claude publishes |
| [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) | Everything that leaves the phone, also from a page we show in the app | Ready | [Answers above](#google-data-safety). Owner fills it in |
| [Health content](https://support.google.com/googleplay/android-developer/answer/12261419) | The declaration, a policy, the "not a medical device" sentence, "ask a professional" | Ready | The sentence is now Google's own, held by `tools/store.ts` |
| [AI-generated content](https://support.google.com/googleplay/android-developer/answer/13985936) | Apps that generate from what people type let them report it in the app | Met | The policy is about content "created by generative AI models based on user prompts". Kucino's pictures were made beforehand and fixed rules make the plan. If the reader is switched on, a report button comes first |
| [Alcohol](https://support.google.com/googleplay/android-developer/answer/9878810) | No encouraging "illegal or inappropriate use", nothing aimed at minors | Met | Alcohol is an ingredient in 32 recipes, and each says so. Three mixed drinks, marked for adults, come with the North American menu. Nothing sells it |
| [Families](https://support.google.com/googleplay/android-developer/answer/9893335) and [target audience](https://support.google.com/googleplay/android-developer/answer/9867159) | Children's rules apply when a chosen age group includes children, and pictures that appeal to children can get an app refused | Met with "18 and over" | Look at the screenshots with this in mind. Owner |
| [Content rating](https://support.google.com/googleplay/android-developer/answer/9898843) | The questionnaire, answered truthfully | Ready | Answer above. Owner fills it in |
| [Web views](https://support.google.com/googleplay/android-developer/answer/9899034) | No web view of a website "without permission from the website owner" | Met | It is the owner's own site. Keep proof of that |
| [Working app](https://support.google.com/googleplay/android-developer/answer/9898783) | Stable, loads, more than a static page | **Open** | Not tried on a phone. Owner |
| [Target API level](https://support.google.com/googleplay/android-developer/answer/11926878) | New apps aim at Android 16 (API 36) since 31 August 2026 | Met | The manifest says 36. Not tried on Android 16 |
| [16 KB pages](https://developer.android.com/guide/practices/page-sizes) | Native libraries support them | Met | The bundle holds Java code only |
| [Billing library](https://developer.android.com/google/play/billing/deprecation-faq) | Version 8 or later | Met | 9.2.1 (`apps/native/android/billing.lock`) |
| [Developer verification](https://support.google.com/googleplay/android-developer/answer/12253906) | The app is registered in Play Console since 30 September 2026 | **Open** | Google registered most apps by itself. Play Console, *Home*: look whether Kucino still has to be. Owner |
| [Testing](https://support.google.com/googleplay/android-developer/answer/14151465) | A personal account made after 13 November 2023 tests with 12 people for 14 days without a break first | **Open** | Which kind of account is it? Owner |
| Store pictures | Screenshots and a feature graphic | **Missing** | Owner |
| [Large screens](https://developer.android.com/docs/quality-guidelines/adaptive-app-quality) | Apps fill tablets and foldables | Met in code | The date from which Google asks it, April 2027, comes from a search summary and is not on the pages read. Not tried on a foldable |

## Notes for App Review

`listing/app-store/review-notes.txt`. They say what is native, that there is no account today, what was made with AI, how the voice works and that the content is the live site. **Try every sentence on a real iPhone before pasting them**, and take out what does not hold: they were written from the code, and the iPhone app has never run on a phone. `listing/app-store/plans/review-notes.txt` is for the plan day, and is true only once the demo account exists.
