# Volleyball Night on Roku

Display-only SceneGraph app for Roku OS 16+. It runs on the Roku itself, with a persistent HTTPS Server-Sent Events connection to Firebase Realtime Database. It does not embed a browser or stream video. No local server, phone casting, or extra always-on computer is required.

## Current connection design

The existing app uses **Firestore**, whose web listener is not the same protocol as Roku's SSE client. A small publisher in the **Organizer or Scorekeeper browser** (or Check-in for an open group) copies its latest **server-confirmed** display state into a dedicated Realtime Database feed. The Roku listens directly to that feed. Each cloud update triggers publication immediately; the 10-second heartbeat only detects a sleeping or closed publisher. End-to-end latency must be measured on the physical TV.

Keep the publishing browser open, awake, and connected during play. This can be the device already keeping score. Its anonymous publisher identity persists in that browser, separately from the owner's Google login. Moving to another device or clearing its site data requires preparing a new publisher identity and updating the feed's write rule. Only one visible tab per browser publishes, using Web Locks; a waiting Organizer/Scorekeeper tab takes over when the current publisher tab closes. For fully independent cloud-to-cloud forwarding later, replace the browser publisher with a trusted backend Firestore trigger; that backend is not part of this build.

Nothing in this branch has been deployed to the live website or to a group's database. No active scores, teams, PINs, or rules have been changed.

## Set up the display feed after publishing the web update

1. Use the group site that actually holds your game, rather than the central launchpad.
2. In that group's Firebase console create a **Realtime Database**, initially in **locked mode**. Use a dedicated instance for the feed. Copy the database URL.
3. In **Authentication**, choose **Get started** if necessary and enable the **Anonymous** sign-in provider. Standard Firebase Authentication supports this; do not select an upgrade to Identity Platform or call `identityPlatform:initializeAuth`.
4. In the browser that will run Scorekeeper, open **Organizer → Setup → Roku display** and paste the database URL. Choose **Prepare Roku connection**.
5. Copy the generated rules into that **Realtime Database's Rules tab** and publish them. These rules deny all other paths, expose just this display feed for read access, and permit writes only from the prepared browser's anonymous UID. If using a database with other applications, merge the rules instead of replacing them.
6. Choose **Start publishing**. Check that the status becomes **Live**. Leave Organizer or Scorekeeper open in this browser. Open groups can also publish from Check-in in the same browser.
7. Copy the **Roku display feed URL**. This URL grants read access to published player names and scores; it contains no write credential, PIN, profile ratings, height, gender, history, or Google token.

This bridge is opt-in. Unconfigured browsers do not initialize a second Auth instance or contact Realtime Database. The publisher never changes the Firestore game state. A failed bridge does not stop scoring.

## Package the app

A generic developer ZIP is available from the **Roku developer package** GitHub Actions artifact on this branch. It prompts for a feed URL. To avoid entering a long URL with the remote, build a ZIP with your feed preconfigured:

```sh
python3 roku/package.py --feed-url 'https://YOUR-DATABASE.firebaseio.com/rokuDisplays/YOUR-32-CHARACTER-CHANNEL.json'
```

The output is `roku/out/Volleyball-Night-Roku.zip`. Upload the ZIP itself, without unzipping it. `manifest` is at the ZIP root. No app-store review is needed for developer sideloading.

## Install on the TCL 50S425 when it is free

1. Check **Settings → System → About** and update to **Roku OS 16** if needed.
2. Enable developer mode: press **Home three times, Up twice, Right, Left, Right, Left, Right**. Follow the Roku developer agreement/restart prompts, note the TV's local IP address, and set its developer password. This interrupts TV use; do it after the game.
3. On a computer on the same local network, visit `http://TV-IP-ADDRESS` and log in with username **rokudev** and your chosen password.
4. Upload `Volleyball-Night-Roku.zip`, then select **Install**. Roku permits one developer-sideloaded app at a time, so this replaces an existing developer app.
5. If the ZIP has no preconfigured feed, press **OK** and enter the generated display feed URL. It is saved on the Roku for later launches. An existing saved feed takes precedence over the ZIP's default; use **\*** to change it.
6. Turn off the TV's screensaver/sleep timers for the evening. This app displays graphics, not video; it does not pretend to play video to keep the TV awake.

The optional developer launch argument `feedUrl` also accepts a valid feed URL. It cannot point to arbitrary websites. The app never exposes organizer controls or asks for the leader PIN.

## Screen behavior

- Fixed 1920×1080 design coordinates scale to the Roku output, with safe margins and no page scrolling.
- Large central scores; equally sized side panels keep the scoreboard centered.
- Rosters along the bottom; font sizes shrink only to fit their available rectangles.
- Before teams: checked-in names and a bounded welcome heading.
- At 0–0: large “Up next” banner above the roster area.
- Set Point and that side's score turn red; deuce clears them; a winner turns green.
- Switch sides follows the scorekeeper's setting.
- Game order shows the current and next three matchups plus a count of additional games. Previous games show the most recent result, winners in green, and a total played count. This keeps the schedule readable without scrolling.
- A disconnected feed retains the last display with a reconnect warning. A publisher heartbeat older than 30 seconds shows **STALE DISPLAY**, even if the Roku remains connected to Firebase. Deleted or malformed feeds clear the screen instead of showing old data as live.
- **\*** opens connection settings, reconnect, and an explicitly labeled sample display. **Back/Home** retain the normal Roku exit behavior.

## Checks

```sh
npm ci --prefix roku
npm run check --prefix roku
npm test --prefix roku
node scripts/test-roku-protocol.mjs
python3 roku/package.py
```

BrightScript compilation and protocol tests run in CI. They do not emulate SceneGraph rendering, a real OS 16 SSE connection, network recovery on the TCL, screensaver settings, or real device latency. Those require the first physical Roku test. The sample view is an installation/render check, not proof of live synchronization.

Official references:
- https://developer.roku.com/dev/docs/rourltransfer
- https://developer.roku.com/dev/docs/rossevent
- https://firebase.google.com/docs/database/rest/retrieve-data#section-rest-streaming
- https://firebase.google.com/docs/auth/web/anonymous-auth
