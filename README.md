<div align="center">

<img src="assets/solo-play-banner.png" alt="Solo Play — Lightweight Android simulators with Google Play, for Windows and macOS" width="1280" />

# Solo Play

**Lightweight Android simulators with Google Play, for Windows and macOS.**<br/>
Create, launch and manage isolated Android profiles from one desktop app. No Java or Android Studio needed.

<p>
  <img src="https://img.shields.io/badge/version-1.0.0-48484d?style=for-the-badge" alt="Version 1.0.0" />
  <img src="https://img.shields.io/badge/license-MIT-48484d?style=for-the-badge" alt="MIT License" />
  <img src="https://img.shields.io/badge/macOS-000000?style=for-the-badge&logo=apple&logoColor=white" alt="macOS" />
  <img src="https://img.shields.io/badge/Windows-0078D4?style=for-the-badge&logo=windows11&logoColor=white" alt="Windows" />
  <img src="https://img.shields.io/badge/Android-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android" />
  <img src="https://img.shields.io/badge/Electron-2B2E3A?style=for-the-badge&logo=electron&logoColor=9FEAF9" alt="Electron" />
</p>

<p>
  <a href="#-features">Features</a> ·
  <a href="#-getting-started">Getting started</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-development">Development</a>
</p>

<sub>Designed and built by <b>Kartik Sabale</b></sub>

</div>

---

## Why Solo Play

Android Studio's emulator is heavy, and juggling several devices, Google accounts and network setups by hand gets messy. Solo Play is a small Electron app around Google's own Android Emulator and Play Store system images: each profile is its own device, and you can run the same automation across the profiles you pick.

## Features

| | |
|---|---|
| **Play Store on every profile** | Uses Google's Android Emulator and official Play Store system images, downloaded from Google on first use. |
| **No Android Studio** | No Java or Android Studio. An existing Android SDK is reused if you already have one. |
| **Isolated profiles** | Each profile has its own name, apps and Google account. Many profiles share one downloaded Android image. |
| **Lite and Ultra light** | Switch off bundled apps and shorten animations. Ultra also keeps fewer apps in memory. Changing back restores them. |
| **Google sign-in** | Starts the device without a window and shows the sign-in screen in a popup. The profile card shows the signed-in account. |
| **Identity controls** | Random GPS position and timezone by country, plus a random IP from your own HTTP proxies. |
| **Automations** | Build a flow (open link, if/otherwise, repeat, wait, tap, type, checks, screenshots) and run it on chosen profiles one after another. |
| **Fast resume** | Simulators resume from a saved state after the first boot. Android Studio AVDs also appear in the list. |

## Getting started

```bash
git clone https://github.com/kali23041/solo-play.git
cd solo-play
npm install
npm start
```

### Build installers

```bash
npm run dist:mac   # DMG, run on a Mac
npm run dist:win   # Windows installer (x64)
```

### Windows requirement

Turn on virtualization in the BIOS, then enable **Windows Hypervisor Platform** in Windows Features and restart. Windows on ARM is not supported.

## How it works

- Picks **ARM** images on Apple Silicon and **x86_64** images on Intel/Windows, so Android runs with hardware acceleration.
- **Android 9** is the lightest Play Store image for Apple Silicon. Windows and Intel Macs also get **Android 8.1** (32-bit).
- Downloads verify and can resume if interrupted.
- You accept the Android SDK licence in the app before the first download.

### Network and identity

- Location can stay as-is, use a random place in the country, or match the proxy IP. The clock follows the location. Optionally uses the country's language.
- HTTP proxies, including passwords, are stored unencrypted in the app data folder (`mode 0600`, readable by your user account). Passwords are never sent to the window.
- A profile never falls back to your real IP. Proxy traffic is TCP only; UDP may bypass it.

### Automations


Steps include open a Play Store / web link, install an APK, if/otherwise, repeat, wait, tap, type, checks and screenshots. Touch steps only act on the app being tested. Runs go one profile after another; you can pause, skip, cancel, or add/drop profiles mid-run. Each run can be exported as CSV, and screenshot folders open from history.

## Architecture

| Path | What it does |
|---|---|
| `main.js` | Electron main process, IPC actions, window, shutdown |
| `preload.js` | `contextBridge` API into the UI |
| `lib/sdk.js` | Android SDK / emulator / system-image download and verify |
| `lib/avd.js` | Profiles (AVDs), start/stop, input, Play, accounts |
| `lib/net.js` | HTTP proxy list, test, assignment |
| `lib/geo.js` | Countries, GPS, timezone |
| `lib/auto.js` | Automation steps, runner, history, CSV |
| `ui/` | HTML/CSS/JS interface (Profiles, Automations, Android, Network) |
| `test/` | Node test runner |

## Development

```bash
npm install
npm start     # run the app
npm test      # node --test
```

## License

MIT. See [LICENSE](LICENSE). The Android Emulator, SDK and system images you download from Google stay under Google's Android SDK licence.

## Contact

**Kartik Sabale** · [kartiksabale.com](https://kartiksabale.com) · [GitHub](https://github.com/kali23041)

---

<div align="center">

**Solo Play** · Created by **Kartik Sabale** · © 2026

</div>
