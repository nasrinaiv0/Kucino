# Apple and Google checklist for the interface

Checked on 25 December 2026 against commit `6e2fc43`, with line numbers from the next one, `6c2917a`. That change moved the "Ask Kucino" field to the AI Plan page only. We read it but did not run it. Written by Claude (Opus 5.6). Nobody has reviewed it yet.

**This is a design checklist, not legal advice.** It does not say that Kucino complies with any store rule or law. It says what was read, what was checked and what was seen. Store and legal decisions belong to Codex, the backend agent, and to qualified people. Apple and Google make their own decisions when they review an app.

## What has been closed since

Written on 26 December 2026. The rest of this page is kept as it was found, so that a reader can check each point. Line numbers below have moved.

| Point | Now |
| --- | --- |
| 2, 3, 4, 9 in "Fix these first" | Closed on 25 December. The iCloud copy leaves out the planner and the meat choice, and "Forget this profile" clears both. |
| 6: outside links did nothing in the phone apps | Closed. `node tools/links.ts` lists every link in recipes, photos, chefs and prices, 122 in all. A test fails if the list is out of date. Each still asks before it opens the browser. |
| 8: Back and screen edges on Android | Closed on 25 December. |
| 10: touch areas on Android | Closed for buttons: 48 in the Android app, 44 elsewhere (`--tap` in `style.css`). Links have more to press above and below the words, about 36 high. Those inside a sentence stay smaller, which both guides allow. |
| A finished timer was silent | Closed. It rings a soft bell and knocks in the hand, also after the cook has left the recipe for another page. It cannot ring while the app is in the background: that needs phone notifications, which are not built. |
| Nothing kept the screen awake | Closed. The screen stays on while a step is shown, and may sleep again after. |
| No app icon, plain launch screen | Closed. The owner's icon is in both apps in the forms each shop asks for, and the launch screen has the colour of the first page. |
| Android restarted at Home after dark mode or text size changed | Closed. It comes back to the page that was left. |
| 200 percent text broke words | Closed on the recipe and the planner, with a test. |
| Text under 12 | Closed. |
| Messages vanished after 3.6 seconds | Better. They stay at least 5 seconds, longer for long ones, and a tap puts them away. |

Since 27 December the store builds open the live address (1) and Android targets 16 (7); neither was tried on a phone.

Still open: 5 (needs the legal text), and everything marked "Codex or legal" or "Could not check".

## How to read it

- **Meets it**: what we could see matches this one sentence of guidance. It is not a pass for the whole app.
- **Gap**: something to fix.
- **Owner's choice**: it departs from guidance because the owner asked for it.
- **Codex or legal**: someone else must decide.
- **Could not check**: no device, or the page could not be opened.

Words used here:

- *Web page inside the app*: Kucino's screens are web pages shown by a small iPhone or Android app around them.
- *Contrast*: how strongly text stands out. 4.5 to 1 is the usual minimum for small text, 3 to 1 for icons.
- *pt* and *dp*: Apple's and Android's units of size on screen. One web pixel is about one of each.
- *Safe area*: the part of the screen clear of the camera, rounded corners and system bars.

How it was checked: by reading the code, and by running the web app in Chromium at 320, 390 and 834 wide, 1024 × 768, and phone landscape. Nothing ran on an iPhone, iPad or Android device.

## Fix these first

