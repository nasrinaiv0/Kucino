# Native recipe demo

## Scope and acceptance plan

The first two paragraphs are the plan as it was written. Since then Claude has worked on the shells at the owner's request ([change journal](change-log.md)).

This is the native part of the [recipe evaluation](immersive-recipes.md) for FND-03,
CHF-01 and CK-01–07. Codex (GPT-6, native session in this Cloud task) owns the
shells, build engineering and tests. The owner assigned the feature to Codex.
Independent review is pending. The feature branch is `feature/immersive-recipes`
from `main` at `e19b8b7eb57f364e2c4b6b4ccb9cfb948685ebc2`. PR #1 was merged
and contained only design and planning material. No prior app IDs, native build
code, migration, review or CI runs were found. External deployment triggers are
unknown. All work stays local.

The two apps in `apps/native` present the same first-party recipe experience in
Android WebView and iOS or iPadOS WKWebView. This isolated evaluation leaves the
platform decision in ADR-02 open. The web team in this task owns the shared
rendering, motion, offline storage, recipe version, session and API contracts.
Use disposable profiles and public recipes with synthetic cooking sessions only.
No real credentials, deployment, signing, distribution, paid runner or SDK
agreement is authorized.

First test navigation decisions and manifests under `tests/native`. Check the
Android compiler output and unsigned package separately from installation.
Exercise the Swift policy independently, then check UIKit and WebKit on a Mac
when available. Record device and simulator evidence separately from browser
and host tests. Inspect the initial route, source links, safe areas, accessibility,
3D controls, background recovery and offline behavior before device acceptance.

## Reproducing the host evidence

Use an x86-64 Linux host, a JDK 21 with its compiler module, Python 3.12 and Swift 6.4.4 for the portable navigation check. Set KUCINO_ANDROID_TOOLS to a trusted, disposable tool directory outside the repository. The build checks the pinned SHA-256 digests for the standalone Android resource packager, D8 and the API 35 framework. The host test runner also verifies tests/native/host/dependencies.lock. Use the optional `--fetch` switch for missing public artifacts only in a network-authorized setup. Keep signing disabled.

```sh
python3 -B apps/native/android/build.py --tools "$KUCINO_ANDROID_TOOLS" --out artifacts/recipe-unsigned.apk
python3 -B tests/native/check.py --apk artifacts/recipe-unsigned.apk
python3 -B tests/native/host/run.py --tools "$KUCINO_ANDROID_TOOLS"
```

At c56ebe7f93f8811f34504f8688b094630223a195 the Android API 35 build produced a 14,271-byte unsigned APK matching the earlier repeat build. SHA-256 `ba66497d598b3f9eac2f58dd4a775af456ff3291702fcf8e721386f096b7b72d`. The shell loads loopback assets on demand, so this number excludes downloaded content and the system WebView. The archive check inspected the manifest, DEX, resource alignment and lack of signatures. All ten host checks passed, including Java and Swift policies over 65 allowed or denied URL cases each, language and manifest consistency, iOS syntax and collection transfer restrictions. Swift syntax checks on Linux cannot type-check UIKit. An expanded Android back callback test then found a missing initial navigation fixture. See the change journal for the rerun.

## Video tutorials

On 22 December 2026 the owner asked for YouTube tutorials to play in both apps and assigned the change to Claude. Everything outside the local server was blocked before.

- One address can open in a frame: `https://www.youtube-nocookie.com/embed/` and an 11-character video id. It cannot replace the recipe page or open a window.
- Eleven named hosts serve that player. iOS allows them for child frames only (`Network.json`). Android does not report the frame, so the page's `frame-src` and `default-src` policy keeps the recipe page away from them. Offline workers get none of them.
- Nothing is requested until the viewer presses play. Third-party cookies stay off on Android. Media still needs a tap, so the player may ask for a second one. Android has no full-screen button because the app creates no `WebChromeClient`.

`tests/native/check.py` runs both policies and the iOS rules over allowed and lookalike addresses. WebKit's own rule compiler can be checked on Ubuntu 24.04 with network access to YouTube:

```sh
sudo apt-get install gir1.2-webkit-6.0 xvfb
xvfb-run -a /usr/bin/python3.12 -B tests/native/webkit_rules.py
```

In a container without user namespaces, WebKitGTK also needs `WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1`. Use it for this test only. This is not a test of the iOS app, which needs a Mac.

## Glass

The iPhone app puts Apple's own glass behind the page's sheets, bars and fields. The page still draws everything else, so there is one design and one set of controls.

