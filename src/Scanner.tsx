import { useEffect, useRef, useState } from "react";
import {ScanBarcode, Camera, ImagePlus, Keyboard, LoaderCircle, RefreshCw} from "lucide-react";
import { isbn, scanLine } from "./core";
import { lookup } from "./catalog";
import { haptic, message, type Book } from "./types";
import { androidReader, ReaderDevice } from "./native";
import { continuousFocus, focusAt } from "./cameraFocus";
export function decodeFrame(
  source: CanvasImageSource,
  width: number,
  height: number,
  photo = false,
) {
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const scale = Math.min(1, (photo ? 1800 : 1000) / Math.max(width, height)),
    w = Math.round(width * scale),
    h = Math.round(height * scale);
  if (!w || !h) return "";
  for (const angle of photo ? [0, Math.PI / 6, -Math.PI / 6] : [0]) {
    const cw = Math.ceil(w * Math.cos(angle) + h * Math.abs(Math.sin(angle))),
      ch = Math.ceil(h * Math.cos(angle) + w * Math.abs(Math.sin(angle)));
    canvas.width = cw;
    canvas.height = ch;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, cw, ch);
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate(angle);
    ctx.drawImage(source, -w / 2, -h / 2, w, h);
    const { data } = ctx.getImageData(0, 0, cw, ch);
    const sampleCount = photo ? 55 : 15;
    for (const vertical of [false, true]) {
      const length = vertical ? ch : cw,
        span = vertical ? cw : ch,
        line = new Uint8Array(length);
      for (let i = 0; i < sampleCount; i++) {
        const row = Math.min(
          span - 1,
          Math.floor(
            (0.5 + ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / sampleCount) * span,
          ),
        );
        for (let j = 0; j < length; j++) {
          const k = 4 * (vertical ? j * cw + row : row * cw + j);
          line[j] = (data[k] * 77 + data[k + 1] * 150 + data[k + 2] * 29) >> 8;
        }
        const result = scanLine(line);
        if (result) return result;
      }
    }
  }
  return "";
}
export function Scanner({
  onBook,
  books,
  onClose,
  initialIsbn,
}: {
  onBook: (book: Book) => void;
  books: Book[];
  onClose: () => void;
  initialIsbn?: string;
}) {
  const video = useRef<HTMLVideoElement>(null),
    upload = useRef<HTMLInputElement>(null),
    request = useRef<AbortController | null>(null);
  const [mode, setMode] = useState<"camera" | "type">(initialIsbn ? "type" : "camera"),
    [isbnText, setText] = useState(initialIsbn ?? ""),
    [info, setInfo] = useState(""),
    [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(0),
    [live, setLive] = useState(false),
    [missing, setMissing] = useState(""),
    [manualTitle, setManualTitle] = useState(""),
    [manualAuthor, setManualAuthor] = useState(""),
    [manualSummary, setManualSummary] = useState("");
  const resolving = useRef(false),
    stream = useRef<MediaStream | null>(null);
  const [tapFocus, setTapFocus] = useState(false);
  const refocus = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function stop() {
    clearTimeout(refocus.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }
  useEffect(
    () => () => {
      request.current?.abort();
      stop();
    },
    [],
  );
  async function resolve(raw: string, scanned = false) {
    if (resolving.current) return;
    const id = isbn(raw);
    if (!id) {
      setInfo("Enter a valid 10- or 13-digit book ISBN.");
      return;
    }
    resolving.current = true;
    if (scanned) haptic();
    stop();
    setLive(false);
    setText(id);
    setInfo("");
    setBusy(true);
    const controller = new AbortController();
    request.current = controller;
    try {
      const book =
        books.find((b) => b.isbn === id) ||
        (await lookup(id, controller.signal));
      if (controller.signal.aborted) return;
      if (book) {
        onBook(book);
      } else {
        setMissing(id);
        setInfo(
          "No catalog details were available. You can enter this edition below.",
        );
      }
    } catch (e) {
      if (!controller.signal.aborted) setInfo(message(e));
    } finally {
      resolving.current = false;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  useEffect(() => { if (initialIsbn) void resolve(initialIsbn); }, [initialIsbn]);
  useEffect(() => {
    if (mode !== "camera" || missing) return;
    let gone = false,
      timer: ReturnType<typeof setTimeout>;
    setLive(false);
    setTapFocus(false);
    if (androidReader) {
      setInfo("");
      void ReaderDevice.scan().then(result => {
        if (gone) return;
        if (result.action === "isbn") void resolve(result.isbn, true);
        else if (result.action === "type") setMode("type");
        else if (result.action === "cancel") onClose();
        else setInfo(result.action === "permission"
          ? "Allow camera access to scan, or choose a barcode photo or type the ISBN."
          : "Camera unavailable. Choose a barcode photo or type the ISBN.");
      }).catch(() => { if (!gone) setInfo("Camera unavailable. You can retry, choose a barcode photo, or type the ISBN."); });
      return () => { gone = true; };
    }
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Error();
        const s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1600 },
            height: { ideal: 900 },
          },
          audio: false,
        });
        if (gone || resolving.current) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        const v = video.current!;
        v.srcObject = s;
        await v.play();
        if (gone) return;
        setLive(true);
        setInfo("");
        const track = s.getVideoTracks()[0];
        if (track) void continuousFocus(track).then(canFocus => { if (!gone) setTapFocus(canFocus); });
        const tick = () => {
          if (gone || !stream.current || resolving.current) return;
          const code =
            v.readyState >= 2
              ? decodeFrame(v, v.videoWidth, v.videoHeight)
              : "";
          if (code) {
            void resolve(code, true);
            return;
          }
          timer = setTimeout(tick, 220);
        };
        tick();
      } catch {
        if (!gone) {
          stop();
          setLive(false);
          setInfo(
            "Camera unavailable. Allow camera access, choose a barcode photo, or type the ISBN.",
          );
        }
      }
    }
    void start();
    return () => {
      gone = true;
      clearTimeout(timer);
      stop();
    };
  }, [mode, camera, missing]);
  async function photo(file?: File) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const pic = new Image();
      pic.src = url;
      await pic.decode();
      const code = decodeFrame(pic, pic.width, pic.height, true);
      if (code) await resolve(code, true);
      else
        setInfo(
          "No ISBN found. Try a sharper photo with the full barcode in view.",
        );
    } catch {
      setInfo(
        "This photo could not be read. Choose a JPG, PNG, or WebP image.",
      );
    } finally {
      URL.revokeObjectURL(url);
      if (upload.current) upload.current.value = "";
    }
  }
  return (
    <>
      <div className="dialog-icon">
        <ScanBarcode />
      </div>
      <h2 id="dialog-title">Scan a book</h2>
      <p className="lead">Find an edition by the ISBN on its back cover.</p>
      {missing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onBook({
              isbn: missing,
              title: manualTitle.trim(),
              author: manualAuthor.trim(),
              summary: manualSummary.trim(),
            });
          }}
        >
          <p className="notice">{info}</p>
          <label>
            Book title
            <input
              required
              maxLength={250}
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
            />
          </label>
          <label>
            Author
            <input
              required
              maxLength={200}
              value={manualAuthor}
              onChange={(e) => setManualAuthor(e.target.value)}
            />
          </label>
          <label>
            Summary (optional)
            <textarea
              value={manualSummary}
              onChange={(e) => setManualSummary(e.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={!manualTitle.trim() || !manualAuthor.trim()}
          >
            Continue 
          </button>
        </form>
      ) : (
        <>
          <div className="segmented">
            <button
              disabled={busy}
              aria-pressed={mode === "camera"}
              onClick={() => {
                setMode("camera");
                setInfo("");
              }}
            >
              <Camera />
              Camera
            </button>
            <button
              disabled={busy}
              aria-pressed={mode === "type"}
              onClick={() => {
                setMode("type");
                setInfo("");
              }}
            >
              <Keyboard />
              Type ISBN
            </button>
          </div>
          {mode === "camera" ? (
            <>
              {!androidReader && <div className={"camera-view " + (live ? "live" : "")}
                onClick={e => {
                  if (!tapFocus || !video.current) return;
                  clearTimeout(refocus.current);
                  void focusAt(video.current, e.clientX, e.clientY).then(track => {
                    if (track?.readyState === "live") refocus.current = setTimeout(() => {
                      if (track.readyState === "live") void continuousFocus(track);
                    }, 2400);
                  });
                }}>
                <video ref={video} aria-label="Barcode camera preview" muted playsInline autoPlay />
                <div className="target">
                  <ScanBarcode size={52} />
                </div>
              </div>}
              {live && tapFocus && <p className="camera-hint">Tap the barcode to focus.</p>}
              <div className="button-row">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => upload.current?.click()}
                >
                  <ImagePlus />
                  Barcode photo
                </button>
                {!live && (
                  <button
                    className="quiet"
                    disabled={busy}
                    onClick={() => setCamera((v) => v + 1)}
                  >
                    <RefreshCw />
                    Retry camera
                  </button>
                )}
              </div>
              <input
                ref={upload}
                hidden
                type="file"
                accept="image/*"
                onChange={(e) => void photo(e.target.files?.[0])}
              />
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void resolve(isbnText);
              }}
            >
              <label>
                ISBN
                <input
                  autoFocus
                  autoComplete="off"
                  maxLength={32}
                  placeholder="978-0-593-65288-6"
                  value={isbnText}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy}>
                Find book 
              </button>
            </form>
          )}
          {busy && (
            <p className="notice" role="status">
              <LoaderCircle className="spin" /> Looking up {isbnText}…
            </p>
          )}
          {info && (
            <p className="notice" role="status">
              {info}
            </p>
          )}
        </>
      )}
    </>
  );
}