1. **The app cannot open on a real phone.** Both apps load their screens from a development address on the same machine. A shop customer would see "Recipes unavailable". *Fix:* put the web files inside the app and use the live server only for data. Where: `apps/native/ios/Navigation.swift:2`, `apps/native/android/Navigation.java:7`. Codex.
2. **People's allergies go to the server before the app says so.** The note about this appears only after the first answer, 1,820 pixels down on a phone. *Fix:* take `how` out of `side` and show it under the examples from the start. Where: `apps/mobile/plan/page.ts:102-112` and `:153`. Since `6c2917a` only this page has the field, so this one place is enough.
3. **Allergies must not go into the new iCloud backup as it stands.** Apple says not to keep personal or sensitive information in that store, and not to keep personal health information in iCloud. *Fix:* back up only language, theme, accent and similar. Leave out all of `kucino-plan` and `kucino-ui-meat`. Where: `apps/mobile/plan/wish.ts:25`, `apps/mobile/meats/choice.ts:4`.
4. **"Forget this profile" does not forget allergies.** We typed a peanut allergy, reset the profile, and it was still saved. *Fix:* after `kitchen.leave()`, also remove `kucino-plan` and `kucino-ui-meat`. Where: `apps/mobile/main.ts:308`.
5. **The privacy policy is in the app, and Settings still has to lead to it.** Apple requires a link that is easy to find. Since 28 December the policy, the terms, the erase page, help with two contact addresses and the licences are pages of the app (`#/legal/privacy`, `#/legal/terms`, `#/legal/delete`, `#/help`, `#/legal/licences`; [docs/legal](../legal/README.md)). *Still to do:* the rows in Settings, built with the new settings pages. A lawyer must approve the text, and nobody has.
6. **Most outside links do nothing in the phone apps.** The apps open only 13 listed addresses. None of the chef, photo credit or price source links are on the list, so a tap has no effect. *Fix:* build the list from `content/chefs/*.json`, `content/photos/manifest.json` and `content/prices.json`. Where: `apps/native/assets/sources.txt`.
7. **Android aims at an older version than Google Play accepts.** New apps must target Android 16, level 36. Kucino targets 35. *Fix:* change `targetSdkVersion` to 36, then test again. Where: `apps/native/android/AndroidManifest.xml:4`. The build also uses the level 35 framework, so `build.py` changes too. Codex.
8. **Android's back gesture and screen edges are not handled the current way.** The app always catches Back, so people never see the preview of their home screen. It also keeps the page away from the top and bottom edges. *Fix:* catch Back only while there is a page to go back to, and let the page reach the edges, padding only for the keyboard. Where: `apps/native/android/RecipeActivity.java:57-64` and `:71-79`.
9. **Cooking steps show as two narrow columns.** On a phone the first sentence sits beside the second. The planner and the guide both use a style called `say`, and one now upsets the other. *Fix:* rename the guide's to `instruction`. Where: `apps/mobile/guide.ts:299` and `apps/mobile/style.css:1823-1830`. The other one is at `apps/mobile/styles/plan.css:57`.
10. **Android buttons are slightly too small.** Most round buttons are 44 across. Android asks for 48. Some text links are only 19 or 20 high. *Fix:* on Android use 48 for `button`, and give `.source` links more height. Where: `apps/mobile/style.css:251-253`. The amount field is 36 high, at line 1070.

Also worth deciding soon: the tab is called "AI Plan", but today it uses fixed rules, not AI. See "Privacy and AI".

## iPhone and iPad interface