- The page puts an empty box, `.pane`, behind each surface (`apps/mobile/shell/material.ts`). WebKit gives a scrolling box a native scroll view of its own, and `Glass.swift` fills that view with a `UIVisualEffectView` holding a `UIGlassEffect`, on iOS 26 and later. Before iOS 26 the page keeps the glass that it draws.
- The page asks for each box and waits for a yes. If the answer is no, late or an error, the page keeps its own glass. Finding a box's native view depends on how WebKit is built, which Apple does not promise, so this fallback matters.
- `GlassOrder.swift` checks the size, corner, shade and tint of each request. Anything else is refused.
- Android has no system glass for a web view. There, and in browsers, the page draws the glass itself. The kit the owner chose for that is described in [the UI kit](../design/ui-kit.md).

Look at it on a real iPhone before accepting it: under scrolling pictures, in both themes, with Reduce Transparency and Increase Contrast, and after the web process was restarted.

## Native behaviour

The page works fully without an app. In an app it asks for a few things that a web page cannot do. Each request is one short word that the app checks. An unknown one is ignored.

| What | iPhone | Android |
| --- | --- | --- |
| A knock on a tab, a switch or a step, and on sending | Selection and light impact feedback | `SEGMENT_TICK` (Android 14) or `CLOCK_TICK`, and `CONTEXT_CLICK` |
| Status bar follows the theme chosen in Kucino | Yes, with the accent for the text cursor and selection | Yes, bars and window colour |
| A tap on the status bar goes back to the top | Yes | Not an Android habit |
| Where the tabs may stand, what the camera takes, where the screen bends | `Room.swift`, from iOS 27.1 | The bend only, `Fold.java`, from the phone maker's own library |
| Page behind the system bars | WebKit's own safe areas | The app sends the size of the bars, because older web views do not |
| Going back | Edge swipe | System gesture. The app takes it only while the page can go back, so Android can show its own way home |

- iPhone: `ShellOrder.swift` and `Shell.swift`, handler `shell`. Android: `ShellOrder.java` and `Shell.java`. Page: `phone.ts` and `haptics.ts` in `apps/mobile/shell`.
- Android passes the page a private message channel after each load. `addJavascriptInterface` would open the app to every frame, the video player's included.
- **The room around the page.** The page says `room`; the app answers, and again on every change, `room:<left, right or ->:<points taken down that side>:<x,y,width,height of the bend or ->`. iPhone: the event `kucino-room` on `document`. Android: the same text over the channel. `-` for the side means that the page's own rule decides (`apps/mobile/shell/shape.ts`). The second number does not hold the safe area above, because the page adds that itself. What was built from Apple's pages alone: [review request 59](review-request.md).
- The bottom bar stays in the page. A second, native one would show the same tabs twice.
- Not built: a share sheet, because the page has nothing to share but its own address.

## Voice

The page decides what to read and what a word means (`apps/mobile/voice`). The app speaks and listens (`Voice.swift` and `VoiceOrder.swift`, `Voice.java` and `VoiceOrder.java`).

"Apple Intelligence" has no public interface for this. What Apple opens to apps under that name is text generation (Foundation Models) and actions for Siri (App Intents). Neither one listens for a word during cooking. So the app uses Apple's speech frameworks:

- `AVSpeechSynthesizer` reads the step. It really pauses, and goes on from the same word.
- `SFSpeechRecognizer` hears the commands, with `requiresOnDeviceRecognition`. If the device cannot do that for the language, the page is told so. Sound is never sent to a server.
- The newer `SpeechAnalyzer` (iOS 26) is not used. Apple says that its dictation module uses the same models as on-device `SFSpeechRecognizer`. It also has to download them first, and could not be compiled here. It is the likely next step once a Mac is available.

On Android, `TextToSpeech` reads and `SpeechRecognizer.createOnDeviceSpeechRecognizer` hears, on Android 12 and later. Older Android says that it cannot listen. Android cannot pause speech, so the app remembers the word and reads the rest from there. A voice that needs a server is refused.

**The app must not obey itself.** On iPhone, voice processing takes the speaker's sound out of the microphone. On both, words that the app is saying at that moment are dropped from what was heard (`Heard`). Android's recognizer holds the microphone itself, so there the second guard is the only one. While the step being read says "pause", a cook's "pause" may be dropped too, and has to be repeated.

Messages from the page, as an object on iPhone (`webkit.messageHandlers.voice`) and as JSON text on Android (`KucinoVoice.post`):

