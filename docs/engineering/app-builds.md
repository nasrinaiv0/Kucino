# iPhone and Android app builds

GitHub builds both phone apps, the same way it does for Vayad.

| In the Actions tab | What it does | When it runs |
| --- | --- | --- |
| **iPhone app to TestFlight** | Builds and signs the iPhone and iPad app and sends it to TestFlight | When a change to the iPhone app reaches `main`, or when you press **Run workflow** |
| **Android app (AAB)** | Builds and signs the Android app and keeps the file for 30 days | When a change to the Android app reaches `main`, or when you press **Run workflow** |
| **Native build** | Builds both apps without any key, to find mistakes early. Can also take pictures of the iPhone app | On a pull request that changes the apps, or by hand |
| **Mac retry** | Asks again when GitHub had no Mac free | By itself |

**Nothing is published by any of them.** Sending the iPhone app to App Review, and adding the Android file in Play Console, stay your own presses.

Until the keys are there, a change on `main` builds nothing and only leaves a note. If you press **Run workflow**, the run stops within a minute and names the missing keys. No Mac is used before the keys are known to work.

## Set up once

You do this in a browser. Never send a key in a chat, an e-mail or a pull request: type it into GitHub yourself.

### 1. A safe place in GitHub

Do this first, before the change that brings these builds reaches `main`. Otherwise GitHub makes the place by itself, without the lock of step 3.

1. Open `github.com/nasrinaiv0/Kucino`, then **Settings**, **Environments**, **New environment**.
2. Name it `app-stores` and press **Configure environment**. If it is already in the list, open it.
3. Under **Deployment branches and tags** choose **Selected branches and tags**, press **Add deployment branch or tag rule**, type `main` and add it. This keeps the keys away from every other branch, and the repository is public, so do not skip it.
4. Further down, **Environment secrets**, **Add environment secret** is where the keys of the next steps go, one at a time.

If you also tick **Required reviewers**, GitHub asks you twice for every build. That is safer and slower. Vayad does without it.

### 2. iPhone

1. At `developer.apple.com`, **Certificates, Identifiers & Profiles**, **Identifiers**: if `com.nasrinai.kucino` is not in the list, press **+**, choose **App IDs**, then **App**, name it Kucino, choose **Explicit** and type `com.nasrinai.kucino`. In the list of capabilities **In-App Purchase** has to be on. Leave **iCloud** off for the first version.
2. At `appstoreconnect.apple.com`, **Apps**: if Kucino is not there, press **+**, **New App**, platform iOS, name Kucino, language English, bundle ID `com.nasrinai.kucino`.
3. Add these four secrets in the environment `app-stores` of **Kucino**. All four can be the same as in Vayad, because both apps belong to the same Apple team. The first three worked there. The fourth is the one to look at twice: by Vayad's notes of 27 December no build of Vayad had been signed for the store yet, so its key may be missing or belong to no certificate. The second point under the table then helps.

| Secret | What to enter |
| --- | --- |
| `APP_STORE_CONNECT_ISSUER_ID` | **Same as Vayad.** App Store Connect, **Users and Access**, **Integrations**, **App Store Connect API**: the Issuer ID above the list |
| `APP_STORE_CONNECT_KEY_ID` | **Same as Vayad.** On the same page: the Key ID in the row of the key with **Admin** access |
| `APP_STORE_CONNECT_PRIVATE_KEY` | **Same as Vayad.** Everything inside the `.p8` file of that key, with its BEGIN and END lines |
| `APPLE_CERTIFICATE_KEY` | **Same as Vayad.** The private key of the team's store certificate, with its BEGIN and END lines |

4. In App Store Connect, Kucino, **TestFlight**: add an internal group with automatic distribution and add yourself.

**GitHub never shows a saved secret again**, not even to you. Take the values from your own private copies. If one is lost:

- **The `.p8` file.** Apple gives it out only once. On the page of the Key ID press **+** and make a second key with **Admin** access. It does not disturb Vayad. Then the Key ID and the `.p8` file both have to be the new ones.
- **The certificate's private key.** On the Mac that has it, open **Keychain Access**, **My Certificates**, find **Apple Distribution** or **iPhone Distribution**, choose **Export** and save it as `store.p12` in your home folder with a password you make up. Then, in Terminal, type the line below. It asks for that password. Enter the whole content of `store.txt` as the secret, keep a private copy, and delete both files.

  ```sh
  (umask 077; /usr/bin/openssl pkcs12 -in ~/store.p12 -nocerts -nodes | /usr/bin/openssl rsa -out ~/store.txt)
  ```