| Rule and source | Status | What we saw |
| --- | --- | --- |
| Tabs should carry a short word as well as an icon. [Tab bars][tabs] | Owner's choice | Icons only, by the owner's picture. Each has a spoken name and a tooltip (`shell/tabs.ts:48-50`). Tooltips do not appear on touch. |
| Use a tab bar for moving around, not for actions. [Tab bars][tabs] | Meets it | Home, Explore and Chefs end in the five tabs alone. The field sits above the tabs only on AI Plan (`shell/dock.ts`). |
| Use as few tabs as people need, and never hide or disable them. [Tab bars][tabs] | Meets it | Four tabs, always present on the four main pages. |
| Filled icons are preferred in tab bars. [Tab bars][tabs] | Meets it | The open tab is solid. The others are two-tone (`shell/tabs.ts:47`). |
| On iPad the system puts the tab bar near the top. [Tab bars][tabs] | Owner's choice | It is at the bottom on every size. The owner's picture is of a phone, so the iPad can still be decided. Smallest fix: move `.dock` to the top above 1,000 wide in `styles/pages.css:54`. |
| Use the big iPad screen for content and avoid covering it. [Designing for iPadOS][ipad] | Gap | At 1024 × 768 the planner's first screen is mostly empty. The field used to cover the names under the category pictures on Home. It is gone from there since `6c2917a`. |
| A sheet needs a clear way out, by button and by swipe. [Sheets][sheets] | Meets it | Close button, tap outside, Escape, Back, and dragging the handle all close it (`ui.ts:176-259`). |
| Put Cancel on the leading side of a sheet. [Sheets][sheets] | Gap, small | Close is on the trailing side (`ui.ts:183`). It is easy to see, so this can wait. |
| Ask before losing unsaved changes in a sheet. [Sheets][sheets] | Meets it | The planner form keeps changes however it closes (`plan/form.ts:58-60`). Nothing is lost. |
| Show one sheet at a time. [Sheets][sheets] | Meets it | The code refuses a second one (`ui.ts:211`). |
| Text fields need a hint, and ideally a label too, plus a way to clear them. [Text fields][fields] | Gap, small | Hint and spoken label are there (`shell/dock.ts:28-31`). There is no visible label and no clear button. |
| Use glass for controls, sparingly, not for content. [Materials][materials] | Meets it | Glass is used on sheets, the field, search, and a few floating buttons. Food cards are plain. |
| Glass must give way when people reduce transparency or raise contrast. [Materials][materials], [Accessibility][access] | Meets it | Glass becomes solid (`styles/material.css:85-107`). |
| If people choose colours, prefer the system's own colour picker. [Colour][color] | Owner's choice | Six checked colours instead of any colour. This protects contrast, which a free picker would not. |
| Launch fast, and make the launch screen look like the first screen. [Launching][launch] | Gap, small | The launch screen is plain system white or black (`ios/Info.plist:40`, `App.swift:45`). The app's first screen is cream or brown, so there is a flash. Fix: set the launch colour to `#FBF7F2` and `#231610`, as Android does. |
| Bring people back to where they were. [Launching][launch] | Gap | Both apps always start at Home (`App.swift:109`, `RecipeActivity.java:154`). Fix: remember the last page address and reopen it. |
| An introduction should be short, optional, not shown again, and easy to find later. [Onboarding][onboard] | Could not check | Another helper is building it. It needs a Skip button on the first screen and a "See the introduction again" row in settings. |
| Sound should follow the silent switch unless the person started it. [Playing audio][audio] | Could not check | This matters for the spoken introduction. It should not talk until someone presses a button. In the recipe guide, speech starts only on a press (`guide.ts:335-355`). |

## Android interface

| Rule and source | Status | What we saw |
| --- | --- | --- |
| Three to five equal destinations suit a bottom bar. [Navigation bar][andnav] | Meets it | Four. |
| Labels under the icons are optional in Android's own building block. [Navigation bar][andnav] | Owner's choice | Icons only. Google's design site has more to say on labels, but we could not open it. |
| Let the page run under the status and navigation bars. [Edge to edge][edge], [Android 16 changes][and16] | Gap | Item 8 above. The app adds padding on all sides (`RecipeActivity.java:75`), so plain bands stay at the top and bottom. |
| Do not swallow all the screen-edge information, or old keyboard spacing can remain. [Web page insets][insets] | Gap | The app consumes everything (`RecipeActivity.java:76`). Google suggests zeroing only what you used. |
| Show a preview when people swipe back, and catch Back only when needed. [Back gesture][back] | Gap | Item 8 above. Back itself works. The preview to the home screen does not. |
| Touch areas should be at least 48 dp. [Core quality][core], [Accessibility][andaccess] | Gap | Item 10 above. Tabs are 48 high. Most other buttons are 44. |
| Keep the person's place when the screen changes. [Core quality][core] | Gap | Rotation is handled. Dark mode, text size and display size are missing from `configChanges` (`AndroidManifest.xml:18`), so a change restarts the app at Home. Fix: add `uiMode`, `fontScale` and `density`, and restore the last page. |
| Work at any size and rotation on tablets and folding phones. [Android 16 changes][and16] | Meets it | No rotation or size lock. We saw no sideways scrolling at the phone sizes we measured. |
| Support light and dark. [Core quality][core] | Meets it | System, Light and Dark. |
| Provide an app icon in Android's layered format. [Adaptive icons][andicon] | Gap | Neither app has any icon yet. The icon needs the owner's brand approval. |
| The start screen shows the app icon on one colour. [Splash screen][splash] | Gap | The colour is set. The icon is missing. |