| Order | Limits |
| --- | --- |
| `{do: "speak", text, language, rate}` | 1 to 2,000 characters, a language tag, rate 0.5 to 2 |
| `{do: "pause"}`, `{do: "resume"}`, `{do: "stop"}` | nothing else allowed |
| `{do: "listen", language}` | asks for permission the first time |
| `{do: "deafen"}` | |

The app answers with a `kucino-voice` event on `window`: `spoken`, `interrupted`, `listening` (`on`), `heard` (`text`, at most 80 characters, in small letters), `refused` (`what`) or `unavailable` (`why`).

- `interrupted` means that something other than the page cut speech off, such as a call or leaving the app. `resume` still goes on from the same word.
- One phrase is sent several times while it grows. A page that acts on every message must not act twice on one word.
- Leaving the app closes the microphone. Coming back does not open it again by itself.
- Kitchen timers belong to the page and the server. Nothing here touches them.

On-device recognition covers fewer languages than speech does, and Filipino is probably not among them. The screen buttons must always do the same job.

## iCloud

A second place for a few small choices, so a new or reset iPhone has them again. The encrypted offline store stays the first one, and the server still decides what is saved. It is **off** until a build carries the entitlement.

| Key | What | Limit |
| --- | --- | --- |
| `saved` | Ids and versions of saved recipes, when each was changed, and removals | 64 KB, 400 recipes |
| `language`, `theme`, `palette`, `accent` | The choice in settings | 1 KB each |

Apple keeps this store unencrypted on the device and says not to put personal or sensitive information in it. App Review forbids health information in iCloud. So these never go in: anything of the planner (budget, household, foods to avoid), the meat a person chose, prices, pantry, cooking sessions, history, profile ids and tokens. The iPhone app refuses any key outside its short list, so the page cannot put them there by mistake.

- For each recipe and each choice the latest change wins. A removal is kept as a removal, so another device does not bring the recipe back.
- "Erase my data" also empties the copy of saved recipes, and other devices cannot fill it again with older saves.
- When another Apple account signs in, nothing from before that moment is given to it.
- When iCloud is full, the app stops writing until the next start. The page does not depend on it.
- The iPhone's own backup is a separate thing. The app marks the web store, which holds allergies and diet, as not to be backed up (`App.swift`). Android backup is off. Neither was tried on a phone.
- Files: `Cloud.swift`, `CloudOrder.swift`, `Cloud.entitlements`, and `cloud.ts` and `copy.ts` in `apps/mobile/shell`.

Android has no iCloud. A Google equivalent would need its own decision.

## Build workflow

Brought up to date on 28 December 2026. What goes into which store field, both privacy forms and the review rules are in [the store folder](../../store/README.md). The owner's steps and the risks are in [store/OWNER.md](../../store/OWNER.md).

**Two pipelines build the same two apps, and neither starts by itself.** No file here sends a build to App Review or to Google Play. Those stay the owner's presses in the two consoles.

| Where | How it starts | What it can do |
| --- | --- | --- |
| `.github/workflows/native-build.yml` | **Run workflow** in GitHub's Actions tab, once the file is on the default branch | Unsigned or signed AAB, unsigned archive or signed IPA, kept with the run for 7 days. Signing only from `main`, and only after the owner approves the run. With **testflight** ticked as well: the signed IPA goes to App Store Connect and shows under TestFlight |
| `codemagic.yaml` | **Start new build** in Codemagic | `kucino-ios-verify` (unsigned, run it first), `kucino-ios-ipa`, `kucino-android-aab`, and `kucino-ios-testflight`, which is the only one that uploads |

| Choice | Android | iOS |
| --- | --- | --- |
| Not signed (default) | `Kucino-unsigned.aab` | `Kucino-unsigned.xcarchive.zip` |
| Signed | `Kucino-signed.aab` | `Kucino-signed.ipa` |

**An unsigned IPA cannot be installed on an iPhone**, so none is made. The unsigned archive only shows that the app compiles for a device. A signed run stops with the name of the missing secret if one is not there.

**The store builds are not the demo.** `apps/native/store.json` holds the name, the app id, the live address and the version. The bundle and the iOS archive use it, open `https://kucino.nasrinai.com`, and allow no unencrypted traffic. Only the plain Android build and the simulator build (`build.sh`) open the local server, for tests. The Xcode project now builds only the store app: target, scheme and product are `Kucino`, the bundle id is `com.nasrinai.kucino`, and a test refuses the word "Demo" in it. Google Play and Apple never let an app id change after the first upload, so confirm `com.nasrinai.kucino` before then.

