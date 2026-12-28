# Store pack: words, forms and steps

Written on 27 December 2026 for the owner. **These are drafts, not legal advice.** Nothing here has been sent to a store. A lawyer should read the privacy policy, and Codex the forms, before anyone presses submit. What each rule asks is in [platform-checklist.md](platform-checklist.md) and [compliance.md](compliance.md).

Words in **[square brackets]** are the owner's to fill in. The policy must not be published while any are left.

## Listing, English

| Field | Limit | Text |
| --- | --- | --- |
| Name, both stores | 30 | Kucino |
| Subtitle, Apple | 30 | Real dishes, down to the gram |
| Short description, Google | 80 | See every ingredient of a dish, with the right amount for the people you feed. |
| Keywords, Apple | 100 | recipe,cooking,ingredients,portion,meal,planner,grocery,filipino,vegetarian,halal,allergy,kitchen |
| Category | | Food & Drink |
| Promotional text, Apple | 170 | Turn a dish around in 3D, take it apart, and see what goes in. Say how many people eat, and every amount follows. |

**Description, both stores (at most 4,000):**

> See what is really in a dish.
>
> Kucino shows food the way it looks on the table, then takes it apart into its raw ingredients, each with its amount. Say how many people eat, and every amount follows.
>
> • Turn dishes in 3D and open them up
> • Cook step by step with large text, timers and a voice that reads aloud
> • Say your budget and how many you feed, and get dishes with a shopping list
> • Plan breakfast, lunch, dinner and snacks for the week
> • Vegetarian, halal-friendly or anything: you choose what you see
> • Tell Kucino your allergies and get a warning on dishes that hold them
> • Browse dishes by country, from the Philippines to Finland
>
> No account needed.
>
> Prices and nutrition are estimates. Always read the label: Kucino can miss an allergen. "Halal-friendly" is our reading of the ingredients, not a certificate. Many pictures are made with AI. Many recipes have not been cooked by us yet.

Do not add: chefs' names, "certified", health promises, or "AI" as a feature while plans are made by fixed rules (Apple 2.3.1).

**Screenshots** are taken from the finished version, never drawn. Apple wants a set for a large iPhone and one for a 13-inch iPad. Google wants a phone set, a tablet set and a 1024 × 500 banner. The current sizes must be read on both consoles.

## Privacy policy, draft

> **Kucino privacy policy**
> Last changed: **[date]**
>
> Kucino is made by **[company or person, address]**. Questions: **[contact e-mail]**.
>
> **In short.** There is no account. We do not ask for your name, e-mail or location. We show no adverts and sell nothing about you.
>
> **What stays on your device.** Your allergies, how you eat, the countries you like, your budget, your household, your week plan, your language and your colours. Dishes you loved or cooked are kept there too. The app asks your phone to leave the answers out of its backup.
>
> **What our server gets.** When you ask for a plan, your answers, allergies and diet go to our server so it can do the sums. It does not keep them. Hearts and the dishes you marked as cooked are kept under a random number, not your name, and are counted together with other people's. Our server is in Singapore and is run for us by Vercel. Like every web host it sees your internet address.
>
> **iPhone and iCloud.** If you use iCloud, your saved recipes and your colours may be copied to your own iCloud. Your allergies, diet and plans are not.
>
> **Your voice.** If you press Talk, your phone listens for words such as "next" and "pause". We never receive the sound.
>
> **Videos.** They are played by YouTube. Nothing goes to YouTube until you press play. Then Google receives your internet address and may use cookies under its own policy.
>
> **Health and belief.** An allergy can say something about your health, and halal about your belief. You choose whether to answer. We use the answers only to show and warn about dishes.
>
> **How to erase it.** Settings, "Erase my data". It clears your device and what our server holds for you. It needs an internet connection. Or write to us.
>
> **Children.** Kucino is not made for children under **[age, for the lawyer]**.
>
> **Your rights.** You may ask what we hold, have it corrected or erased, and complain to your data protection office. In the Philippines that is the National Privacy Commission.
>
> **Changes.** We will write the new date here.

**For the lawyer:** is a separate "yes" needed for allergies and diet? What is the legal ground for keeping data in Singapore? Must the owner register, or name someone inside the European Union? How long does the host keep internet addresses (not checked)?

## The stores' privacy forms, draft answers

From reading the code. If a shared database is switched on, the hearts row becomes certain.

| Data | Leaves the phone | Kept | Suggested answer |
| --- | --- | --- | --- |
| Allergies, diet | Yes, with each plan | No | Not "collected" if used once and not kept. Codex and the lawyer decide, as it can count as health or belief. |
| Hearts, cooked dishes | Yes | Yes, under a random number | Collected, for the app to work. Not linked to a name. |
| Typed words in the chat | Yes, with each plan | No | As allergies |
| Voice | No | No | Not collected |
| Location, contacts, photos, advertising number | Never asked for | | Not collected |
| YouTube player | After a press | By Google | **Open.** The iPhone app lets the player reach two of Google's advertising addresses. Codex checks whether "no tracking" still holds. |

`apps/native/ios/PrivacyInfo.xcprivacy` declares, since 28 December, a user ID, other user content and product interaction, each for the app to work, linked to the random number and not for tracking. Codex confirms these against the form before the first upload.

**Age:** no violence, gambling or chat between people. Some recipes hold wine or beer, so say yes to mild alcohol references.

**Encryption:** the app only uses the phone's own and the web's standard encryption. `Info.plist` says so.

## Steps only the owner can take

1. Give the contact e-mail and the name of the company or person for the policy.
2. Say yes to the app's name in the stores, `com.nasrinai.kucino`. **It can never be changed after the first upload.**
3. Join the Apple Developer Program and open a Google Play Console account. Both cost money, and Google may ask new personal accounts to test with a group of people first. Read the present rules there.
4. Say yes to putting the new version on the live address, because the phone apps open it from there.
5. Say yes or no to a real database. Without one, hearts are not shared between people.
6. Make the signing keys and store them in GitHub's secrets. The names are in `.github/workflows/`. Never send a key in a chat or an e-mail.
7. Run the build once on GitHub. A Mac there costs build minutes.
8. Try the app on a real iPhone, iPad and Android phone before it is sent in.

**A risk to know:** Apple may refuse an app that is mostly a website in a frame (rule 4.2). Kucino answers with its own iPhone glass, speech, vibration, offline cooking and iCloud, but the reviewer decides.
