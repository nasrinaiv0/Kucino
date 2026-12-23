# Native recipe demo

## Scope and acceptance plan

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

## Platform runtime gate

Use `npm run dev` on a development host. The server listens only on 127.0.0.1 port 4173. A simulator shares the Mac loopback. On Android, an already authorized connected test device can reverse the port using `adb reverse tcp:4173 tcp:4173`. The device must already have an authorized development container capable of accessing it. Android requires a signed installed package for an actual Activity launch. No debug or release signing was authorized. Never reconfigure this evaluation as a publicly accessible cleartext service.

On macOS with Xcode and a compatible iOS simulator SDK use `sh apps/native/ios/build.sh`. It invokes the simulator-only Swift toolchain and rejects an embedded signature. Capture the simulator model, runtime, Xcode version, source SHA, artifact hash, launch result and native WebKit version. On this Linux host there is no Xcode, connected iPhone or simulator runtime. No native launch was established. Android software emulation attempts without KVM encountered watchdog resets. No Android hardware measurement is available from those attempts.

Check edge gestures, Back in sheets and on recipe history, keyboard dismissal, Dynamic Type, safe areas, text direction, VoiceOver or TalkBack, browser-process loss, hidden-content privacy, background and recovery on each runtime. Record cold and warm start, frame intervals, resident memory, thermals and UI hitches in Instruments and Perfetto. A web screenshot or a Robolectric test cannot satisfy that gate. The project intentionally lacks app signing identifiers for distribution, store assets and production networking.
