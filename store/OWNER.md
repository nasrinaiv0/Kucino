# What only the owner can do

Kucino's two apps are ready to be built for the stores, up to the signature. Signing keys, the store accounts and every upload are yours. Nothing was signed or uploaded for you, and no paid machine was started. Once your keys are in GitHub, a press of "Run workflow" builds and signs an app, and sends the iPhone app to TestFlight. Nothing starts or goes to review by itself.

**Before first upload** means: without it no build can reach a store. **Before review** means: the build can be uploaded and tried, but do not press *Submit* yet.

## The lesson from Apple's message about your other app

Apple refuses an app that sells a plan when its App Store description has no link to the terms of use. Kucino's description now has that link, in Apple's own words, and a check stops any description without it. **You only have to paste the description as it is in `listing/app-store`, whole, with its last four lines.** For a second language, those lines go into that description too.

## What is ready

- **Android:** an unsigned bundle was built on Linux from this repository and accepted by Google's bundletool. It was never installed on a phone.
- **iPhone:** Xcode 27.2 built the app without a signature on 29 December. It was never signed, and it has not run on a phone.
- **Texts and forms:** [README.md](README.md) says which file goes into which field, and gives the answers for both privacy forms.
- **Build number:** on GitHub it rises by itself. On Codemagic you type it when you start a build, and it has to be higher than the last number a store has seen. If GitHub has sent builds before, that is above 100.

## 1. Builds and keys

GitHub builds both apps, as it does for Vayad. **[The guide](../docs/engineering/app-builds.md) says exactly where to press and which of Vayad's keys you can enter again.** Codemagic stays as a second way, in `codemagic.yaml`; you need only one of the two.

**Do section 2, steps 1 to 4, before step 5 here.** Apple takes no build for an app that has no record.

| # | Step | Needed |
| --- | --- | --- |
| 1 | In GitHub make the environment `app-stores`, allowed for `main` only. Do it before this work reaches `main` | Before first upload |
| 2 | Bring this work to `main`. Signed builds leave from `main` only | Before first upload |
| 3 | Enter the four Apple secrets: `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_PRIVATE_KEY`, `APPLE_CERTIFICATE_KEY`. They are the same as in Vayad | Before first upload |
| 4 | Make Kucino's own Android upload key and enter `ANDROID_UPLOAD_KEY` and `ANDROID_UPLOAD_KEY_PASSWORD` | Before first upload |
| 5 | Press **Run workflow** for *iPhone app to TestFlight* and for *Android app (AAB)*, and download the Android file | Before first upload |
| 6 | Say yes to putting this release on `https://kucino.nasrinai.com`. Both apps show that site | Before review |
| 7 | Say yes or no to a real database. Without one the server forgets hearts and cooked dishes at every restart | Before review |
| 8 | Leave iCloud off for the first version | Before review |
| 9 | On the web host, at Vercel, *Kucino → Settings → Environment Variables*, look at the settings of the live site: `KUCINO_READER` must not be set. Keep it unset until App Privacy, Data safety, the policy and the review notes are changed as the README says. With it set, typed lines go to an outside AI company, and no upload is needed to change it | Before review |

**Only if you choose Codemagic:** say yes to the cost of its Mac minutes, add the repository there with `codemagic.yaml` and leave webhooks off. Store the Android key (`upload.p12` from step 4, with its password twice and the alias `upload`) as `kucino_upload`, the Apple certificate and an App Store profile for `com.nasrinai.kucino` under *Code signing identities*, and the App Store Connect key as `KUCINO_ASC`. Then start `kucino-ios-verify` first.

Never send a key in a chat or an e-mail. Type it into the secret field yourself.

## 2. App Store Connect

| # | Step | Needed |
| --- | --- | --- |
| 1 | Say yes to `com.nasrinai.kucino`. It can never change after the first upload | Before first upload |
| 2 | Register that identifier at developer.apple.com | Before first upload |
| 3 | Create the app: name Kucino, language English, that identifier | Before first upload |
| 4 | *Business*: accept the current agreements. In the same place, at *Digital Services Act*, press *Complete Compliance Requirements* and say whether you are a trader. Without it Apple does not offer Kucino in the European Union | Before first upload |
| 5 | Add yourself to an internal TestFlight group and install the build on a real iPhone and a real iPad | Before review |
| 6 | Only after the settings and legal branches are on `main` and on the live site: try every sentence of `listing/app-store/review-notes.txt` on that iPhone. Take out what does not hold | Before review |
| 7 | Paste the texts from `listing/app-store` and type in the fields listed in the README | Before review |
| 8 | Check that `/privacy`, `/terms`, `/support`, `/delete-data` and `/delete-account` open on the live site, and that Settings in the app shows the same texts | Before review |
| 9 | Fill in, from the README: *App Privacy*; *App Information → Content Rights*; *App Information → Age Ratings → Set Up Age Ratings* (it comes out at 13+); and encryption, if asked | Before review |
| 9a | *General → App Compliance → Regulated Medical Devices → Declare*, answer **No**, *Save*. This question is new | Before review |
| 9b | *App Information → License Agreement*: leave it as it is. The description links to Apple's own | Before review |
| 10 | Upload screenshots for a large iPhone and a 13-inch iPad, taken from the finished app | Before review |
| 11 | Give the reviewer's contact: your name, telephone and e-mail | Before review |
| 12 | Choose the build on the version page and press *Add for Review*. Choose to release by hand | Before review |

