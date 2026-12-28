# What only the owner can do

Kucino's two apps are ready to be built for the stores, up to the signature. Signing keys, the store accounts and every upload are yours. Nothing was signed or uploaded for you, no paid machine was started, and no build starts by itself.

**Before first upload** means: without it no build can reach a store. **Before review** means: the build can be uploaded and tried, but do not press *Submit* yet.

## What is ready

- **Android:** an unsigned bundle was built on Linux from this repository and accepted by Google's bundletool. It was never installed on a phone.
- **iPhone:** the project, the scripts and both pipelines are written and checked on Linux as far as Linux can check them. **Xcode has never built it.** The first Mac build may fail, and that is the first thing to find out.
- **Texts and forms:** [README.md](README.md) says which file goes into which field, and gives the answers for both privacy forms.
- **Build number:** you type it when you start a build. Use **1** the first time, for both apps. After that, always one more than the last number a store has seen. Both consoles show that number. Nothing compares it for you: a number a store has already seen costs one failed build, and at Apple that is a whole Mac build.

## 1. Codemagic or GitHub

You need one of the two for each app. GitHub builds Android on a Linux machine, which costs nothing for a public repository. A Mac is billed by the minute on Codemagic, and on GitHub unless your plan covers it: look up the price before the first run. On GitHub the workflow is *Actions, Native build, Run workflow*. On Codemagic the workflows are in `codemagic.yaml`.

**Do section 2, steps 1 to 4, before step 7 here.** Apple makes no profile for an identifier that is not registered, and takes no build for an app that has no record.

On GitHub every signing key lives in a protected environment named `app-stores`, as in Vayad, and not among the repository's secrets. A signed run then waits until you approve it, and no other branch can read the keys. An unsigned run asks for nothing.

| # | Step | Needed |
| --- | --- | --- |
| 1 | Say yes to the cost of Mac minutes, and choose Codemagic or GitHub for the iPhone app | Before first upload |
| 2 | Bring this work to `main`. On both pipelines signed builds and uploads leave from `main` only, and GitHub shows *Run workflow* only for files on `main` | Before first upload |
| 3 | Codemagic only: add the repository as an app, choose `codemagic.yaml`, and leave webhooks off | Before first upload |
| 4 | Run the unsigned iPhone build first: Codemagic `kucino-ios-verify`, or GitHub with platform `ios`, build `1`, nothing ticked. If it fails, give the log to the builders and stop here | Before first upload |
| 5 | Make one Android upload key, of the kind RSA with 2048 bits or more, and keep a copy off the internet. It signs every later version | Before first upload |
| 6 | Store it. GitHub: under *Settings, Environments* make `app-stores`, with yourself as required reviewer and `main` as the only branch, and put in it the secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Codemagic: *Code signing identities, Android keystores*, reference name `kucino_upload` | Before first upload |
| 7 | Get the team's Apple Distribution certificate as a `.p12` with its private key, and an App Store profile for `com.nasrinai.kucino`. See the third risk first | Before first upload |
| 8 | Store them. GitHub: in the environment `app-stores`, the secrets `IOS_TEAM_ID`, `IOS_CERTIFICATE_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROFILE_BASE64`. Codemagic: the certificate and the profile under *Code signing identities* | Before first upload |
| 9 | Store an App Store Connect API key with the App Manager role. GitHub: in the environment `app-stores`, the secrets `APP_STORE_CONNECT_ISSUER_ID`, `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_PRIVATE_KEY`. Codemagic: *Team integrations, Developer Portal*, key name `KUCINO_ASC` | Before first upload |
| 10 | Build the signed bundle and download it: GitHub with platform `android` and *sign* ticked, or Codemagic `kucino-android-aab`, whose Linux machine needs billing switched on there | Before first upload |
| 11 | Build the signed iPhone app and send it to TestFlight: GitHub with platform `ios`, *sign* and *testflight* ticked, or Codemagic `kucino-ios-testflight`. It needs the app record of section 2, step 3, and the agreements of step 4 | Before first upload |
| 12 | Say yes to putting this release on `https://kucino.nasrinai.com`. Both apps show that site | Before review |
| 13 | Say yes or no to a real database. Without one the server forgets hearts and cooked dishes at every restart | Before review |
| 14 | Leave iCloud off for the first version. Turning it on needs the iCloud key-value capability on the identifier and the profile | Before review |
| 15 | On the web host, look at the settings of the live site: `KUCINO_READER` must not be set. Keep it unset until App Privacy, Data safety, the policy and the review notes are changed as the README says. With it set, typed lines go to an outside AI company, and no upload is needed to change it | Before review |

Never send a key in a chat or an e-mail. Type it into the secret field yourself.

## 2. App Store Connect

