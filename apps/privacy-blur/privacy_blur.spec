# PyInstaller build for UX4U Privacy Blur: one portable .exe, no console window.
# Run build.ps1 rather than calling this directly.
import os
import re

from PyInstaller.utils.win32.versioninfo import (
    FixedFileInfo, StringFileInfo, StringStruct, StringTable, VarFileInfo, VarStruct, VSVersionInfo,
)

here = os.path.abspath(SPECPATH)
init = open(os.path.join(here, "src", "privacy_blur", "__init__.py"), encoding="utf-8").read()
version = re.search(r'__version__ = "([^"]+)"', init).group(1)
nums = tuple(int(x) for x in version.split(".")) + (0,)

version_info = VSVersionInfo(
    ffi=FixedFileInfo(filevers=nums, prodvers=nums),
    kids=[
        StringFileInfo([StringTable("040904B0", [
            StringStruct("CompanyName", "UX4U"),
            StringStruct("FileDescription", "UX4U Privacy Blur"),
            StringStruct("FileVersion", version),
            StringStruct("InternalName", "PrivacyBlur"),
            StringStruct("OriginalFilename", "UX4U-Privacy-Blur.exe"),
            StringStruct("ProductName", "UX4U Privacy Blur"),
            StringStruct("ProductVersion", version),
            StringStruct("LegalCopyright", "UX4U"),
        ])]),
        VarFileInfo([VarStruct("Translation", [1033, 1200])]),
    ],
)

a = Analysis(
    [os.path.join(here, "run.py")],
    pathex=[os.path.join(here, "src")],
    datas=[
        (os.path.join(here, "models", "face_detection_yunet_2023mar.onnx"), "models"),
        (os.path.join(here, "assets", "icon.ico"), "assets"),
        (os.path.join(here, "THIRD_PARTY_NOTICES.md"), "."),
    ],
    excludes=["pytest", "unittest", "pydoc", "matplotlib", "scipy", "pandas", "IPython", "PyQt5", "PySide6"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    name="UX4U-Privacy-Blur",
    icon=os.path.join(here, "assets", "icon.ico"),
    version=version_info,
    console=False,
    upx=False,
    runtime_tmpdir=None,
)
