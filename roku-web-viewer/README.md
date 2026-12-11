# Roku viewer for website screenshots

This app displays actual JPEG screenshots of the existing TV website, produced by the [cloud renderer](../tv-renderer/README.md). It does not recreate the scoreboard layout. Default target rate: **4 frames per second**, with hardware/network performance still to be measured.

## Build

```sh
python3 roku-web-viewer/package.py \
  --image-url 'https://YOUR-RENDERER-HOST/display/YOUR-DISPLAY-KEY/frame.jpg' \
  --fps 4
```

Output: `roku-web-viewer/out/Volleyball-Website-Roku.zip`. Upload the ZIP itself to the Roku developer installer. Do not unzip it. Building without `--image-url` prompts for the image endpoint at first launch. An existing saved endpoint takes precedence over the packaged default; press **\*** to change it.

The setup screen accepts the renderer image URL, not the HTML website URL. The renderer has the original website URL in its `PAGE_URL` environment setting. This is a prototype connection method; friendly group pairing and store submission are not implemented here.

Enable developer mode after the game: **Home three times, Up twice, Right, Left, Right, Left, Right**, then follow the device's agreement/restart prompts. Note its local IP and choose a developer password. On a computer on the same network, visit `http://TV-IP`, log in as **rokudev**, and upload/install the ZIP. This replaces any other sideloaded developer app. **Back** exits; **\*** changes the feed.

The viewer uses normal HTTPS image downloads, JPEG decoding and a double-buffered `roScreen`. It does not depend on Roku OS 16 SSE support. Compatibility, setup-screen transitions, sustained refresh rate, image quality, memory usage and latency all require a physical Roku test. Compilation is not proof of those behaviors.

No live website or game state is modified by this app. No cloud service has been deployed by building this ZIP. No store submission has been made.
