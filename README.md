# LearnEase

LearnEase is a preschool e-learning app for **parents**, **kids**, and **teachers**. It is a React + Vite web app that can also run on Android through Capacitor.

Use this file to set up the project on a new computer after cloning from GitHub.

## What you need

- [Node.js](https://nodejs.org/) 20 or newer (includes `npm`)
- Git
- A `.env` file with the shared Supabase keys (ask a teammate; do not commit this file)

Optional, only if you will run the Android app:

- [Android Studio](https://developer.android.com/studio)
- An Android phone or emulator (API 24 / Android 7.0 or newer)
- JDK 21 (Android Studio's embedded JBR is usually this; Capacitor 8 requires it)

## 1. Clone and install

```bash
git clone https://github.com/Ajerojay/E-Learning.git
cd E-Learning
npm install
```

If the repo folder on your machine is named `e-learning`, `cd` into that folder instead.

## 2. Add environment variables

Create a file named `.env` in the **project root** (same folder as `package.json`):

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Get the real values from:

1. A teammate who already has the project running, or
2. [Supabase](https://supabase.com) → your project → **Project Settings** → **API**

Use the **anon / public** key, not the service role key.

`.env` is gitignored. Never commit it or paste the keys into chat or the README.

## 3. Run the web app

```bash
npm run dev
```

Then open:

**http://localhost:5174**

The Vite server is bound to port **5174** on all network interfaces so a phone on the same Wi‑Fi can also load it.

### Main screens

| Role | How to open it |
| --- | --- |
| Parent sign in | `/` or `/app/signin` |
| Parent sign up | `/signup` or `/app/signup` |
| Parent home | `/parent-dashboard` (after sign in) |
| Your child | `/parent-children` |
| Progress | `/parent-progress` |
| Kids PIN screen | **Enter kids PIN** on sign in, or `/student-access` |
| Kid home | `/student` (after a valid PIN) |
| Teacher | Sign in with a teacher account, then `/teacher-dashboard` |

Kids use the **4-digit PIN** set at parent sign up. Parents sign in with **username or email** and password.

## 4. Build the production web bundle

```bash
npm run build
npm run preview
```

`npm run build` compiles TypeScript and writes files to `dist/`. That folder is also what Capacitor copies into the Android app.

## 5. Android app (optional)

Do this after `npm install` and a working `.env`.

### USB live reload (default while coding)

Plug the phone in over USB. The installed app loads Vite through `adb reverse`, so saving a file in Cursor updates the phone **without building a new APK**.

```powershell
npm.cmd run android:usb
```

Leave that terminal open. Then in **Android Studio**, pick the phone and click **Run** once. After that:

- Keep the USB cable connected
- Keep `android:usb` running
- Save files as usual — the WebView refreshes on its own

`android:usb` starts Vite if needed, keeps `adb reverse tcp:5174 tcp:5174` alive when you replug the cable, and points the packaged app at `http://127.0.0.1:5174`. Wi‑Fi and mobile data are not required for this live path.

If Android Studio has not installed the live URL yet, click **Run** one more time. You do not need `npm run android:offline` on every save.

### Offline APK (no laptop, no live updates)

Use this only for a demo install that must work without the USB cable or Vite.

```bash
npm run android:offline
```

That runs `npm run build` and `npx cap sync android`. Then in **Android Studio**:

1. **File → Open** and select the `android` folder (not the repo root)
2. Wait for Gradle sync to finish
3. Pick a device or emulator in the device dropdown
4. Click **Run** (green play)

The installed app loads its web assets from the app package, not from the laptop, so games do not depend on a particular Wi-Fi network and can be played offline. Sign in and select the child while online before the first offline session so the device has the cached account and child profile. Game attempts and earned level stars are kept on that device while offline, then uploaded when connectivity returns and the app is opened or resumed. Sync uses the configured Supabase HTTPS endpoint over either Wi-Fi or mobile data. Each device keeps its own pending results until it can sync.

To build a sideloadable Android debug APK from PowerShell after syncing the offline assets:

```powershell
npm.cmd run android:offline
.\android\gradlew.bat -p android assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to an Android phone and open it to install (allow installs from that file source if prompted). This debug APK is for testing/sideloading, not a Play Store release. Packaged screens and cached games do not rely on a specific Wi-Fi network; sign-in, notifications, and cloud sync still need internet access. This Android project supports Android 7.0 (API 24) and newer.

To rebuild and install the packaged APK automatically while you edit, keep `npm run android:watch` running on your computer. Connect one Android device with USB debugging enabled, or set `ANDROID_SERIAL` to pick a device when several are connected. The watcher installs the latest successful build when that device is available. The installed app can run unplugged and uses Wi-Fi or mobile data for online features.

If Android opens to a blank screen because it is still pointing at an old live-reload URL, install a true offline package and Run again:

```powershell
npm.cmd run android:offline
```

Then click **Run** again in Android Studio. The offline sync removes the old `server.url` from Android's Capacitor config, so the WebView loads the newly built files from `dist/` instead of trying to reach a stale PC address. You do not need to keep Vite running in offline mode.

---

### Live reload in Android Studio (see code changes on the phone)

This is the flow to use while you are coding. The Android WebView loads Vite at **http://YOUR_LAN_IP:5174**, so saving a file in Cursor updates the app without a new APK.

**Need:** Android Studio, USB debugging (phone) or an emulator, and the phone/emulator able to reach your PC (same Wi‑Fi for a physical phone).

#### Step 1 — Enable the phone (skip if you use an emulator)

1. On the phone: **Settings → About phone** → tap **Build number** 7 times
2. **Settings → Developer options** → turn on **USB debugging**
3. Plug in USB, accept the **Allow USB debugging** prompt
4. Keep the phone awake and unlocked

#### Step 2 — Start Vite and leave it running

In the project root (`e-learning`), PowerShell:

```powershell
npm.cmd run dev:android
```

(`npm.cmd` avoids a Windows error where PowerShell blocks `npm.ps1`.)

If you prefer to allow npm scripts in PowerShell for this user account (one time):

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

Then `npm run dev:android` works as usual.

Leave this terminal open. You should see something like:

```
Local:   http://localhost:5174/
Network: http://192.168.x.x:5174/
```

The **Network** address is what the phone will use. If you only see Local, that is still OK as long as the next step can detect your LAN IP.

If you get **Port 5174 is already in use**, Vite is already running. Do **not** start a second server. Leave that other terminal open and continue to Step 3. To start fresh, stop the old Vite window with `Ctrl+C`, or run:

```powershell
netstat -ano | findstr :5174
taskkill /PID <the_pid> /F
```

Then run `npm.cmd run dev:android` again.

#### Step 3 — Point the Android project at that Vite server

Open a **second** PowerShell in the **same project root**. Do **not** close the Vite window.

```powershell
$env:CAP_LIVE="1"
npx.cmd cap sync android
```

`CAP_LIVE=1` writes your current Wi‑Fi IPv4 into Capacitor (`capacitor.config.ts`) so the app loads the live site instead of `dist/`.

If the phone says **Webpage not available** after a Wi‑Fi change or a switch to mobile data, follow [Webpage not available](#webpage-not-available-after-wi-fi-or-mobile-data) below. Do that whole checklist every time. The two lines above are only part of it.

#### Step 4 — Run from Android Studio

1. Open **Android Studio**
2. **File → Open** → choose `c:\xampp\htdocs\e-learning\android` (the `android` folder)
3. Wait until Gradle sync finishes (bottom status bar)
4. Select your phone or emulator in the device list (top toolbar)
5. Click **Run** (green play) or **Shift+F10**

The first launch can take a few minutes. After that, keep **both** Android Studio and the `npm run dev:android` terminal running.

#### Step 5 — Confirm live updates

1. Change a React/CSS file (for example the Great Job popup) and **save**
2. The app WebView should refresh by itself
3. If it does not, pull down to refresh is not available — press **Run** again, or reload after `r` in the Vite terminal

You do **not** need `npm run android:offline` on every save while live reload is on.

#### Webpage not available after Wi-Fi or mobile data

Do this **every time** the phone shows **Webpage not available** after you change Wi‑Fi or switch the phone to mobile data.

The app is stuck on the laptop address from the last sync, for example `http://192.168.x.x:5174`. A new Wi‑Fi gives the laptop a new address. Mobile data is a different network, so the phone cannot open that address at all.

1. Put the phone on the **same Wi‑Fi** as the laptop, and turn **mobile data off**. Live reload does not work over mobile data.
2. On the laptop, keep Vite running. If that terminal was closed, start it again and leave it open:

```powershell
npm.cmd run dev:android
```

Read the **Network** line. That `http://192.168.x.x:5174` address is the one the phone must use.

3. Open a **second** PowerShell in the project root (do not close Vite) and point the Android project at the new address:

```powershell
$env:CAP_LIVE="1"
npx.cmd cap sync android
```

The terminal should print `[capacitor] live reload http://192.168.x.x:5174`. That address should match the Network line from step 2.

4. In Android Studio, click **Run** (green play) again. The phone has to install this build. Opening the old app still uses the old address.
5. Open LearnEase. It should load the Vite page.

If it is still unavailable:

- Windows Firewall: allow **Node.js** on private networks, or allow inbound TCP **5174**
- Run `ipconfig` and confirm the IPv4 you synced is the Wi‑Fi adapter, not a VPN or `127.0.0.1`
- Repeat steps 3 and 4 after any other network change

**Phone must stay on mobile data (no shared Wi‑Fi).** Live reload cannot reach the laptop. Install the packaged app instead, then Run from Android Studio:

```powershell
Remove-Item Env:CAP_LIVE -ErrorAction SilentlyContinue
npm run android:offline
```

That build does not need your laptop’s Wi‑Fi. New code shows up only after you run `npm run android:offline` and Run again.

**Phone is on USB and has no Wi‑Fi.** Forward the port, sync to `127.0.0.1`, then Run in Android Studio:

```powershell
adb reverse tcp:5174 tcp:5174
$env:CAP_LIVE="1"
$env:CAP_LIVE_HOST="127.0.0.1"
npx.cmd cap sync android
```

Before the next Wi‑Fi session, clear the override so the app does not stay on `127.0.0.1`:

```powershell
Remove-Item Env:CAP_LIVE_HOST -ErrorAction SilentlyContinue
```

#### When you are done coding

The Android project still points at your laptop until you sync without live mode. Switch back to a normal packaged app:

```powershell
Remove-Item Env:CAP_LIVE -ErrorAction SilentlyContinue
npm run android:offline
```

Then **Run** again from Android Studio.

#### Blank screen / phone cannot load the app

| Check | What to do |
| --- | --- |
| Blank screen after using live reload, or Android still points to an old PC address | Clear `CAP_LIVE` and `CAP_LIVE_HOST`, run `npm run android:offline`, then click **Run** again in Android Studio. This restores bundled assets and removes the stale live-server URL. |
| Vite is not running while using live reload | Start `npm.cmd run dev:android` first and leave it open |
| IP changed, new Wi‑Fi, or mobile data (**Webpage not available**) | Follow [Webpage not available](#webpage-not-available-after-wi-fi-or-mobile-data): same Wi‑Fi, Vite running, `$env:CAP_LIVE="1"; npx.cmd cap sync android`, then **Run** in Android Studio |
| Firewall | Allow **Node.js** on private networks, or allow inbound TCP **5174** |
| Different Wi‑Fi | Phone and PC must be on the same LAN. Mobile data cannot load the live app. See the checklist above |
| Emulator | Host IP is often `10.0.2.2`. If LAN IP fails, ask a teammate or set live URL to `http://10.0.2.2:5174` |
| USB only, no Wi‑Fi | With the phone plugged in: `adb reverse tcp:5174 tcp:5174`, sync with live URL `http://127.0.0.1:5174`, then Run |

To see your PC IPv4 on Windows:

```powershell
ipconfig
```

Use the **IPv4 Address** of Wi‑Fi or Ethernet (not `127.0.0.1`).

#### Optional: one command instead of Android Studio

If Capacitor can see the device (`adb devices`), you can install without clicking Run:

1. Terminal A: `npm run dev:android`
2. Edit `package.json` script `android:live` and set `--host` to **your** IPv4 (the value in the file may be an old IP)
3. Terminal B: `npm run android:live`

Android Studio is still the usual way to pick the device, read Logcat, and press Run.

## Project layout

```
src/frontend/App.tsx                              Routes for parent, student, and teacher
src/frontend/MobileApp/pages/Parent/              Parent dashboard, child profile, progress
src/frontend/MobileApp/pages/Student/             Kid home, avatar, and music
src/frontend/MobileApp/pages/Student/lessons/     Video lessons
src/frontend/MobileApp/pages/Student/games/       Quests, one folder per subject
src/frontend/MobileApp/teacher/                   Teacher portal
src/backend/supabase.ts                           Supabase client
src/backend/supabaseAuth.ts                       Parent sign in / sign up
src/backend/supabaseData.ts                       Children, progress, lessons, announcements
supabase/                                         Database migrations
android/                                          Capacitor Android project
```

## Common problems

| Problem | What to try |

| Blank page or login always fails | Confirm `.env` exists in the project root, then stop and restart `npm run dev` |
| `npm.ps1 cannot be loaded` / running scripts is disabled | Use `npm.cmd run dev:android` (and `npx.cmd`), or run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` once |
| Port 5174 is already in use | Vite is already running. Skip starting it again and go to `$env:CAP_LIVE="1"; npx.cmd cap sync android`. Or stop the old Vite terminal with Ctrl+C |
| Live Android app is blank while intentionally using live reload | Check that Vite is running and reachable at the URL saved in `android/app/src/main/assets/capacitor.config.json`; otherwise use the offline recovery above |
| **Webpage not available** after changing Wi‑Fi or switching to mobile data | Same Wi‑Fi as the laptop (mobile data off), Vite still running, then `$env:CAP_LIVE="1"; npx.cmd cap sync android`, then **Run** in Android Studio. Full checklist: [Webpage not available](#webpage-not-available-after-wi-fi-or-mobile-data) |
| `npm run build` fails | Run `npm install` again and fix any TypeScript errors shown in the terminal |
| Android Studio Gradle errors / Inconsistent JVM-target | Use **JDK 21** (Android Studio → Settings → Build, Execution, Deployment → Build Tools → Gradle → Gradle JDK → jbr-21). Then **File → Sync Project with Gradle Files**. Do not pin JDK 17 in `android/gradle.properties` |
| Phone does not show Cursor saves | Keep USB plugged in and `npm.cmd run android:usb` running, then click **Run** once in Android Studio |

## Git

```bash
git pull
git add .
git commit -m "Your message"
git push origin main
```

Do not commit `.env`, `node_modules`, or `dist`.
