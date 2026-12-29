# videolearn-clipper

Browser extensions (Manifest V3) and local HTTP payload spec for sending the active video page URL and detected media stream links from a browser to a local VideoLearn Pro instance running on `http://127.0.0.1:8765`.

## Included packages

| File | Target browsers | Notes |
| --- | --- | --- |
| `videolearn-clipper-chrome-edge-v1.0.0.zip` | Chrome, Edge, Brave, Arc, Opera, Vivaldi | Unpacked Manifest V3 extension |
| `videolearn-clipper-firefox-v1.0.0.zip` | Firefox 109+ | Signed/temporary Manifest V3 add-on (`popup.js` uses DOM APIs only, no `innerHTML`) |

Safari on macOS connects through a localhost bookmarklet served by the desktop backend (`GET http://127.0.0.1:8765/clip`) rather than a packaged App Store extension.

## Installation

### Chrome, Edge, Brave, Arc, Opera, Vivaldi

1. Unzip `videolearn-clipper-chrome-edge-v1.0.0.zip`.
2. Open `chrome://extensions` or `edge://extensions` and turn on Developer mode.
3. Click Load unpacked and pick the extracted folder.

### Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click Load Temporary Add-on and select `manifest.json` from the unzipped `videolearn-clipper-firefox-v1.0.0.zip` (or install from Mozilla Add-ons once review finishes).

## Local endpoint contract

Clicking the toolbar button sends one `POST` request to `http://127.0.0.1:8765/api/clip`:

```json
{
  "url": "https://www.youtube.com/watch?v=...",
  "title": "Page title",
  "author": "Channel or author name",
  "browser": "chrome",
  "media_urls": ["https://..."],
  "language": "auto",
  "tags": ["research"]
}
```

Nothing is sent outside `127.0.0.1`. If nothing is listening on port `8765`, the popup displays a connection error.

## Desktop backend

The extension handles browser capture only. Local transcription (`mlx-whisper` on Apple Silicon or `faster-whisper` on Windows/Linux), Obsidian Markdown export, and the 6-tool MCP server are packaged in [VideoLearn Pro](https://ylanspark40.gumroad.com/l/videolearn-pro) ($19 one-time).

## License

Extension source and archives in this repository are MIT-licensed (`LICENSE`).
