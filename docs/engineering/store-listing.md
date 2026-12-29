# Store pack: moved

Since 28 December 2026 everything for the two stores is in the [`store`](../../store/README.md) folder at the top of the repository. This page only points there, so that old links still lead somewhere.

| Looking for | Now in |
| --- | --- |
| Name, subtitle, keywords, descriptions, release notes | [`store/listing`](../../store/listing), one file for each field. `node tools/store.ts` holds each to its store's limit |
| Which file goes into which field of which console | [store/README.md](../../store/README.md#where-each-file-goes) |
| Apple's App Privacy and Google's Data safety answers, with the reason for each | [store/README.md](../../store/README.md#privacy-answers) |
| Health apps declaration, age rating, encryption | [store/README.md](../../store/README.md#the-other-forms) |
| What a reviewer checks, and what is still missing | [store/README.md](../../store/README.md#review-rules) |
| Notes for App Review | [`store/listing/app-store/review-notes.txt`](../../store/listing/app-store/review-notes.txt) |
| The owner's steps, in order, and the risks | [store/OWNER.md](../../store/OWNER.md) |
| How the two apps are built, signed and uploaded | [native-recipes.md](native-recipes.md#build-workflow) |

## Privacy policy and terms

The draft that stood here is gone. The texts people read are the public pages, written in another part of the work, and the stores are given their addresses:

- Privacy policy: <https://kucino.nasrinai.com/privacy>
- Terms: <https://kucino.nasrinai.com/terms>
- Erasing your data: <https://kucino.nasrinai.com/delete-data>
- Deleting an account: <https://kucino.nasrinai.com/delete-account> (there is none yet, and the page says so)
- Help: <https://kucino.nasrinai.com/support>

On 27 December 2026 these addresses did not answer yet. They have to be live, and say the same as the pages inside the app, before either app is sent for review. No lawyer has read them.

What each rule asks is still in [platform-checklist.md](platform-checklist.md) and [compliance.md](compliance.md).

## The owner console: sitting down the first time

The console is at `/owner/` of the site. It opens for one person, with three things together: the password, a set-up code that is used once, and from then on the code of one authenticator app. Nothing of this is switched on until the two database files were applied, which waits for your yes.

1. **Make your account.** In Supabase's dashboard: *Authentication*, *Users*, *Add user*, *Create new user*. Type your address and a long password that you use nowhere else, and tick *Auto Confirm User*.
2. **Make your set-up code.** In the dashboard open *SQL Editor*, paste this one line with your address in it, and press *Run*:
   `select private.owner_new('you@example.com');`
   It shows a code like `K7MQ-2XVN-9HBT`. It works once, for 30 minutes and five tries. If it says that no confirmed account has this address, step 1 is not done yet.
3. **Sit down.** Open `/owner/` on the site. Type your address and password, press *First time, or a new phone?*, type the set-up code, and sign in.
4. **Scan the picture** with an authenticator app (Passwords on iPhone, Google Authenticator, or another), and type the six digits it shows. You are in. From now on signing in asks for the password and the six digits, and never for a set-up code again.

**A new or lost phone.** In the dashboard: *Authentication*, *Users*, your account, and remove the old authenticator there (under its multi-factor entries). Then do steps 2 to 4 again. Running the line of step 2 again always ends what was before: until you have sat down again, nobody is the owner.

**If the sign-in says that an authenticator is already set up, and it is not yours.** Somebody who had your password put an authenticator on your account at Supabase. It opens nothing here, because only the one you sat down with counts, but it is in the way. In the dashboard remove every authenticator of your account, change the password, and do steps 2 to 4 again.

**If the set-up code is refused.** It is older than 30 minutes, or was tried five times. Run the line of step 2 again and use the new one.

**Taking the tables out again**, should you ever want that: the two files in [docs/engineering/undo](undo/owner.sql), `shop.sql` first and then `owner.sql`, each pasted into the SQL editor. The second refuses, and changes nothing, while the shop's tables are still there. They delete what the console and the shop keep (who the owner is, the settings, the plans, the purchases) and leave the accounts and what people saved.

**If the site stands behind Cloudflare** (the orange cloud is on for its name): add the variable `KUCINO_PROXIES` at the web host, with the address blocks from cloudflare.com/ips, both lists, separated by commas. Without it everything works, and the counts that stop a flood are per Cloudflare address instead of per visitor. It is no secret.

## In-app purchases: the two plans

Written 29 December 2026. The code for buying is in both apps and in the server, and it is **off**: the server answers "not available" until its variables are set, and no plan is asked for until `plans.required` is switched on. Nothing below was tried. There was no store account, no key, no purchase and no upload. The names of menus are as Apple's and Google's guides gave them on that day, or from memory where a guide could not be read (said at each place); consoles move their buttons.

**No price is written in this repository.** You choose the two prices in the two consoles. The app shows only the text the App Store or Google Play returns for the person's country. When the store does not answer, the app shows no price and no button to buy, only "Try again".

The names are fixed in the code. A different spelling in a console means the app finds nothing to sell.

| | Apple | Google |
| --- | --- | --- |
| Group or subscription | Subscription group `premium` | Subscription with product ID `premium` |
| Monthly | Product ID `com.nasrinai.kucino.premium.monthly`, 1 month | Base plan ID `monthly`, auto-renewing, 1 month |
| Yearly | Product ID `com.nasrinai.kucino.premium.yearly`, 1 year | Base plan ID `yearly`, auto-renewing, 1 year |

### App Store Connect

| # | Click | Why |
| --- | --- | --- |
| 1 | *Business* (once called *Agreements, Tax, and Banking*): accept the **Paid Apps** agreement, and give the bank account and the tax forms | Without it the App Store returns no product, and the app shows only "Try again" |
| 2 | *Apps → Kucino → Monetization → Subscriptions → Subscription Groups → +*. Reference name `premium` | One group, so nobody can hold both plans at once and Apple handles the change from one to the other (rule 3.1.2(b)) |
| 3 | In the group, *+* twice: reference name of your choice, product ID exactly as in the table. Duration *1 month*, and *1 year* | |
| 4 | Put the yearly plan above the monthly one in the group (level 1 is the highest) | Apple then treats monthly → yearly as an upgrade, at once |
| 5 | For each: *Subscription Prices* → choose the price. *App Store Localization* → a display name (*Kucino Premium Monthly*, *Kucino Premium Yearly*, as the store texts say) and a description. Add a localization for the group too | The display name is the title the app shows beside the price |
| 6 | **Do not add an introductory offer.** | The seven free days are the app's own rule, the same on both stores. A store trial on top would give free days twice. See [what the rules say](#what-the-rules-say-about-sign-in-and-free-days) |
| 7 | For each: *Review Information* → a screenshot of the plan page and [the note](../../store/README.md#the-review-picture-and-note-of-each-plan). Each must reach *Ready to Submit* | The first subscriptions of an app are reviewed together with an app version: on the version page, *In-App Purchases and Subscriptions* → select both, then *Add for Review* |
| 8 | *App Information → App Store Server Notifications*: *Production Server URL* and *Sandbox Server URL*, both `https://kucino.nasrinai.com/v1/shop/apple`, both **Version 2** | Apple tells the server of renewals, refunds and endings. Without it a refund is only noticed at the next proof from the phone ([Apple's guide](https://developer.apple.com/documentation/appstoreservernotifications/enabling-app-store-server-notifications)) |
| 9 | *App Information → General Information → Apple ID*: copy the number into the variable `KUCINO_SHOP_APPLE_APP` | The server then refuses a transaction signed for any other app of the same team |
| 10 | *Users and Access → Sandbox → Test Accounts → +*: an e-mail address that is no Apple account yet | To buy without money on a test phone |
| 11 | On the test iPhone, with a TestFlight build: buy with the sandbox account. The server refuses it (`shop_sandbox`) until that person is on the table of testers (below) | A sandbox purchase never opens the live app for anybody else |

No key of Apple's is needed by the server: it checks Apple's signature with the Apple root certificate, and asks Apple nothing.

### Play Console

| # | Click | Why |
| --- | --- | --- |
| 1 | *Settings → Payments profile*: create the merchant account | Without it no subscription can be created |
| 2 | Upload a bundle built from this branch to *Internal testing* first | The *Subscriptions* page opens only once a bundle with the billing permission was uploaded. The bundle from this branch carries it |
| 3 | *Monetize with Play → Products → Subscriptions → Create subscription*: product ID `premium`, a name, and its benefits | The name is the title the app shows |
| 4 | *Add base plan* twice: ID `monthly`, *Auto-renewing*, billing period *Monthly*; ID `yearly`, *Auto-renewing*, *Yearly*. *Set prices* for each, then **Activate** each | A base plan that is a draft is not returned to the app |
| 5 | **Add no offer** (no free trial, no introductory price) | As for Apple. The app also uses only the plain base plan and ignores offers |
| 6 | Google Cloud console, in a project of yours: enable the **Google Play Android Developer API**, then *IAM → Service accounts → Create*, and under *Keys* create a JSON key | The server asks Google what a purchase is worth, and tells Google that it was honoured |
| 7 | Play Console → *Users and permissions → Invite new users*: the e-mail of the service account, for the app Kucino, with *View financial data* and *Manage orders and subscriptions* | Google's API refuses the account otherwise. A new permission can take a day to work (from memory, not read) |
| 8 | Put `client_email` of the JSON key into `KUCINO_SHOP_GOOGLE_EMAIL` and `private_key` into `KUCINO_SHOP_GOOGLE_KEY`, in Vercel, marked sensitive. Delete the downloaded file | The key is a secret. It belongs in no file of the repository |
| 9 | *Monetize with Play → Monetization setup → Real-time developer notifications*: a Pub/Sub topic. In Google Cloud, give `google-play-developer-notifications@system.gserviceaccount.com` the role *Pub/Sub Publisher* on the topic, and add a **push** subscription to `https://kucino.nasrinai.com/v1/shop/google` | Google tells the server of renewals and refunds. **Wait for Codex's word first:** see review request 58, the server does not yet check who sends the push |
| 10 | *Settings → License testing*: add the testers' Google accounts | They buy without money. The server refuses such a purchase (`shop_sandbox`) until the person is on the table of testers (below) |

### On the web host (Vercel)

| Variable | What | Secret |
| --- | --- | --- |
| `KUCINO_SHOP_WRITER` | The only thing that may write a plan. You do not invent it: in Supabase's dashboard open *SQL Editor*, run `select private.shop_new_writer();` and copy the 64 characters it shows into this variable, marked sensitive. Paste it nowhere else. The database keeps only its hash. Running the line again makes a new one and ends the old | **Yes** |
| `KUCINO_SUPABASE_URL`, `KUCINO_SUPABASE_KEY` | The project's address and its publishable key, as the accounts work already asks for | No |
| `KUCINO_SHOP_APPLE_APP` | Apple's number of the app (step 9 above) | No |
| `KUCINO_SHOP_GOOGLE_EMAIL`, `KUCINO_SHOP_GOOGLE_KEY` | The service account (step 8 above) | The key: **yes** |
| `KUCINO_SHOP` | `off` switches the shop off and keeps the other values | No |

The page never holds `KUCINO_SHOP_WRITER`. The plan was a database role that may only call the one function. Supabase's documentation ([signing keys](https://supabase.com/docs/guides/auth/signing-keys), read through its documentation search, the site itself could not be opened) says a token signed with a key of ours may name any database role. But that same key could then also name the all-powerful role, so it would be no smaller a secret than the secret key. Chosen instead: four database functions that do nothing without the writer's text, which they compare with a stored hash (`supabase/migrations/20261229120000_shop.sql`). Supabase's guide [Securing your API](https://supabase.com/docs/guides/api/securing-your-api) describes this use of a request header for an additional key. The migration is applied to no project; Codex reviews it first (review request 58).

**Testers.** Who may open Kucino with a store's test purchase is said in the same SQL editor: `insert into private.shop_testers (user_id) select id from auth.users where email = '<the address>';`. The owner console has no button for it yet.

### What the rules say about sign-in and free days

Apple's [review guidelines](https://developer.apple.com/app-store/review/guidelines/), read on the page on 28 December 2026:

- **Sign-in before buying.** 5.1.1(v): "If your app doesn't include significant account-based features, let people use it without a login. If your app supports account creation, you must also offer account deletion within the app." 3.1.2(a): a subscription must "be available across all of the user's devices", and "Subscriptions must work on all of the user's devices where the app is available." A plan that follows the person across devices is an account-based feature, so asking for sign-in at the moment of buying is defensible. Asking for it merely to cook is not. The reviewer decides; reviewers have also asked apps to let people buy first and sign in afterwards, and that is not built (the channel refuses `buy` without a person).
- **Free days that are not a store trial.** 3.1.2(a): "Auto-renewable subscription apps may offer a free trial period to customers by providing the relevant information set forth in App Store Connect." 3.1.1: "Apps may not use their own mechanisms to unlock content or functionality, such as license keys…", and for apps without subscriptions a trial is a free purchase named "XX-day Trial". The text names the store's own trial as the way for a subscription app. It does not forbid an app that is simply free for its first days, but **nothing in it says our own seven days are allowed either**, and a reviewer may read the paywall after day 7 as a trial outside in-app purchase. The safe reading: before the days start, say how long they are, what stops afterwards and that a plan then has to be bought (3.1.1 asks this of trials), and never call them a "free trial" beside a button to buy.
- **Before asking for money.** 3.1.2(c): "Before asking a customer to subscribe, you should clearly describe what the user will get for the price", and Schedule 2 of the developer agreement asks for the title, the length, the price and working links to the terms and the privacy policy on that page.
- **Restore.** 3.1.1: "you should make sure you have a restore mechanism for any restorable in-app purchases." The channel has `restore`.

Google's [Subscriptions policy](https://support.google.com/googleplay/android-developer/answer/9900533), read on the page on 29 December 2026:

- **What has to be said before buying:** "the cost of your subscription, the frequency of your billing cycle, the automatic renewal terms, whether a subscription is required to use the app". And: "Users should not have to perform any additional action to review the information." The plan page says all four beside the button.
- **Ending it:** "You must also include in your app access to an easy-to-use, online method to cancel the subscription", in the account settings or a page like it. *Manage plan* stands on the plan page and on the account page.
- **Free days.** The rules speak of a trial that turns into a paid plan. Kucino's free days turn into nothing by themselves: nothing was bought, so nothing is charged. The page says how many are left and that a plan is needed afterwards. The policy has no rule against such days and none that allows them by name.
- **Never "Free Trial"** in the name of a plan, and never a yearly price shown mostly as a price a month.
- **Signing in before buying** is not forbidden. The reviewer then needs [a login without a one-time code](https://support.google.com/googleplay/android-developer/answer/15748846).

From [Google's billing guide](https://developer.android.com/google/play/billing/integrate): a purchase must be acknowledged "within three days" or Google gives the money back, and the account ID handed to Google must not be personal data in plain text. The server acknowledges; the ID is the random account number.

### What is not built

- The plan page's look, the settings and the seven-day rule: other work.
- The shop wants the project's new publishable key (`sb_publishable_…`). With the older `anon` key the accounts work and the shop stays off.
- Android: changing from monthly to yearly while a plan runs. Google wants the old purchase named in the request. Today the person ends the plan in Google Play and buys the other.
- A purchase that arrives while the plan page is closed (a parent says yes a day later) waits in the phone until the plan page is next opened. Apple also tells the server itself. On Android the server learns of it only then; after three days without it, Google gives the money back.