**The build number is typed by the person who starts a build.** It is the same for both apps: `ANDROID_BUILD` becomes the Android version code and `IOS_BUILD` the iPhone build number, and nothing else sets them. **Use 1 the first time.** After that use one more than the last number either store has seen; both consoles show it. A number that is not a whole number from 1 upwards stops the build at once. The version people see, 1.0.0, is in `store.json`.

**Xcode is named, not taken as it comes.** Both pipelines use Xcode 27.2, like the owner's other two apps: `runs-on: xcode-27` with `DEVELOPER_DIR` on GitHub, `xcode: '27.2'` on Codemagic. Apple takes uploads only from Xcode 26 or later with an iOS 26 SDK, since 28 April 2026. `check_ipa.py` opens every signed IPA and refuses an older one, the demo, the local address, a missing icon, privacy file or signature, before anything is uploaded.

The same builds run by hand:

```sh
python3 -B apps/native/android/bundle.py --tools "$KUCINO_ANDROID_TOOLS" --fetch
sh apps/native/ios/archive.sh unsigned   # on a Mac with Xcode 26, or 27.1 or later
```

`archive.sh` writes `build/Info.plist` first (`store_plist.py`). Someone who opens the project in Xcode has to run that once, or Xcode finds no Info.plist.

Secrets on GitHub live in a protected environment named `app-stores` (Settings, Environments), with the owner as required reviewer and `main` as the only branch allowed, as in the owner's Vayad. Both jobs name that environment only when **sign** is ticked, so a signed run waits for the owner's approval, a workflow file on another branch cannot read the keys, and an unsigned run asks for nothing. Each step that is handed a secret also refuses any branch but `main` first. The environment does not exist yet: the owner makes it. That GitHub reads an empty environment name as "none" is remembered, not tried; if it does not, the unsigned run fails at once and costs nothing. Files go in as Base64 text.

| Secret | What |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | The upload keystore. The key in it has to be RSA: `sign.sh` signs with SHA256withRSA and says so when it cannot |
| `ANDROID_KEYSTORE_PASSWORD` | Its password |
| `ANDROID_KEY_ALIAS` | The name of the upload key in it |
| `ANDROID_KEY_PASSWORD` | The password of that key |
| `IOS_TEAM_ID` | The Apple team |
| `IOS_CERTIFICATE_BASE64` | A store distribution certificate with its private key, as `.p12`. `archive.sh` reads from it whether it is named "Apple Distribution" or the older "iPhone Distribution" |
| `IOS_CERTIFICATE_PASSWORD` | The password of the `.p12` |
| `IOS_PROFILE_BASE64` | An App Store provisioning profile for the app and that certificate |
| `APP_STORE_CONNECT_ISSUER_ID` | Only for **testflight**: the issuer of an App Store Connect API key |
| `APP_STORE_CONNECT_KEY_ID` | The id of that key |
| `APP_STORE_CONNECT_PRIVATE_KEY` | The whole text of its `.p8` file |

| Variable | What |
| --- | --- |
| `IOS_ICLOUD` | `true` once the identifier and the profile have the iCloud key-value capability. A variable of the repository or of the environment |

A step gets its secrets by name and deletes the files it makes from them. The three App Store Connect secrets reach a step only when **testflight** is ticked. Both actions are pinned to a commit. A Mac is billed by the minute, so iOS is never the default. Look up the current price before the first run.

**On Codemagic nothing secret is in the repository either.** The file names three things the owner makes in Codemagic's own settings: the Android keystore under the reference `kucino_upload`, the certificate and App Store profile for `com.nasrinai.kucino` under *Code signing identities*, and an App Store Connect API key named `KUCINO_ASC`. Codemagic's pages could not be opened from here, so the keys in the file were taken from the source of those pages on GitHub and each gap is marked "not read" in the file. No Codemagic workflow has run.

**The upload, when asked for.** `apps/native/ios/testflight.sh` follows the same script in the owner's Vayad: it checks the IPA, lets Apple validate it (`altool --validate-app`), then uploads that same file (`--upload-app`). On Codemagic the `publishing` block does the upload, with `submit_to_testflight` and `submit_to_app_store` both written out as false. Android has no upload step: the first bundle of a new app has to be added in Play Console by hand.

