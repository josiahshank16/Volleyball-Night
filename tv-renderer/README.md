# Actual webpage screenshots for Roku

This is an alternative to rebuilding the scoreboard in Roku UI components. One continuously running cloud Chromium browser opens the existing TV webpage, including its React code and Firestore live connection. It captures JPEGs at a configurable target rate (default **4 per second**) and serves only the newest completed image. The Roku downloads and displays those images. There is no video encoder, HLS segment buffer, or queue of old frames.

The webpage supplies all visual content. Scores, rosters, check-ins before teams, banners, colors, and future website layout changes render through the normal website. No Realtime Database mirror or browser publisher is needed. The scorekeeper can continue working normally; it does not forward the images. Chromium on the cloud server stays connected even when the scorekeeper closes.

This is a **prototype**, not a claim of measured end-to-end Roku performance or store approval. Four screenshots per second is a target. Actual capture rate, network transfer, JPEG decoding, TV performance, and total score-to-screen delay must be tested on the TCL 50S425. Fast capture alone does not prove subsecond end-to-end latency.

## Run the renderer

This requires a persistent server/container, with HTTPS provided by its hosting platform or reverse proxy. Firebase Hosting serves static files and cannot run this browser process. Do not deploy as a sleeping/serverless function or start a new browser for every screenshot. No cloud host has been provisioned or purchased by this prototype.

The Dockerfile pins the Playwright package and browser image to the same version. Build from this directory:

```sh
docker build -t volleyball-tv-renderer .
```

Set these through the host's secret/environment settings:

| Setting | Value |
| --- | --- |
| `PAGE_URL` | The **actual group's full TV URL**, including `?mode=tv` and any group connection parameter |
| `DISPLAY_KEY` | A random secret of 32–128 URL-safe characters; generate with `openssl rand -hex 24` |
| `FPS` | `4` initially; accepted range 1–10 |
| `WIDTH`, `HEIGHT` | `1280`, `720` initially; up to 1920×1080 |
| `JPEG_QUALITY` | `80` initially |
| `READY_SELECTOR` | `.tv` for the existing volleyball website |
| `RELOAD_SECONDS` | `300` initially; refreshes the browser to load new website deployments |

The renderer opens the URL once and preserves its browser session between captures. It refreshes the page every five minutes by default so new website code loads without changing the Roku package. Restart the renderer to load a deployment immediately. The display URL must work without an interactive login prompt. Do not supply an organizer URL or the central launchpad URL; `https://volleyball-night.web.app/?mode=tv` now opens the launchpad, not a group TV display.

For local development, install with `npm ci`, then `npx playwright install --with-deps chromium`. Use a private `.env` file or environment settings and run `node --env-file=.env server.mjs`. `CHROMIUM_PATH` can select an already installed browser. `ALLOW_HTTP_SOURCE=1` is only for trusted local test pages; production source URLs default to HTTPS.

## Connect the Roku

The image endpoint is:

```text
https://YOUR-RENDERER-HOST/display/YOUR-DISPLAY-KEY/frame.jpg
```

1. Build `roku-web-viewer/package.py` with this image URL, or enter it on the Roku at first launch.
2. Sideload that viewer's ZIP after the current game ends. It replaces the previous developer app, because Roku allows only one sideloaded developer app at a time.
3. The viewer targets four downloads per second, with one in flight at a time. It skips missed opportunities instead of accumulating a queue. A slow TV or network will reduce the achieved rate.
4. The viewer retains the previous complete frame during a download, and swaps the completed replacement using double buffering. It draws an error/stale warning if the feed fails. **\*** opens connection setup; **Back** exits.

The Roku receives images, not HTML or downloaded application code. This approach does **not** require OS 16 SSE APIs. The setup dialog, graphics and real hardware compatibility still need verification before claiming a minimum supported OS or publishing.

Both source webpage and display feed can expose names on screen. The feed key grants read access to those images; keep it private. The server accepts no request parameter for changing its source URL and does not expose a general-purpose screenshot/proxy service. Run it against your own trusted TV webpage. The container has an isolated browser context, with no owner Google login or service-account credentials.

## Freshness, bounds and cost

- Responses disable HTTP caching and report frame age/sequence in headers. The client also adds a unique request query to avoid a reused image URL.
- A frame more than ten seconds old, a failed renderer, or an absent frame returns HTTP 503. The Roku keeps the last good picture with a warning.
- Two alternating temporary files are deleted after decoding; the client retains only the latest decoded bitmap. It does not add every frame to a Poster texture URL cache.
- Images are bounded to 1920×1080 and 3 MB compressed by the client. Use 720p for the first older-TV test.
- `/healthz` reports capture rate, frame age, capture duration and average JPEG size. It contains no feed key, source URL or player names. Its average is over the latest 40 frames.
- One browser serves all clients, but **each additional TV adds bandwidth**. Estimate outbound bytes/hour as `average JPEG bytes × actual downloads/second × 3600 × number of TVs`. Hosting, browser CPU/memory and bandwidth are ongoing costs; this code does not establish a hosting plan or price.
- If the website itself loses its Firestore connection, the images show the website's own connection warning. A successful screenshot cannot prove the underlying game data is current.

## Validate

```sh
npm test --prefix tv-renderer
npm ci --prefix roku-web-viewer
npm run check --prefix roku-web-viewer
npm test --prefix roku-web-viewer
python3 roku-web-viewer/package.py
```

The browser integration test uses a changing local webpage, verifies fresh JPEGs and concurrent viewers, and checks cache headers, access control and stale-frame rejection. The BrightScript tests cover image endpoint validation, response metadata and scaling. A real website benchmark can be run with `PAGE_URL` set and `node tv-renderer/benchmark.mjs`. These checks do not replace installing the viewer on the physical Roku or testing a production cloud host.

Official API references:
- https://playwright.dev/docs/screenshots
- https://playwright.dev/docs/docker
- https://developer.roku.com/dev/docs/roscreen
- https://developer.roku.com/dev/docs/ifscreen
- https://developer.roku.com/dev/docs/ifurltransfer

## Recorded prototype check

The first CI browser integration run captured a changing local test page at **3.97 frames/second**, with **21 ms** average capture time and **32,435 bytes** average JPEG size at 1280×720, quality 80. This was approximately 2.5 seconds of warm captures. It is not a measurement of the actual group TV page, Roku downloads/decoding, production hosting, or end-to-end score latency. The native viewer compiled and its protocol tests passed.

The attempted central-site TV benchmark did not find `.tv`, correctly rejecting the launchpad instead of capturing it as a scoreboard. Testing the actual group page requires its exact TV URL. CI optionally runs that benchmark when repository variable `ROKU_TV_PAGE_URL` is set; otherwise it skips only that optional live-site check. Browser fixture tests and native checks always run.

## Provided group TV page check

The provided group TV URL was tested with a persistent Chromium browser at 1280×720, JPEG quality 80. Across 40 captures (about ten seconds), the renderer achieved **3.96 frames/second**, **23 ms** average screenshot time and **104,586 bytes** average JPEG size, with one browser session and no restart. The page was also independently observed loading its teams, scores and schedule. This verifies rendering/capture of the actual group page, not the Roku's download/decode rate or total score-to-screen latency. No game data was changed, no permanent renderer host was deployed, and no store submission was made.

At the configured four image downloads/second, this frame size would imply roughly **1.51 GB/hour per TV** in JPEG payload alone (decimal GB, excluding HTTP/TLS overhead). Actual usage depends on the scene and achieved client rate. Hosting bandwidth therefore needs consideration before choosing a plan.
