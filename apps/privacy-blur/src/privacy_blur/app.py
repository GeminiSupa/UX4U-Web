"""Desktop window for UX4U Privacy Blur (Tkinter, ships with Python)."""

from __future__ import annotations

import os
import queue
import sys
import threading
import tkinter as tk
import webbrowser
from tkinter import filedialog, messagebox, ttk

import cv2
from PIL import Image, ImageTk

from . import APP_NAME, WEBSITE, __version__
from .detector import FaceDetector, resource_path, sensitivity_to_threshold
from .processing import Cancelled, VideoReader, kind_of, process_file, read_image
from .redact import Settings, draw_boxes, redact

BG = "#040709"
PANEL = "#0B1214"
LINE = "#222E2E"
INK = "#E4EFEA"
MUTED = "#8FA39C"
LIME = "#C8F04A"
CYAN = "#38E2D6"
FONT = "Segoe UI" if sys.platform == "win32" else "Helvetica"

STYLE_LABELS = {"Blur": "blur", "Pixelate": "pixelate", "Black box": "solid"}
SHAPE_LABELS = {"Oval": "oval", "Rectangle": "box"}


class App:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.files: list[str] = []
        self.status: dict[str, str] = {}
        self.detector = FaceDetector()
        self.preview_reader: VideoReader | None = None
        self.preview_key: tuple[str, int] | None = None
        self.preview_frame = None
        self.preview_candidates = []
        self.preview_photo = None
        self.worker: threading.Thread | None = None
        self.cancel = threading.Event()
        self.events: queue.Queue = queue.Queue()
        self.last_output_dir: str | None = None
        self._slider_job = None

        self.style_var = tk.StringVar(value="Blur")
        self.shape_var = tk.StringVar(value="Oval")
        self.strength_var = tk.IntVar(value=7)
        self.sensitivity_var = tk.IntVar(value=6)
        self.padding_var = tk.IntVar(value=25)
        self.outline_var = tk.BooleanVar(value=False)
        self.same_folder_var = tk.BooleanVar(value=True)
        self.out_dir_var = tk.StringVar(value="")
        self.status_var = tk.StringVar(value="Add photos or videos to start.")
        self.faces_var = tk.StringVar(value="")

        self._build_style()
        self._build_ui()
        for var in (self.style_var, self.shape_var, self.strength_var, self.sensitivity_var, self.padding_var, self.outline_var):
            var.trace_add("write", lambda *_: self.render_preview())
        self.root.after(100, self._poll_events)

    # ---------- layout ----------
    def _build_style(self):
        s = ttk.Style(self.root)
        s.theme_use("clam")
        s.configure(".", background=BG, foreground=INK, fieldbackground=PANEL, bordercolor=LINE, font=(FONT, 10))
        s.configure("Panel.TFrame", background=PANEL)
        s.configure("TFrame", background=BG)
        s.configure("TLabel", background=BG, foreground=INK)
        s.configure("Panel.TLabel", background=PANEL, foreground=INK)
        s.configure("Muted.TLabel", background=PANEL, foreground=MUTED, font=(FONT, 9))
        s.configure("MutedBg.TLabel", background=BG, foreground=MUTED, font=(FONT, 9))
        s.configure("Title.TLabel", background=BG, foreground=INK, font=(FONT, 17, "bold"))
        s.configure("Head.TLabel", background=PANEL, foreground=CYAN, font=(FONT, 9, "bold"))
        s.configure("Link.TLabel", background=BG, foreground=CYAN, font=(FONT, 9, "underline"))
        s.configure("TButton", background=PANEL, foreground=INK, bordercolor=LINE, focusthickness=0, padding=(10, 6))
        s.map("TButton", background=[("active", LINE), ("disabled", BG)], foreground=[("disabled", MUTED)])
        s.configure("Accent.TButton", background=LIME, foreground="#0B1210", font=(FONT, 11, "bold"), padding=(22, 9))
        s.map("Accent.TButton", background=[("active", "#D8FF6A"), ("disabled", LINE)], foreground=[("disabled", MUTED)])
        s.configure("TRadiobutton", background=PANEL, foreground=INK)
        s.map("TRadiobutton", background=[("active", PANEL)], indicatorcolor=[("selected", LIME), ("!selected", BG)])
        s.configure("TCheckbutton", background=PANEL, foreground=INK)
        s.map("TCheckbutton", background=[("active", PANEL)], indicatorcolor=[("selected", LIME), ("!selected", BG)])
        s.configure("Bg.TCheckbutton", background=BG)
        s.map("Bg.TCheckbutton", background=[("active", BG)])
        s.configure("Horizontal.TScale", background=PANEL, troughcolor=BG, bordercolor=LINE)
        s.configure("Horizontal.TProgressbar", background=LIME, troughcolor=PANEL, bordercolor=LINE, lightcolor=LIME, darkcolor=LIME)
        s.configure("TEntry", fieldbackground=PANEL, foreground=INK, insertcolor=INK)

    def _build_ui(self):
        root = self.root
        root.configure(bg=BG)
        root.columnconfigure(0, weight=0)
        root.columnconfigure(1, weight=1)
        root.columnconfigure(2, weight=0)
        root.rowconfigure(1, weight=1)

        header = ttk.Frame(root, padding=(18, 14, 18, 6))
        header.grid(row=0, column=0, columnspan=3, sticky="ew")
        ttk.Label(header, text="Privacy Blur", style="Title.TLabel").pack(side="left")
        ttk.Label(header, text="   Hide faces in photos and videos. Everything stays on this computer.", style="MutedBg.TLabel").pack(side="left", pady=(6, 0))
        link = ttk.Label(header, text="by UX4U", style="Link.TLabel", cursor="hand2")
        link.pack(side="right")
        link.bind("<Button-1>", lambda _e: webbrowser.open(WEBSITE + "/services/computer-vision"))

        # Left column: files and where to save. The list shrinks first when the screen is small.
        left = ttk.Frame(root, style="Panel.TFrame", padding=14)
        left.grid(row=1, column=0, sticky="ns", padx=(18, 6), pady=8)
        save_box = ttk.Frame(left, style="Panel.TFrame")
        save_box.pack(side="bottom", fill="x")

        ttk.Label(left, text="FILES", style="Head.TLabel").pack(anchor="w")
        list_frame = ttk.Frame(left, style="Panel.TFrame")
        list_frame.pack(fill="both", expand=True, pady=(6, 6))
        self.listbox = tk.Listbox(
            list_frame, width=30, height=6, bg=BG, fg=INK, selectbackground=LINE, selectforeground=LIME,
            highlightthickness=1, highlightbackground=LINE, highlightcolor=CYAN, borderwidth=0, activestyle="none", font=(FONT, 10),
        )
        scroll = ttk.Scrollbar(list_frame, orient="vertical", command=self.listbox.yview)
        self.listbox.configure(yscrollcommand=scroll.set)
        self.listbox.pack(side="left", fill="both", expand=True)
        scroll.pack(side="right", fill="y")
        self.listbox.bind("<<ListboxSelect>>", lambda _e: self.on_select())
        self.listbox.bind("<Delete>", lambda _e: self.remove_selected())

        buttons = ttk.Frame(left, style="Panel.TFrame")
        buttons.pack(fill="x")
        self.add_btn = ttk.Button(buttons, text="Add files", command=self.add_files)
        self.add_btn.pack(side="left")
        self.folder_btn = ttk.Button(buttons, text="Add folder", command=self.add_folder)
        self.folder_btn.pack(side="left", padx=6)
        self.remove_btn = ttk.Button(buttons, text="Remove", command=self.remove_selected)
        self.remove_btn.pack(side="left")

        # Right column: how to hide
        side = ttk.Frame(root, style="Panel.TFrame", padding=14)
        side.grid(row=1, column=2, sticky="ns", padx=(6, 18), pady=8)
        ttk.Label(side, text="HOW TO HIDE", style="Head.TLabel").pack(anchor="w", pady=(0, 4))
        row = ttk.Frame(side, style="Panel.TFrame")
        row.pack(fill="x")
        for label in STYLE_LABELS:
            ttk.Radiobutton(row, text=label, value=label, variable=self.style_var).pack(side="left", padx=(0, 10))
        row = ttk.Frame(side, style="Panel.TFrame")
        row.pack(fill="x", pady=(4, 0))
        for label in SHAPE_LABELS:
            ttk.Radiobutton(row, text=label, value=label, variable=self.shape_var).pack(side="left", padx=(0, 10))

        self._slider(side, "Strength", self.strength_var, 1, 10, "How strongly faces are hidden")
        self._slider(side, "Detection sensitivity", self.sensitivity_var, 1, 10, "Higher finds small or turned faces, but may also hide things that are not faces")
        self._slider(side, "Extra margin", self.padding_var, 0, 80, "Also cover hair and ears (%)")

        ttk.Label(save_box, text="SAVE TO", style="Head.TLabel").pack(anchor="w", pady=(16, 4))
        ttk.Checkbutton(save_box, text="Same folder as each file", variable=self.same_folder_var, command=self._toggle_out).pack(anchor="w")
        out_row = ttk.Frame(save_box, style="Panel.TFrame")
        out_row.pack(fill="x", pady=(4, 0))
        self.out_entry = ttk.Entry(out_row, textvariable=self.out_dir_var, width=18, state="disabled")
        self.out_entry.pack(side="left", fill="x", expand=True)
        self.out_btn = ttk.Button(out_row, text="Choose…", command=self.choose_out, state="disabled")
        self.out_btn.pack(side="left", padx=(6, 0))
        ttk.Label(save_box, text="New files end in _blurred. Originals are never changed.", style="Muted.TLabel", wraplength=250).pack(anchor="w", pady=(6, 0))

        # Right column: preview
        right = ttk.Frame(root, style="Panel.TFrame", padding=14)
        right.grid(row=1, column=1, sticky="nsew", padx=6, pady=8)
        right.columnconfigure(0, weight=1)
        right.rowconfigure(1, weight=1)
        top = ttk.Frame(right, style="Panel.TFrame")
        top.grid(row=0, column=0, sticky="ew")
        ttk.Label(top, text="PREVIEW", style="Head.TLabel").pack(side="left")
        ttk.Label(top, textvariable=self.faces_var, style="Panel.TLabel").pack(side="left", padx=12)
        ttk.Checkbutton(top, text="Show outlines", variable=self.outline_var).pack(side="right")
        self.canvas = tk.Canvas(right, bg=BG, highlightthickness=0, width=480, height=320)
        self.canvas.grid(row=1, column=0, sticky="nsew", pady=8)
        self.canvas.bind("<Configure>", lambda _e: self.render_preview())
        self.frame_row = ttk.Frame(right, style="Panel.TFrame")
        self.frame_row.grid(row=2, column=0, sticky="ew")
        ttk.Label(self.frame_row, text="Frame", style="Muted.TLabel").pack(side="left")
        self.frame_var = tk.DoubleVar(value=0)
        self.frame_scale = ttk.Scale(self.frame_row, from_=0, to=1, variable=self.frame_var, command=lambda _v: self._frame_moved())
        self.frame_scale.pack(side="left", fill="x", expand=True, padx=8)
        self.frame_row.grid_remove()

        # Bottom bar
        bottom = ttk.Frame(root, padding=(18, 6, 18, 14))
        bottom.grid(row=2, column=0, columnspan=3, sticky="ew")
        bottom.columnconfigure(1, weight=1)
        self.start_btn = ttk.Button(bottom, text="Hide faces", style="Accent.TButton", command=self.start)
        self.start_btn.grid(row=0, column=0, rowspan=2, padx=(0, 14))
        self.progress = ttk.Progressbar(bottom, mode="determinate", maximum=1.0)
        self.progress.grid(row=0, column=1, sticky="ew")
        ttk.Label(bottom, textvariable=self.status_var, style="MutedBg.TLabel").grid(row=1, column=1, sticky="w", pady=(4, 0))
        self.cancel_btn = ttk.Button(bottom, text="Cancel", command=self.cancel.set, state="disabled")
        self.cancel_btn.grid(row=0, column=2, rowspan=2, padx=(14, 0))
        self.open_btn = ttk.Button(bottom, text="Open folder", command=self.open_output, state="disabled")
        self.open_btn.grid(row=0, column=3, rowspan=2, padx=(6, 0))
        footer = ttk.Label(bottom, text=f"Free version {__version__} · Need number plates, CCTV or a custom AI tool? ux4u.site", style="MutedBg.TLabel", cursor="hand2")
        footer.grid(row=2, column=0, columnspan=4, sticky="w", pady=(10, 0))
        footer.bind("<Button-1>", lambda _e: webbrowser.open(WEBSITE + "/contact"))

    def _slider(self, parent, label, var, lo, hi, hint):
        ttk.Label(parent, text=label, style="Panel.TLabel").pack(anchor="w", pady=(12, 0))
        row = ttk.Frame(parent, style="Panel.TFrame")
        row.pack(fill="x")
        value = ttk.Label(row, textvariable=var, style="Panel.TLabel", width=3)
        scale = ttk.Scale(row, from_=lo, to=hi, command=lambda v: var.set(round(float(v))))
        scale.set(var.get())
        scale.pack(side="left", fill="x", expand=True)
        value.pack(side="left", padx=(8, 0))
        ttk.Label(parent, text=hint, style="Muted.TLabel", wraplength=230).pack(anchor="w")

    # ---------- settings ----------
    def settings(self) -> Settings:
        return Settings(
            style=STYLE_LABELS[self.style_var.get()],
            shape=SHAPE_LABELS[self.shape_var.get()],
            strength=self.strength_var.get(),
            sensitivity=self.sensitivity_var.get(),
            padding=self.padding_var.get(),
        )

    def _toggle_out(self):
        state = "disabled" if self.same_folder_var.get() else "normal"
        self.out_entry.configure(state=state)
        self.out_btn.configure(state=state)
        if state == "normal" and not self.out_dir_var.get():
            self.choose_out()

    def choose_out(self):
        folder = filedialog.askdirectory(title="Save blurred files to")
        if folder:
            self.out_dir_var.set(os.path.normpath(folder))

    # ---------- files ----------
    def add_files(self):
        paths = filedialog.askopenfilenames(
            title="Choose photos or videos",
            filetypes=[
                ("Photos and videos", "*.jpg *.jpeg *.png *.bmp *.webp *.tif *.tiff *.mp4 *.mov *.avi *.mkv *.m4v *.wmv *.webm"),
                ("All files", "*.*"),
            ],
        )
        self._add(paths)

    def add_folder(self):
        folder = filedialog.askdirectory(title="Add every photo and video in a folder")
        if not folder:
            return
        found = []
        for base, _dirs, names in os.walk(folder):
            for name in sorted(names):
                stem = os.path.splitext(name)[0]
                if kind_of(name) and "_blurred" not in stem:
                    found.append(os.path.join(base, name))
        if not found:
            messagebox.showinfo(APP_NAME, "No photos or videos were found in that folder.")
        self._add(found)

    def _add(self, paths):
        added = 0
        for p in paths:
            p = os.path.normpath(p)
            if kind_of(p) and p not in self.files:
                self.files.append(p)
                added += 1
        self._refresh_list()
        if added and self.listbox.curselection() == ():
            self.listbox.selection_set(len(self.files) - added)
            self.on_select()
        if self.files:
            self.status_var.set(f"{len(self.files)} file{'s' if len(self.files) != 1 else ''} ready.")

    def _refresh_list(self):
        keep = self.listbox.curselection()
        self.listbox.delete(0, "end")
        for p in self.files:
            tag = "VIDEO" if kind_of(p) == "video" else "PHOTO"
            mark = self.status.get(p, "")
            self.listbox.insert("end", f"{tag}  {os.path.basename(p)}{('   ' + mark) if mark else ''}")
        for i in keep:
            if i < len(self.files):
                self.listbox.selection_set(i)

    def remove_selected(self):
        if self.worker and self.worker.is_alive():
            return
        for i in reversed(self.listbox.curselection()):
            self.status.pop(self.files[i], None)
            del self.files[i]
        self.listbox.selection_clear(0, "end")
        self._refresh_list()
        self._clear_preview()

    # ---------- preview ----------
    def _clear_preview(self):
        if self.preview_reader:
            self.preview_reader.close()
            self.preview_reader = None
        self.preview_key = None
        self.preview_frame = None
        self.preview_candidates = []
        self.faces_var.set("")
        self.frame_row.grid_remove()
        self.canvas.delete("all")

    def on_select(self):
        sel = self.listbox.curselection()
        if not sel:
            return
        path = self.files[sel[0]]
        if self.preview_key and self.preview_key[0] == path:
            return
        self._clear_preview()
        try:
            if kind_of(path) == "video":
                self.preview_reader = VideoReader(path)
                last = max(0, self.preview_reader.frames - 1)
                self.frame_scale.configure(to=max(1, last))
                self.frame_var.set(min(last, int(self.preview_reader.fps)))  # about one second in
                self.frame_row.grid()
                self._load_frame(path, int(self.frame_var.get()))
            else:
                self._set_preview(path, 0, read_image(path))
        except Exception as exc:  # show the problem, keep the app usable
            self.faces_var.set("")
            self.status_var.set(str(exc))

    def _frame_moved(self):
        if self._slider_job:
            self.root.after_cancel(self._slider_job)
        self._slider_job = self.root.after(120, self._frame_settled)

    def _frame_settled(self):
        self._slider_job = None
        if self.preview_reader and self.preview_key:
            self._load_frame(self.preview_key[0], int(self.frame_var.get()))

    def _load_frame(self, path, index):
        frame = self.preview_reader.frame_at(index)
        if frame is not None:
            self._set_preview(path, index, frame)

    def _set_preview(self, path, index, frame):
        self.preview_key = (path, index)
        self.preview_frame = frame
        self.preview_candidates = self.detector.detect_all(frame)
        self.render_preview()

    def render_preview(self):
        if self.preview_frame is None:
            return
        settings = self.settings()
        threshold = sensitivity_to_threshold(settings.sensitivity)
        boxes = [b for b in self.preview_candidates if b.score >= threshold]
        self.faces_var.set(f"{len(boxes)} face{'s' if len(boxes) != 1 else ''} found")
        shown = redact(self.preview_frame, boxes, settings)
        if self.outline_var.get():
            shown = draw_boxes(shown, boxes, settings)
        cw, ch = max(50, self.canvas.winfo_width()), max(50, self.canvas.winfo_height())
        h, w = shown.shape[:2]
        scale = min(cw / w, ch / h)
        size = (max(1, int(w * scale)), max(1, int(h * scale)))
        image = Image.fromarray(cv2.cvtColor(shown, cv2.COLOR_BGR2RGB)).resize(size, Image.LANCZOS)
        self.preview_photo = ImageTk.PhotoImage(image)
        self.canvas.delete("all")
        self.canvas.create_image(cw // 2, ch // 2, image=self.preview_photo, anchor="center")

    # ---------- processing ----------
    def _set_running(self, running: bool):
        state = "disabled" if running else "normal"
        for widget in (self.start_btn, self.add_btn, self.folder_btn, self.remove_btn):
            widget.configure(state=state)
        self.cancel_btn.configure(state="normal" if running else "disabled")

    def start(self):
        if not self.files:
            messagebox.showinfo(APP_NAME, "Add some photos or videos first.")
            return
        out_dir = None
        if not self.same_folder_var.get():
            out_dir = self.out_dir_var.get().strip()
            if not out_dir or not os.path.isdir(out_dir):
                messagebox.showwarning(APP_NAME, "Choose a folder to save the blurred files in.")
                return
        self.cancel.clear()
        self.status.clear()
        self._refresh_list()
        self.progress.configure(value=0)
        self._set_running(True)
        self.open_btn.configure(state="disabled")
        files = list(self.files)
        self.worker = threading.Thread(target=self._run, args=(files, out_dir, self.settings()), daemon=True)
        self.worker.start()

    def _run(self, files, out_dir, settings):
        detector = FaceDetector()  # one per thread: the model is not thread-safe
        ok = failed = 0
        total = len(files)
        for i, path in enumerate(files):
            name = os.path.basename(path)

            def progress(frac, text, i=i, name=name):
                self.events.put(("progress", (i + frac) / total, f"{name}: {text}"))

            self.events.put(("progress", i / total, f"Working on {name} ({i + 1} of {total})"))
            try:
                dst, summary = process_file(path, out_dir, detector, settings, progress, self.cancel)
                ok += 1
                self.events.put(("file", path, "✓ " + summary, os.path.dirname(dst)))
            except Cancelled:
                self.events.put(("done", ok, failed, True))
                return
            except Exception as exc:
                failed += 1
                self.events.put(("file", path, "✗ failed", None))
                self.events.put(("error", f"{name}: {exc}"))
            if self.cancel.is_set():
                self.events.put(("done", ok, failed, True))
                return
        self.events.put(("done", ok, failed, False))

    def _poll_events(self):
        try:
            while True:
                event = self.events.get_nowait()
                kind = event[0]
                if kind == "progress":
                    self.progress.configure(value=event[1])
                    self.status_var.set(event[2])
                elif kind == "file":
                    self.status[event[1]] = event[2]
                    if event[3]:
                        self.last_output_dir = event[3]
                    self._refresh_list()
                elif kind == "error":
                    self.status_var.set(event[1])
                elif kind == "done":
                    _, ok, failed, cancelled = event
                    self._set_running(False)
                    if not cancelled:
                        self.progress.configure(value=1.0)
                    parts = [f"{ok} file{'s' if ok != 1 else ''} saved"]
                    if failed:
                        parts.append(f"{failed} failed")
                    if cancelled:
                        parts.append("stopped")
                    self.status_var.set("Done: " + ", ".join(parts) + ".")
                    if self.last_output_dir and ok:
                        self.open_btn.configure(state="normal")
        except queue.Empty:
            pass
        self.root.after(100, self._poll_events)

    def open_output(self):
        if self.last_output_dir and os.path.isdir(self.last_output_dir):
            if sys.platform == "win32":
                os.startfile(self.last_output_dir)
            else:
                webbrowser.open("file://" + self.last_output_dir)


def size_window(root: tk.Tk) -> None:
    """Scale for Windows display scaling, and never larger than the screen."""
    k = root.winfo_fpixels("1i") / 96.0
    sw, sh = root.winfo_screenwidth(), root.winfo_screenheight()
    w, h = min(int(1280 * k), int(sw * 0.94)), min(int(800 * k), int(sh * 0.88))
    root.minsize(min(int(1000 * k), w), min(int(600 * k), h))
    root.geometry(f"{w}x{h}+{max(0, (sw - w) // 2)}+{max(0, (sh - h) // 3)}")


def run_gui(files: list[str] | None = None):
    if sys.platform == "win32":
        try:
            import ctypes

            ctypes.windll.shcore.SetProcessDpiAwareness(1)
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("UX4U.PrivacyBlur")
        except Exception:
            pass
    root = tk.Tk()
    root.title(f"{APP_NAME} {__version__}")
    size_window(root)
    icon = resource_path("assets", "icon.ico")
    if os.path.exists(icon):
        try:
            root.iconbitmap(icon)
        except tk.TclError:
            pass
    try:
        app = App(root)
        if files:
            app._add(files)
    except Exception as exc:
        messagebox.showerror(APP_NAME, f"Could not start: {exc}")
        root.destroy()
        return
    root.mainloop()