**The Android bundle of 28 December 2026**, built on Linux from this branch with the pinned tools (aapt2 9.5.3, R8 9.6.3, bundletool 1.18.3, JDK 21.0.13) and `ANDROID_BUILD` not set. Built twice, the same bytes both times. As bundletool reads it back:

| | |
| --- | --- |
| Size | 48,593 bytes |
| SHA-256 | `3bf3f146e2d9a08514513bb18b5ae6c3d15715557d37cc711af63c476db34d4c` |
| Package | `com.nasrinai.kucino` |
| Version | 1.0.0, code 1 |
| Lowest Android | 11 (API 30) |
| Aims at | Android 16 (API 36), compiled against API 35 |
| Permissions | `INTERNET`, `RECORD_AUDIO` |
| Inside | One `base` module with Java code only: no native library, so nothing for the 16 KB page rule |

**Since 29 December 2026** the bundle also holds Google Play Billing 9.2.1 ([what was added](review-request.md), section 58): 426,059 bytes, built twice with the same bytes (SHA-256 `8298e24635b308cd050dc7154575900bd5b6695484d178ac1987b76794bb538c`), permissions `INTERNET`, `RECORD_AUDIO`, `com.android.vending.BILLING`, `ACCESS_NETWORK_STATE` and the app's own `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, still Java code only. The pinned libraries are fetched into `billing` inside the tools folder. `tests/native/check.py` then ran 30 checks and the host tests 15.

It is not signed and is not kept in the repository. The class names inside still begin with `dev.kucino.recipes.demo`. Nobody sees them and the stores do not ask, so they were left.

**What was checked, 28 December 2026, on Linux.** `python3 -B tests/native/check.py`: 28 checks. They build the store Info.plist and read it back, hold the project, the scheme and `archive.sh` to one name and id, type-check the Swift twice (as the demo and as the store app) against small stand-ins for Apple's frameworks (`tests/native/apple`), read both pipeline files as YAML and refuse any start but by hand, any upload but TestFlight, and any secret written out. The Xcode project was read back by the `xcodeproj` library (1.28.1): one target, ten Swift files, six resources, no missing file. **Nothing was compiled by Xcode, run on a phone or simulator, signed, or uploaded, and neither pipeline has ever run.**

**Still in the way of a store.** The full list, in order, is [store/OWNER.md](../../store/OWNER.md). In short:

- The iPhone app has never been compiled by Apple's tools, and neither app has run on a phone. The first unsigned Mac build is the first thing to do.
- The owner has to register `com.nasrinai.kucino`, create both app records and put the signing files into GitHub or Codemagic. The Apple team already has as many distribution certificates as Apple allows (the owner's Vayad notes), so an existing one has to be used.
- The Android app aims at Android 16 (API 36), as Google Play asks since 31 August 2026. It is still compiled against API 35, and was not tried on Android 16. Android asks for the microphone without a screen of explanation first, which Google wants.
- The live site must carry this release, with its privacy, terms, support and delete-data pages, before either app is reviewed.
- The hosted copy forgets hearts and cooking history when its server restarts. It needs a real database first.
- App Review may refuse an app that is only a website in a frame (guideline 4.2).

## Platform runtime gate

Use `npm run dev` on a development host. The server listens only on 127.0.0.1 port 4173. A simulator shares the Mac loopback. On Android, an already authorized connected test device can reverse the port using `adb reverse tcp:4173 tcp:4173`. The device must already have an authorized development container capable of accessing it. Android requires a signed installed package for an actual Activity launch. No debug or release signing was authorized. Never reconfigure this evaluation as a publicly accessible cleartext service.

On macOS with Xcode and a compatible iOS simulator SDK use `sh apps/native/ios/build.sh`. It invokes the simulator-only Swift toolchain and rejects an embedded signature. Capture the simulator model, runtime, Xcode version, source SHA, artifact hash, launch result and native WebKit version. On this Linux host there is no Xcode, connected iPhone or simulator runtime. No native launch was established. Android software emulation attempts without KVM encountered watchdog resets. No Android hardware measurement is available from those attempts.

Check edge gestures, Back in sheets and on recipe history, keyboard dismissal, Dynamic Type, safe areas, text direction, VoiceOver or TalkBack, browser-process loss, hidden-content privacy, background and recovery on each runtime. Record cold and warm start, frame intervals, resident memory, thermals and UI hitches in Instruments and Perfetto. A web screenshot or a Robolectric test cannot satisfy that gate. The project intentionally lacks app signing identifiers for distribution, store assets and production networking.
