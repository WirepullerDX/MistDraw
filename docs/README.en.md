# MistDraw

[Open the editor](https://mist.rxcdjg.cn/) · [Paper sketch](https://mist.rxcdjg.cn/?demo=trace) · [Rain animation](https://mist.rxcdjg.cn/?demo=umbrella) · [中文](../README.md)

Draw on a foggy window in your browser. Each stroke reveals the scene behind the glass, so a passing streetlight changes the color of the line.

![Cat drawing over a street at dusk in the MistDraw editor](screenshots/editor.png)

## Try it

1. Open the paper sketch demo. Compare the original, extracted lines and glass preview. Select a smaller area if the paper texture gets in the way.
2. Apply the drawing, drag it into place and resize it using the corners. Add a preset, a freehand drawing or text as a separate layer.
3. Choose a background or import your own. Tune the blur and condensation, then try raindrops or a puff of breath.
4. Export a PNG or an animation where supported. Save a `.mistdraw` project to edit layers later. Local drafts can disappear when browser storage is cleared.

The interface is in Chinese. Photo processing runs locally in the browser.

## Run locally

From the root of `main`, run `python3 -m http.server 8080 --bind 127.0.0.1` and visit <http://localhost:8080/>. No package installation or bundler is required.

The scripts in [src](../src) load in the order specified by [index.html](../index.html). The [esa-pages branch](https://github.com/WirepullerDX/MistDraw/tree/esa-pages) holds the published site. See the [deployment notes](deploy.md) for the release procedure.
