# Lean Runner for iPhone

This is a personal iPhone app containing the current Lean Runner site. The weekly plan, day pages, exercise cards, diagrams, videos, Activity charts, and workout editor use the bundled web files. SwiftUI provides the app shell and sync screen. HealthKit reads Move, Exercise, and Stand activity summaries plus recent workouts; the app writes them into the existing private Bunny Activity archive.

## Install on your iPhone

1. Install Xcode on this Mac. Open [LeanRunner.xcodeproj](LeanRunner.xcodeproj) in Xcode.
2. Select the **LeanRunner** target, then **Signing & Capabilities**. Choose your Apple team and keep **Automatically manage signing** enabled. If your team cannot use the HealthKit capability, choose a team with that capability. The bundle identifier can be changed here if needed.
3. Connect your iPhone, enable Developer Mode if prompted, select the iPhone as the run destination, and press **Run**.
4. In the app, open **Sync**, enter the same Activity password used by the web app, and tap **Connect Bunny**. Tap **Sync recent activity** and grant read access to Activity Summaries in the Apple Health permission sheet.

The app can also import a `workout_archive_data.json` backup from Files. It does not bundle your personal workout history or your Bunny password. The password is stored in this device's Keychain; the archive is stored in the app's Application Support directory and in your private Bunny database after sync.

## Updating the bundled interface

Run `ios/sync-web-content.sh` from the repository root, then regenerate the project with `cd ios && xcodegen generate` if the file structure changed. The script copies the public site files and replaces the browser Bunny adapter with the iPhone bridge. It never copies `workout_archive_data.json` or `workout_archive.html`.

## Sync behavior

- The app connects to Bunny and reads the last 30 days of HealthKit activity summaries and workouts when opened. It also reads today's Move, Exercise, and Stand samples for the half-hour Activity timeline. You can tap **Sync recent activity** to refresh them. It skips workouts already present by HealthKit UUID, original sample time, or matching activity and start time; existing edits and corrections stay intact.
- HealthKit's activity summary query does not support background delivery. This app does not promise an instant update while closed.
- Manual changes in Activity save on the iPhone first. If the Bunny archive changed elsewhere, the app keeps the local copy and pauses syncing. **Replace Bunny with iPhone copy** is an explicit recovery action and can overwrite newer web edits.
- Exercise videos and Bunny synchronization need internet access. The workout plan, diagrams, and any archive already loaded on the device remain bundled or locally stored.

The app has been built, installed, and launched on a physical iPhone 17 Pro Max. The Apple Health permission flow still needs to be checked in the app.

The current signing team is a free Personal Team. Apple limits its provisioning profiles to seven days, so reconnect the iPhone and run the app from Xcode again when the profile expires. The profile created for this installation expires January 3, 2027.