### Only on the day you sell plans

Work through [the list in the README](README.md#the-day-plans-are-sold) from top to bottom. The three things most easily forgotten: a demo account for the reviewer, that account on the table of testers, and both subscriptions chosen on the version page. **Set the prices in the two consoles only.**

## 3. Play Console

| # | Step | Needed |
| --- | --- | --- |
| 1 | Find out whether the account is a person's or an organisation's, and finish its identity check. On *Home*, look whether Google asks you to register apps | Before first upload |
| 2 | Create the app: Kucino, English, app, free | Before first upload |
| 3 | Accept Play App Signing, and add the signed bundle by hand to *Internal testing*. The first bundle of a new app cannot be sent by a machine | Before first upload |
| 4 | Install it from the test link on a real Android phone, on Android 16 if you have one, and on a tablet | Before review |
| 5 | Look at the bundle in *App bundle explorer*: target Android 16, and no warning about 16 KB pages | Before review |
| 6 | Paste the texts from `listing/google-play`, and upload `google-play/icon.png`, a feature graphic and screenshots | Before review |
| 7 | *Monitor and improve → Policy and programs → App content*, from the README: privacy policy, ads, sign-in details, content rating, target audience, Data safety, Advertising ID and Health apps | Before review |
| 8 | A person's account made after November 2023: run a closed test with at least 12 people for 14 days, then ask for production access | Before review |
| 9 | Turn on *Managed publishing*, then send the release for review | Before review |

## Risks

1. **Apple may refuse an app that shows a website (rule 4.2).** Every page of Kucino comes from the live site, and no page is inside the app. With no connection on the first start there is only an error screen. Voice, glass and haptics are native, and the review notes say so, but the reviewer decides. What would lower the risk, most useful first: put the pages and the first recipes inside the app, so that it opens without a connection; cooking timers that the phone itself shows on the lock screen and rings for; "what shall I cook" from Siri and Shortcuts; a native first screen. None of these is built.
2. **Nobody has seen the signed iPhone app run.** Xcode 27.2 built it without a signature on 29 December. An app that builds can still show a blank screen. *Native build* can take pictures of it on Apple's simulators.
3. **Your Apple team already has as many distribution certificates as Apple allows.** Vayad's record of 26 and 27 December says Apple refused to make another. Kucino therefore needs the private key of one that exists, and Vayad's or Movo's will do: one certificate signs every app of the team. Do not revoke one before you know which apps use it. Vayad's record also says that GitHub is short of Macs with Xcode 27.2. A build that gets none is asked for again by itself.
4. **The live site must carry this release before either app is reviewed.** The reviewer sees whatever the site shows on that day. Since 28 December it has the privacy, terms, support, delete-data and delete-account pages, but it still tells search engines to stay away because it was a preview.
5. **There is no real database.** The hosted server keeps hearts and cooked dishes in memory. It forgets them at a restart, more than one server may answer one person, and *Erase my data* reaches only the server that answers. The privacy answers already describe a server that keeps them. After 7 days the app gets a new random number, and with a database the rows of the old one would stay.
6. **Neither app has run on a phone.** The Android app is built against Android 15 files while it declares Android 16. Before Android asks for the microphone, the app explains what listening does, as Google wants; that was tried in a browser only.
7. **Privacy answers are drafts.** YouTube's player may reach two advertising addresses of Google's. Until you decide that point, "no tracking" and the ads answer are not certain. The safest is to open videos outside the app. No lawyer has read the policy or these answers.
8. **The tab "AI Plan" is made by fixed rules.** A reviewer may ask where the AI is. A plainer name would remove the question.
9. **Rights.** Chefs' names and pictures are in the app, and many pictures were made with AI. Rule 5.2 asks that you may use all of it.
10. **Your own free days.** Apple's way for free days is a trial set up in App Store Connect. Kucino counts its own days instead. No rule forbids it, none allows it by name, and a reviewer may object. You decide before plans are sold: keep them, or let the two stores give the free days.
11. **Four sentences in the privacy policy, the erase page and Help name "the Android app"**, and the iPhone app shows them. Apple wants no other phone named (rule 2.3.10). Your yes is needed for a new version of these texts.
