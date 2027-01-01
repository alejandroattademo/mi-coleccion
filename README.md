# Mi Colección

**English** · [Español](README.es.md)

Android app for cataloging records: vinyl, CDs and cassettes. It scans the barcode, fills in the details and exports the collection to Excel. The app interface is in Spanish.

## Features

- **Barcode scanner** using the camera.
- **Automatic details** from MusicBrainz and, optionally, Discogs.
- **Suggested prices** from Discogs based on the record's condition, with totals by format.
- **Excel export** with a summary that recalculates itself.
- **Backup** and import from JSON or Excel.
- **YouTube Music link** to listen to each record.

## Built with

JavaScript, HTML and CSS, Capacitor 7, ML Kit, ZXing and SheetJS. It uses the MusicBrainz, Cover Art Archive and Discogs APIs.

## Building

You need Node.js 20 or later, JDK 21 and the Android 35 SDK.

```bash
npm install
npx cap sync android
cd android && ./gradlew assembleDebug
```

A release APK requires your own signing key and the `android/keystore.properties` file, which are not included.

## Discogs key

Prices require a personal Discogs key, which is entered in Settings and stored on the phone. The repository does not contain one.

## Limitations

- Discogs does not offer sales history through its API. The app shows suggested prices, not actual sale prices.
- The collection is stored on the phone. Regular backups are recommended.

## How it was made

I developed it with Claude, by Anthropic, which wrote the code. I defined the idea, the features and the changes in each version.

See [CHANGELOG.md](CHANGELOG.md) for details (in Spanish).
