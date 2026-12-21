# NihongoTracker Android

This Capacitor app shares the frontend of NihongoTracker. It uses the Rust server (`../Server`) on your computer.

This version installs as an Android application. Use Node 22 or newer, JDK 21, and Android SDK 36 for this package.

The Android launcher uses the NT logo from `../Frontend/public/favicon.png`. The `ic_launcher`, `ic_launcher_round`, and `ic_launcher_foreground` PNG resources cover mdpi through xxxhdpi. Adaptive foregrounds use a 108 dp canvas with the logo centered at 64 dp over the `ic_launcher_background` color.

## Connect the phone to the computer

1. Start the Rust server with the built frontend, and open it in the browser.
2. Open Settings, then Data Management, and turn on "Android app". If Windows asks, allow access on private networks.
3. Select "Show code". Open the app on the phone and type the address and the code.

Both devices must be in the same network. A VPN such as Tailscale also works. The connection uses HTTP without encryption. When the computer gets a new address, change it under Settings, Computer connection. This needs no new code.

## Get the APK from GitHub

Open the Actions tab of the repository, select "Android release", and run it with a version. Without a signing key, the run keeps a test APK as an artifact. A test APK cannot update an installed app, so remove the old one first, and let it send its waiting logs before that. "GitHub releases" below tells how to add a key.

## Local Android preview over USB

Install Android Studio with its Android SDK. Enable USB debugging on the phone and authorize this PC. Start the Rust server on port 3000. Then forward the port and run the app:

```powershell
adb reverse tcp:3000 tcp:3000
cd Mobile
npm install
npm run android:local
```

The app then has the address `localhost:3000`, which needs no code. For another port, set `VITE_API_BASE_URL` and forward that port.

If `adb` is not on PATH in Windows, use `& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:3000 tcp:3000`. The phone must appear in `adb devices` and accept the USB authorization prompt.

After changing the web frontend, run `npm run android:local` again. `npm run sync:local` prepares the Android project without installing it. `npm run android` opens it in Android Studio.

## Offline behavior

Connect the phone once. The app then keeps page data and the changes that you make away from the computer. It sends them when the computer answers again: at once when you open the app, and every 30 seconds while it is open. Cached media remain available for logging. Uploads and the texthooker need the computer.

The pending changes button opens a daisyUI dialog with server errors, retries, and discard controls. Unsent or rejected logs can be edited there. Requests with an unknown server result must be retried before editing or discarding them. Pending logs do not grant provisional XP.

Cached images expire after 30 days and are limited to 300. Media searches retain up to 500 results. Each log has a key of its own, so the server saves it once, also when the phone sends it twice.

This build reads the sibling `../Frontend` package. After a fresh clone, install dependencies in `Frontend` and in this package.

## Check on a phone

1. Connect with a wrong code, and then with the right one.
2. Turn off the Wi-Fi, create a log, and close the app. Turn on the Wi-Fi and open the app. The log appears once.
3. Host a texthooker room on the computer. Join it on the phone with the room ID, in the settings of the texthooker.
4. Remove the phone in the settings of the computer. The app asks for a new code.

## GitHub releases

`.github/workflows/android-release.yml` builds a signed release APK and attaches it to a GitHub release. Push a tag such as `android-v1.2.0`, or run the workflow manually with a version. Each pull request that you merge into `main` also makes a release, with the next patch version after the newest `android-v` tag. The version code is the workflow run number.

A release needs these repository secrets:

| Secret                      | Value                                   |
| --------------------------- | --------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | The release keystore, encoded as Base64 |
| `ANDROID_KEYSTORE_PASSWORD` | The keystore password                   |
| `ANDROID_KEY_ALIAS`         | The key alias                           |
| `ANDROID_KEY_PASSWORD`      | The key password                        |

Make a keystore once with `keytool -genkeypair -keystore release.keystore -alias nihongo -keyalg RSA -keysize 4096 -validity 10000`, and keep a copy outside the repository. Keep the same keystore for all releases. Android installs an update only when its signature matches the installed app. Add the SHA-256 fingerprint of this certificate to `ANDROID_APP_SHA256_FINGERPRINTS` so App Links verify.
