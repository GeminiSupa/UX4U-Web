"""Start the window, or with file arguments run from the command line:

    python -m privacy_blur photo.jpg clip.mp4 --out D:\\blurred --style pixelate
"""

from __future__ import annotations

import argparse
import sys

from . import APP_NAME, __version__


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    # No arguments, or files dropped onto the windowed .exe (which has no console): open the window.
    if not argv or sys.stdout is None:
        from .app import run_gui

        run_gui(argv)
        return 0

    from .detector import FaceDetector
    from .processing import kind_of, process_file
    from .redact import SHAPES, STYLES, Settings

    parser = argparse.ArgumentParser(prog="privacy-blur", description=f"{APP_NAME} {__version__}: hide faces in photos and videos.")
    parser.add_argument("files", nargs="+")
    parser.add_argument("--out", help="folder for results (default: next to each file)")
    parser.add_argument("--style", choices=STYLES, default="blur")
    parser.add_argument("--shape", choices=SHAPES, default="oval")
    parser.add_argument("--strength", type=int, default=7)
    parser.add_argument("--sensitivity", type=int, default=6)
    parser.add_argument("--padding", type=int, default=25)
    args = parser.parse_args(argv)

    for stream in (sys.stdout, sys.stderr):
        if stream is not None and hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")

    settings = Settings(args.style, args.shape, args.strength, args.sensitivity, args.padding)
    detector = FaceDetector()
    failures = 0
    for path in args.files:
        if not kind_of(path):
            print(f"skip  {path} (not a photo or video)")
            continue
        try:
            dst, summary = process_file(path, args.out, detector, settings)
            print(f"ok    {path} -> {dst} ({summary})")
        except Exception as exc:
            failures += 1
            print(f"fail  {path}: {exc}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