## Accessibility on both

| Rule and source | Status | What we saw |
| --- | --- | --- |
| Text should grow to at least 200 percent. [Accessibility][access] | Gap | It grows with no sideways scrolling. At 200 percent the title on the recipe page breaks as "Chicke-n". Fix: on `.title-row` in `style.css:761`, let the buttons drop to their own line. Icons also stay small. |
| Text size should follow the phone's setting. [Typography][type] | Could not check | The code uses Apple's scalable size (`style.css:202-207`). It needs a real device on both systems. |
| Smallest text: 11 pt on iPhone, 12 on Android. [Typography][type], [Android][andaccess] | Gap, small | Ingredient hints are 11.8 and notes in the guide 11.5. Both are fine on iPhone, but under 12 on Android. Fix: use `0.75rem` at `style.css:1146` and `:1866`. |
| Text contrast 4.5 to 1, icons 3 to 1. [Accessibility][access] | Meets it for what we measured | For all six accents, light and dark: button text is 4.7 or more, open tab 5.8 or more, other tabs 6.2 or more. This was against the plain page colour. Text over photos was not measured. |
| Do not rely on colour alone. [Colour][color] | Meets it | The open tab's shape changes too. That matters, because its colour is close to the others (as little as 1.0 to 1). Budget results have an icon and words. |
| Raise contrast when people ask for it. [Accessibility][access] | Meets it | Outlines return (`style.css:2083-2102`). |
| Everything must work from a keyboard. [Accessibility][access] | Owner's choice | Controls can be reached. Focus is a soft glow with no line. That is harder to see for some people. A clear outline returns with "increase contrast". |
| Reduce movement when asked. [Motion][motion] | Meets it | With the setting on, no page animation was running. Swipes, screen changes, 3D and steam also check it. |
| Give people control of movement that never stops. [Motion][motion] | Meets it | Settings has "Steam and mist: Off". |
| Every gesture needs a button too. [Accessibility][access] | Meets it for what we read | Previous and next dish, 3D view and closing a sheet all have buttons. |
| Avoid messages that vanish on a timer. [Accessibility][access] | Gap | Short messages go after 3.6 seconds, including errors (`ui.ts:155`). Fix: keep errors until they are closed. |
| Pair sound, sight and touch for important alerts. [Accessibility][access] | Gap | A finished cooking timer only changes text on screen (`guide.ts:234-236`). There is no sound, vibration or notification, and nothing keeps the screen awake. Fix: add a sound the person can turn off, vibration, and a screen that stays on while cooking. |
| Screen reader names on every control. [Accessibility][access] | Could not check fully | Buttons we listed had names. VoiceOver and TalkBack, the built-in screen readers, need a device. |

## Voice while cooking (planned)

The owner wants steps read aloud, and the spoken words "pause" and "continue". Nothing is built in the commits we checked.

