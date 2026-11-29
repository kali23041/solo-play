# Solo Play

Create, launch and manage lightweight Android simulators with Google Play on Windows and macOS.

## Run

```bash
npm install
npm start
```

## Build installers

```bash
npm run dist:mac   # DMG, run on a Mac
npm run dist:win   # Windows installer
```

## How it works

- Uses Google's own Android Emulator and Play Store system images, downloaded from Google on first use. No Java or Android Studio needed. An existing Android SDK is reused.
- Picks ARM images on Apple Silicon and x86_64 images on Intel/Windows, so Android runs with hardware acceleration.
- Each profile is its own device with its own name, apps and Google account. Many profiles share one downloaded Android.
- Android 9 is the lightest Play Store image for Apple Silicon. Windows and Intel Macs also get Android 8.1 (32-bit).
- Lite and Ultra light switch off bundled apps and shorten animations. Ultra also keeps fewer apps in memory. Changing back restores them.
- **Google sign-in**: starts the device without a window and shows its sign-in screen in a popup. The card shows the signed-in account.
- **Identity**: random GPS position and timezone by country, plus a random IP from your own HTTP proxies (Network page). A profile never falls back to your real IP. Proxy traffic is TCP only; UDP may bypass it.
- Proxies, including passwords, are stored unencrypted in the app's data folder, readable only by your user account on macOS.
- **Automations**: build a flow of steps (open link, if/otherwise, repeat, wait, tap, type, checks, screenshots) and run it on chosen profiles one after another. Touch steps only act on the app being tested.
- Simulators resume from a saved state after the first boot.
- Simulators made in Android Studio also appear in the list.

## Windows requirement

Turn on virtualization in the BIOS, then enable **Windows Hypervisor Platform** in Windows Features and restart.
Windows on ARM is not supported by this setup.

## Tests

```bash
npm test
```
