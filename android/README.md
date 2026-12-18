# Hompero Studio for Android

The web app in `../app/` packed into an Android app that works offline (package `io.github.hompero.studio`, Android 8+).
Android's WebView has no Web MIDI and no Web Bluetooth, so the app supplies them natively:

| Page uses | Android side |
| --- | --- |
| `navigator.requestMIDIAccess({sysex: true})` | `MidiBridge.kt`: `android.media.midi` (USB MIDI class devices, no permission dialog) |
| `window.HomperoBle.connect()` (see `app/js/ble.js`) | `BleConnector.kt`: BLE scan for the MIDI service, a chooser, `MidiManager.openBluetoothDevice` |
| `<input type=file>` | `MainActivity.onShowFileChooser`: the Android file picker |
| `<a download href="blob:…">.click()` (backups) | the shim reads the blob, `MainActivity` saves it with the Android "save as" picker |
| TONE3000 sign-in window (`window.open`) | a full-screen window in the app; `t3k_callback.html` is served from the APK |

The page side is `shim/android-shim.js`. Messages from the device reach the page whole (one SysEx `F0 … F7` per
`midimessage`, `MidiMessageAssembler.kt`), as Web MIDI does.

## Build

```
build.cmd
```

runs the unit tests and writes `dist/HomperoStudio-<version>-debug.apk` (debug-signed). Needs JDK 17+ and the Android SDK
(`local.properties` with `sdk.dir=…`, or `ANDROID_HOME`). Same as `gradlew :app:testDebugUnitTest :app:distDebug`.

At build time `app/build.gradle.kts` (task `prepareWebAssets`) copies `../app/` without `test/` into the APK assets
(`www/`), adds `<script src="android-shim.js">` as the first script of `index.html` and writes `t3k_config.json` with the
same `client_id` plus `redirect_uri` = `https://appassets.androidplatform.net/t3k_callback.html`. Nothing in `../app/` is
changed; there is no second copy of the web files to keep in step.

The page is served at `https://appassets.androidplatform.net/` (`androidx.webkit.WebViewAssetLoader`), a secure context.
Debug builds can be inspected from a computer with `chrome://inspect`.

## TONE3000

The sign-in returns to `https://appassets.androidplatform.net/t3k_callback.html`: that address must be registered for the
publishable key on TONE3000 (Settings, API), next to the web app's own address. The internet permission is used only for
TONE3000 and for links; everything else works offline.

## Tests

- `gradlew :app:testDebugUnitTest`: SysEx reassembly (`app/src/test/…/MidiMessageAssemblerTest.kt`).
- `node test/shim.test.mjs`: the shim against a fake native bridge (Web MIDI shapes, open/send/close, messages,
  plug/unplug, Bluetooth).

## Release

The APK in `dist/` is signed with the debug key. A release build needs the owner's keystore (a `signingConfigs` block
in `app/build.gradle.kts`, `gradlew :app:assembleRelease`).