- **No key of any existing certificate.** Make a new one with the line below and enter the content of the file. The first run then asks Apple for a certificate, once, and uses it from then on. Apple allows a team only a few, and in December Vayad's place was full, so this can fail. It then says how many there are and until when. **Do not revoke one to make room**: other apps of the team may be signed with it.

  ```sh
  (umask 077; openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out ~/kucino-apple.txt)
  ```

No provisioning profile is needed. Each build makes its own, named `Kucino GitHub com.nasrinai.kucino`, and replaces only that one. Vayad's profiles and all certificates are left as they are.

### 3. Android

**Give Kucino an upload key of its own.** Vayad's would work, but it is better not to share it:

- With **Play App Signing** Google keeps the real key, the one people's phones trust. Yours only proves to Google that a file comes from you.
- If an upload key is lost or stolen, you ask Google for a new one in Play Console. With one key for each app that concerns one app, not two.

1. Run this once in Terminal, on a Mac or Linux computer:

   ```sh
   curl -fsSLO https://raw.githubusercontent.com/nasrinaiv0/Kucino/main/apps/native/android/make-upload-key.sh
   bash make-upload-key.sh
   ```

   It makes a folder **Kucino Android key** in your home folder. It never replaces one that exists.
2. Add two secrets in the environment `app-stores`, each with the whole content of the file of the same name:

| Secret | File |
| --- | --- |
| `ANDROID_UPLOAD_KEY` | `ANDROID_UPLOAD_KEY.txt` |
| `ANDROID_UPLOAD_KEY_PASSWORD` | `ANDROID_UPLOAD_KEY_PASSWORD.txt` |

3. Keep a private copy of the folder, for example in your password manager.
4. In Play Console create the app Kucino, and leave **Play App Signing** on.

## Use it

- **A build now.** **Actions**, choose **iPhone app to TestFlight** or **Android app (AAB)** at the left, **Run workflow**, branch `main`, **Run workflow**.
- **iPhone.** When the run is green, wait some minutes. The build then shows in TestFlight on your phone.
- **Android.** Open the finished run, download `Kucino-android-….aab` at the bottom, and add it to a release in Play Console. The repository is public, so others can download it too. It holds no secret.
- **Pictures.** **Native build**, **Run workflow**, platform `pictures`. The pictures of an iPhone, an iPad and an iPhone Duo are at the bottom of the finished run.

**Build numbers rise by themselves**: 100 plus the number of the run. The iPhone number ends with the number of the try, such as `104.2`. Do not rename the two store workflow files, because the count would start again and both stores refuse a number they have seen.

## When a run is red

| It says | What to do |
| --- | --- |
| `Add … to the app-stores environment` | That secret is missing. Enter it in the environment, not among the repository's own secrets |
| `Apple did not accept the key` | The Issuer ID, the Key ID and the `.p8` file do not belong together |
| `Apple refused the key` | The key has no **Admin** access, or an agreement waits for you in App Store Connect under **Business** |
| `Register com.nasrinai.kucino under Identifiers` | Step 1 under iPhone |
| `App Store Connect has no app` | Step 2 under iPhone |
| `Purchases will not work` (a warning) | Switch on **In-App Purchase** for `com.nasrinai.kucino` under Identifiers. The build goes on |
| `iCloud is not switched on` | Either switch on **iCloud** for the identifier, or remove the variable `IOS_ICLOUD` |
| `there is no place for a new one` | `APPLE_CERTIFICATE_KEY` belongs to none of the team's certificates. Use the key of one of them |
| The Mac job was cancelled after 15 minutes | GitHub had no Mac. **Mac retry** asks again, up to 12 times |

The iCloud copy of saved recipes is off. To turn it on later, switch on **iCloud** (key-value storage) for the identifier, then add an environment **variable** `IOS_ICLOUD` with the value `true`.

## How the keys are kept safe

- Only the two store workflows can read them, only on `main`, and only the steps that need them. A pull request never sees one.
- The Android app is built in one job and signed in another, so downloaded tools never run beside the key.
- The finished iPhone app is opened and checked before anything is sent: the right app, address, build number, team and permissions, and not a debug build. Apple then checks the same file, and only that file is uploaded.
- On the Mac the keys lie in a folder and a keychain of their own, which end with the step.

## Before this page

The older set of secrets is no longer read: `IOS_TEAM_ID`, `IOS_CERTIFICATE_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROFILE_BASE64`, `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. If you saved any of them, delete them.

**State on 29 December 2026.** Nothing has been signed, uploaded or sent. Unsigned, both apps have built on GitHub's machines. For the builders: `python3 -B -m unittest discover -s tests/native/stores -t tests/native/stores` runs the checks of the store tools with keys made on the spot and a stand-in for Apple.
