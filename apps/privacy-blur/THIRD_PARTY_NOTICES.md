# Third-party software in UX4U Privacy Blur

UX4U Privacy Blur includes the following open-source components. Each is used under its own licence.

| Component | Use | Licence |
|---|---|---|
| [YuNet face detection model](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) (`face_detection_yunet_2023mar.onnx`), © 2020 Shiqi Yu | Finds faces | MIT |
| [OpenCV](https://opencv.org) | Image and video processing, runs the model | Apache 2.0 |
| [NumPy](https://numpy.org) | Image arrays | BSD 3-Clause |
| [Pillow](https://python-pillow.org) | Preview display | MIT-CMU (HPND) |
| [Python](https://www.python.org) and Tkinter | App runtime and window | PSF License, Tcl/Tk License |
| [PyInstaller](https://pyinstaller.org) bootloader | Single-file .exe | GPL 2.0 with bootloader exception (allows commercial distribution) |

The video reading in OpenCV's Windows build uses FFmpeg under the LGPL 2.1. FFmpeg source: https://ffmpeg.org

## YuNet licence (MIT)

Copyright (c) 2020 Shiqi Yu <shiqi.yu@gmail.com>

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