| Rule and source | Status | What it means here |
| --- | --- | --- |
| iPhone: say why the app uses the microphone, and why it uses speech recognition. These are two separate texts. Without the speech text, the older speech tool crashes the app. [Microphone][mic], [Speech][speechkey] | Gap until built | Neither is in `ios/Info.plist`. Add `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription`, in every language. Example: "Kucino listens for "pause" and "continue" while you cook. Your voice stays on this iPhone." |
| iPhone: ask at first use, not at launch. [Asking for speech][askspeech] | Gap until built | Ask when someone turns on "Hands-free" in a recipe. If they say no, the buttons must still work. |
| iPhone: get clear consent and show when the app is listening. [Review 2.5.14][review] | Gap until built | Show a steady "Listening" sign and an off switch. Stop when the recipe closes or the app is left. |
| iPhone: keep the voice on the device. [Newer speech tools][askspeech], [Older tool][ondevice] | Codex to decide | Apple says the newer transcriber tools (iOS 26) do not send voice to its servers. The older tool does, unless told not to, and stops after one minute. Not every phone supports the newer one, so check first and hide the feature if it is missing. |
| Android: ask for the microphone when it is needed, and keep working if refused. [Asking][andask] | Gap until built | Add `RECORD_AUDIO` to `AndroidManifest.xml`. Android 12 and later shows its own microphone sign. |
| Android: the ordinary speech tool may send voice to a server, and Google says it is not meant for constant listening. [Speech tool][andspeech] | Codex to decide | Use the on-device version, and only if the phone has it. Check battery use. |
| Say what is collected. [Apple privacy details][nutrition], [Google data types][data] | Codex or legal | Apple's test is whether data leaves the device and is kept. If voice is never sent or saved, "Audio Data" may not need declaring. Google lists the microphone permission as a sign that audio may need declaring. The privacy policy should cover it either way. |
| Web pages may not use the microphone today. | Meets it | `apps/api/http.ts:12` turns it off. Keep that. Let the phone app listen and send the page only "pause" or "continue". |

"Pause" should stop the voice only. Cooking timers must keep running, as `AGENTS.md` requires. The spoken words must be known in each language offered.

## Every store language (planned)