| # | Step | Needed |
| --- | --- | --- |
| 1 | Say yes to `com.nasrinai.kucino`. It can never change after the first upload | Before first upload |
| 2 | Register that identifier at developer.apple.com | Before first upload |
| 3 | Create the app: name Kucino, language English, that identifier | Before first upload |
| 4 | Accept the current agreements, and give your trader status for the European Union | Before first upload |
| 5 | Add yourself to an internal TestFlight group and install the build on a real iPhone and a real iPad | Before review |
| 6 | Only after the settings and legal branches are on `main` and on the live site: try every sentence of `listing/app-store/review-notes.txt` on that iPhone. Take out what does not hold | Before review |
| 7 | Paste the texts from `listing/app-store` and type in the fields listed in the README | Before review |
| 8 | Check that `/privacy`, `/terms`, `/support`, `/delete-data` and `/delete-account` open on the live site, and that Settings in the app shows the same texts | Before review |
| 9 | Fill in App Privacy, Content Rights, the age rating and, if asked, encryption, from the README | Before review |
| 10 | Upload screenshots for a large iPhone and a 13-inch iPad, taken from the finished app | Before review |
| 11 | Give the reviewer's contact: your name, telephone and e-mail | Before review |
| 12 | Choose the build on the version page and press *Add for Review*. Choose to release by hand | Before review |

## 3. Play Console

| # | Step | Needed |
| --- | --- | --- |
| 1 | Find out whether the account is a person's or an organisation's, and finish its identity check | Before first upload |
| 2 | Create the app: Kucino, English, app, free | Before first upload |
| 3 | Accept Play App Signing, and add the signed bundle by hand to *Internal testing*. The first bundle of a new app cannot be sent by a machine | Before first upload |
| 4 | Install it from the test link on a real Android phone, on Android 16 if you have one, and on a tablet | Before review |
| 5 | Look at the bundle in *App bundle explorer*: target Android 16, and no warning about 16 KB pages | Before review |
| 6 | Paste the texts from `listing/google-play`, and upload `google-play/icon.png`, a feature graphic and screenshots | Before review |
| 7 | Fill in *App content*: privacy policy, ads, app access, content rating, target audience, Data safety, Advertising ID and Health apps, from the README | Before review |
| 8 | A person's account made after November 2023: run a closed test with at least 12 people for 14 days, then ask for production access | Before review |
| 9 | Turn on *Managed publishing*, then send the release for review | Before review |

## Risks

1. **Apple may refuse an app that shows a website (rule 4.2).** Every page of Kucino comes from the live site, and no page is inside the app. With no connection on the first start there is only an error screen. Voice, glass and haptics are native, and the review notes say so, but the reviewer decides. What would lower the risk, most useful first: put the pages and the first recipes inside the app, so that it opens without a connection; cooking timers that the phone itself shows on the lock screen and rings for; "what shall I cook" from Siri and Shortcuts; a native first screen. None of these is built.
2. **Xcode has never built the iPhone app.** The Swift code was checked on Linux against stand-ins written from Apple's documentation, not against Apple's own files. It was written for iOS 26 and is now built with Xcode 27.2, like your other apps. The first build can fail, and an app that builds can still show a blank screen. Nobody has seen it run.
3. **Your Apple team already has as many distribution certificates as Apple allows.** Vayad's record of 26 and 27 December says Apple refused to make another and refused cloud signing. Kucino needs one of the existing certificates together with its private key. Either kind will do: the build reads from the certificate whether it is named "Apple Distribution" or the older "iPhone Distribution". One certificate signs every app of the team, so the one Movo is signed with will do if its key can be exported. Do not revoke one before you know which pipelines use it. Vayad's record also says that GitHub is short of the Macs with Xcode 27.2, and that many jobs there never got a machine.
4. **The live site must carry this release before either app is reviewed.** The reviewer sees whatever the site shows on that day. Since 28 December it has the privacy, terms, support, delete-data and delete-account pages, but it still tells search engines to stay away because it was a preview.
5. **There is no real database.** The hosted server keeps hearts and cooked dishes in memory. It forgets them at a restart, more than one server may answer one person, and *Erase my data* reaches only the server that answers. The privacy answers already describe a server that keeps them. After 7 days the app gets a new random number, and with a database the rows of the old one would stay.
6. **Neither app has run on a phone.** The Android app is built against Android 15 files while it declares Android 16. Its question for the microphone comes without a screen of explanation before it, which Google asks for.
7. **Privacy answers are drafts.** YouTube's player may reach two advertising addresses of Google's. Until Codex decides that point, "no tracking" and the ads answer are not certain. No lawyer has read the policy or these answers.
8. **The tab "AI Plan" is made by fixed rules.** A reviewer may ask where the AI is. A plainer name would remove the question.
9. **Rights.** Chefs' names and pictures are in the app, and many pictures were made with AI. Rule 5.2 asks that you may use all of it.
10. **AGENTS.md gives store builds, signing and release to Codex.** You asked for this work here. It is listed for Codex in `docs/engineering/review-request.md`, section 46. Signing and uploading still need your own yes each time.
