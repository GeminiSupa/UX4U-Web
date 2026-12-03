# UX4U Privacy Blur

Free Windows app that finds faces in photos and videos and hides them with a blur, pixelation or a black box.
Everything runs on your own computer. Nothing is uploaded and no internet connection is needed.

## How to use

1. Download `UX4U-Privacy-Blur.exe` from https://www.ux4u.site/downloads/privacy-blur and double-click it. No installation needed.
2. If Windows shows "Windows protected your PC", click **More info** then **Run anyway**. This appears for new apps that are not yet code-signed.
   On Windows 11 PCs with **Smart App Control** turned on, unsigned apps are blocked completely; the fix on our side is code signing.
3. Click **Add files** or **Add folder** and pick your photos or videos. You can also drag files onto the .exe icon.
4. Check the preview, change the style or sensitivity if needed, then click **Hide faces**.

New files are saved next to the originals with `_blurred` in the name (or in a folder you choose). Originals are never changed.

**Supported:** JPG, PNG, WEBP, BMP, TIFF photos; MP4, MOV, AVI, MKV, M4V, WMV, WEBM videos.

**Good to know in version 1**
- Saved photos have location (GPS) and camera details removed.
- Saved videos are MP4 files **without sound**.
- Always check the result before sharing. Very small, blurry or side-on faces can be missed; raise **Detection sensitivity** for those.

## For developers

Needs Python 3.11 or newer on Windows.

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt -r requirements-dev.txt
.\.venv\Scripts\python run.py                       # open the window
.\.venv\Scripts\python run.py photo.jpg --style pixelate   # command line
.\.venv\Scripts\python -m pytest -q tests
```

Build the single-file `.exe` (runs the tests first):

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1
```

Output: `dist\UX4U-Privacy-Blur.exe` and `dist\UX4U-Privacy-Blur-win64.zip`.

### Layout

| File | What it does |
|---|---|
| `src/privacy_blur/detector.py` | Face detection with the YuNet model (`models/`) |
| `src/privacy_blur/redact.py` | Blur, pixelate and black-box styles |
| `src/privacy_blur/processing.py` | Reading and saving photos and videos, batch processing |
| `src/privacy_blur/app.py` | The desktop window |
| `src/privacy_blur/__main__.py` | Starts the window, or the command line when given files |

Third-party licences: see `THIRD_PARTY_NOTICES.md`. All allow free and paid commercial use.