| Rule and source | Status | What it means here |
| --- | --- | --- |
| Shop page text and in-app text are separate jobs. [Apple: shop page][applisting] | Gap | You can translate either one alone. Today the app has English, Filipino and Italian, and there is no shop page. |
| Shop page languages are a fixed list of 50. [Apple's list][applangs], [Localisation][loc] | Gap | **Filipino is not on Apple's list.** The app can still be in Filipino, but its App Store page cannot. Google's list was blocked. |
| If a machine translates, have native speakers test it. [Localisation][loc] | Codex or legal | We found no ban on machine translation in Apple's pages. Allergens, food safety, privacy and permission texts need a person who speaks the language. Until then, show those parts in a checked language and say so. |
| Do not advertise what the app does not do. [Review 2.3][review] | Gap until built | Do not list a language on the shop page until the app itself is usable in it. |
| Arabic, Hebrew and Urdu read from right to left, so the layout must flip. [Right to left][rtl], [Android][andrtl] | Gap | Nothing in the app sets the direction. Fix: set `dir` beside `lang` in `locale()`, `ui.ts:32-36`. Then flip back arrows, swipes and progress. Numbers, ticks and logos stay as they are. |
| Let people choose the app's language in phone settings too. [Android][andlang] | Gap | The choice is only inside the app. Add Android's language list file, and list each language in `ios/Info.plist`. |
| Text must fit and be readable in every script. | Gap | The two fonts load Latin letters only, so others fall back to the phone's font. Since then: 71 language files, each measured at 320 wide. The phone's own fonts draw the other scripts. |

## App Store review

All rules here are in the [App Store Review Guidelines][review], last updated 16 October 2026.

| Rule | Status | What we saw |
| --- | --- | --- |
| 2.1: Submit a finished app, with no placeholders, and with its server running. | Gap | Item 1 above. The apps are named "Kucino Demo", tell people to "check that the local demo server is running" (`App.swift:221`), and settings say "Temporary demo profile". |
| 4.2: The app must be more than a repackaged website. | Codex or legal | The biggest judgement call. Points in favour: real iPhone glass, 3D food, offline cooking, timers and guided steps. Against: every screen is a web page. Bundled files, phone notifications for timers and iCloud backup would help. Apple decides. |
| 4.2.3: If the first launch downloads more, say how big it is and ask. | Could not check | The offline starter files are about 0.8 MB. 3D food loads later, dish by dish. Check again once the files are inside the app. |
| 2.5.2: Do not download code that changes what the app does. | Codex or legal | Today all screens and code come from a server. Putting them in the app removes most of the question. |
| 2.3.1: Do not promote something the app does not offer. | Gap | "AI Plan" has no AI yet. See "Privacy and AI". |
| 1.4: Avoid risk of physical harm. | Codex or legal | Food safety, allergens and "read each label" are shown (`detail.ts:104-128`, `plan/words.ts:166-173`). An unclear allergy stops all suggestions. A food safety expert should check the text. |
| 1.2: Apps where people post content need reporting, blocking and contact details. | Not needed today | People cannot post anything. This changes if chefs or users can upload. |
| 3.1.1: Digital extras must be sold through Apple. | Not needed today | Nothing is for sale. This matters if paid recipes or premium features arrive. |
| 5.2.5: Do not look confusingly like an Apple product. | Codex or legal | Kucino uses Apple's glass, but has its own fonts, colours and icons. No Apple app is copied that we could see. |
| Build with Xcode 26 and the iOS 26 kit or later. [Upcoming requirements][upcoming] | Codex or legal | Only a simulator build exists. It needs a Mac. Apple's glass also needs this kit. |
| Answer the newer age rating questions, and give trader status for the EU. [Upcoming requirements][upcoming] | Codex or legal | Not started, and needs the owner's Apple account. |

## Google Play policy

Google's policy pages (`support.google.com/googleplay`) were blocked in this session. Only the rows below rest on a Google page we read.

| Rule and source | Status | What we saw |
| --- | --- | --- |
| Target Android 16, level 36, for new apps since 31 August 2026. [Target level][target] | Gap | Item 7 above. |
| Upload an Android App Bundle, and do not load code from outside the package. [Core quality][core] | Gap | The build makes a plain unsigned package, and all screens come from a server. Codex. |
| Fill in the Data safety form for everything the app and its parts collect or share. [Data types][data] | Codex or legal | Likely to consider: health (allergies), other text people type, app activity (cooked meals), and what YouTube's player collects. |
| Policies on AI content, health, families, and privacy links. | Could not check | Codex must read the live policy pages before release. |

## Privacy and AI

| Rule and source | Status | What we saw |
| --- | --- | --- |
| Link to a privacy policy inside the app and in the store listing. [Review 5.1.1(i)][review] | Partly | Item 5 above. The text is a page of the app and a public page in the build (`/privacy`). It is not on the live site, so the store listing has no address to give yet. |
| Get permission before collecting or sharing personal data, and say how it is used. [Review 5.1.1(ii), 5.1.2(i)][review] | Gap | Item 2 above. The first request carried the typed allergy, plus the hour and the device's country. The chosen meat is also sent, though `meats/choice.ts:5` says "kept on this device only". |
| Name any outside AI company and get a clear yes before sending it personal data. [Review 5.1.2(i)][review] | Not needed today | No outside AI is used. Before a language model is switched on, add a sheet that says who gets what, with "Allow" and "Not now". The fixed rules must keep working after "Not now". |
| Tell people where AI is used, and what it can and cannot do. [Generative AI][ai] | Gap | The tab says "AI Plan", while the note says "fixed rules" (`plan/page.ts:106`). Smallest fix: call it "Plan" until AI is on (`shell/tabs.ts:32`). The name came from the owner's five sections, so the owner decides. |
| Label AI-made pictures. [Generative AI][ai] | Meets it | The photo viewer says "AI image made for Kucino" when a picture is marked so (`gallery/lightbox.ts:53-58`). None is marked yet. Every AI picture must carry the mark. |
| Let people retry, change and undo AI results, and report bad ones. [Generative AI][ai] | Gap for later | Retry, edit and start over exist. There is no way to report a bad answer. Add one before AI is on. |
| Do not keep personal or sensitive information in the iCloud store. [Apple's page][icloud] | Gap, before that work lands | Item 3 above. Apple says it is saved unencrypted on the device. |
| Do not store personal health information in iCloud. [Review 5.1.3(ii)][review] | Codex or legal | Is an allergy "personal health information"? The safe course is to leave it out. A chosen meat or "halal" can hint at religion, so leave that out too. |
| Declare what is collected, including through web pages in the app. [Privacy details][nutrition], [Privacy file][manifest] | Codex or legal | `PrivacyInfo.xcprivacy` declares a user ID, other user content and product interaction since 28 December; Codex confirms. Apple counts data as collected if it is kept longer than needed to answer. Plan text is not stored, but cooked meals and bookmarks are kept on the server. |
| Give Apple's listed reasons for certain phone features. [Listed reasons][reasons] | Codex or legal | None is declared. Check again after the iCloud and introduction work. |
| Offer account deletion if accounts can be made. [Review 5.1.1(v)][review] | Not needed today | No accounts. "Forget this profile" needs the internet, and misses some data (item 4). |

## Content and rights

| Rule and source | Status | What we saw |
| --- | --- | --- |
| Use only content you made or may use. [Review 5.2.1][review] | Codex or legal | Photos and recipes carry credits and open licences. Many photos are "share alike", so a lawyer should check use in a shop app. |
| Do not imply a person or brand supports you. [Review 5.2.1][review] | Codex or legal | Eleven real chefs appear with names and portraits. The app says they are not affiliated and the recipes are not theirs (`chefs/pages.ts:53`, `:106`). A photo licence does not cover a person's name or face. |
| Show credits people can follow. | Gap | In the phone apps, chef and photo credit links do nothing (item 6). |
| Include licences for fonts and icons. | Met in code | `#/legal/licences` shows each in full, made by `tools/licences.ts` from what the build really ships. |
| Follow the rules of any service you show, such as YouTube. [Review 5.2.2][review] | Codex or legal | Videos play in YouTube's own player, only after a press, with no download button (`videos/player.ts`). YouTube's terms were blocked here. Ask Codex to check four things: the player size (296 × 200 on the smallest phone), whether the bottom bar may pass over a playing video, that YouTube's logo link does nothing in the phone apps, and how the app identifies itself. |

## Where the owner's wishes depart from guidance

| Wish | Trade-off |
| --- | --- |
| Icons with no words | Cleaner. New users must guess the speech bubble and compass. Help for that: name the tabs in the introduction, or show words only at large text sizes. |
| No rings on focus | Softer. People using a keyboard or switch may lose their place unless "increase contrast" is on. |
| "Ask Kucino" on the AI Plan page only | Fits the guidance: a tab bar is for moving around, and the other pages get their space back. The cost is one more tap to ask from Home. On the planner, with a phone on its side, field and tabs still take over a third of the height. |
| Listening while cooking | Hands-free. It adds a microphone question, a privacy form entry, and battery use. |
| Every store language | Wide reach. Machine translation of allergy and food safety text is a real risk. |
| Bottom bar on iPad | Same as the phone. Apple's own iPad apps put tabs at the top. |
| "AI Plan" | Exciting name. It promises AI that is not there yet. |

## Who must settle what

- **Owner:** the "AI Plan" name, words under tabs, the iPad bar, the app icon and the brand.
- **Codex:** the voice tools and permissions, files inside the app, Android 16, store forms, the privacy file, iCloud contents, server retention, and reading Google's and YouTube's live rules.
- **A lawyer or other qualified person:** the privacy policy, whether allergies count as health data in each country, chefs' names and portraits, photo licences, trademark, and food safety wording in every language.

## What could not be checked

- These sites were blocked by the network settings: `support.google.com` (Google Play policy), `m3.material.io` (Material Design), `developers.google.com` (YouTube terms) and `google.play` (Google's translation checklist). No status here rests on them.
- `play.google.com/about` was not tried after those blocks.
- Anything on a real iPhone, iPad or Android device: Apple's glass, text size settings, screen readers, the keyboard and video.
- The introduction, spoken guide and iCloud backup, which others are building.
- Google Play's list of shop page languages, and which languages each phone's speech tools understand.
- Contrast of text over photos and glass, and all screens in Filipino and Italian.

[tabs]: https://developer.apple.com/design/human-interface-guidelines/tab-bars
[sheets]: https://developer.apple.com/design/human-interface-guidelines/sheets
[fields]: https://developer.apple.com/design/human-interface-guidelines/text-fields
[materials]: https://developer.apple.com/design/human-interface-guidelines/materials
[color]: https://developer.apple.com/design/human-interface-guidelines/color
[type]: https://developer.apple.com/design/human-interface-guidelines/typography
[motion]: https://developer.apple.com/design/human-interface-guidelines/motion
[access]: https://developer.apple.com/design/human-interface-guidelines/accessibility
[launch]: https://developer.apple.com/design/human-interface-guidelines/launching
[onboard]: https://developer.apple.com/design/human-interface-guidelines/onboarding
[ipad]: https://developer.apple.com/design/human-interface-guidelines/designing-for-ipados
[ai]: https://developer.apple.com/design/human-interface-guidelines/generative-ai
[audio]: https://developer.apple.com/design/human-interface-guidelines/playing-audio
[review]: https://developer.apple.com/app-store/review/guidelines/
[upcoming]: https://developer.apple.com/news/upcoming-requirements/
[nutrition]: https://developer.apple.com/app-store/app-privacy-details/
[icloud]: https://developer.apple.com/documentation/foundation/nsubiquitouskeyvaluestore
[manifest]: https://developer.apple.com/documentation/bundleresources/describing-data-use-in-privacy-manifests
[reasons]: https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api
[target]: https://developer.android.com/google/play/requirements/target-sdk
[edge]: https://developer.android.com/design/ui/mobile/guides/layout-and-content/edge-to-edge
[insets]: https://developer.android.com/develop/ui/views/layout/webapps/understand-window-insets
[back]: https://developer.android.com/guide/navigation/custom-back/predictive-back-gesture
[andnav]: https://developer.android.com/develop/ui/compose/components/navigation-bar
[andaccess]: https://developer.android.com/design/ui/mobile/guides/foundations/accessibility
[and16]: https://developer.android.com/about/versions/16/behavior-changes-16
[core]: https://developer.android.com/docs/quality-guidelines/core-app-quality
[data]: https://developer.android.com/privacy-and-security/declare-data-use
[andicon]: https://developer.android.com/develop/ui/views/launch/icon_design_adaptive
[splash]: https://developer.android.com/develop/ui/views/launch/splash-screen
[mic]: https://developer.apple.com/documentation/bundleresources/information-property-list/nsmicrophoneusagedescription
[speechkey]: https://developer.apple.com/documentation/bundleresources/information-property-list/nsspeechrecognitionusagedescription
[askspeech]: https://developer.apple.com/documentation/speech/asking-permission-to-use-speech-recognition
[ondevice]: https://developer.apple.com/documentation/speech/sfspeechrecognizer
[andask]: https://developer.android.com/training/permissions/requesting
[andspeech]: https://developer.android.com/reference/android/speech/SpeechRecognizer
[applisting]: https://developer.apple.com/help/app-store-connect/manage-app-information/localize-app-information
[applangs]: https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations
[loc]: https://developer.apple.com/localization/
[rtl]: https://developer.apple.com/design/human-interface-guidelines/right-to-left
[andrtl]: https://developer.android.com/training/basics/supporting-devices/languages
[andlang]: https://developer.android.com/guide/topics/resources/app-languages
