import { renderScreen } from "./screenHost";
import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { enhancePage } from "./core";

export function pageJpeg(source: CanvasImageSource, width: number, height: number, paper = false) {
  const scale = Math.min(1, 1800 / Math.max(width, height)),
    canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: paper })!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (paper) {
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    enhancePage(image);
    ctx.putImageData(image, 0, 0);
  }
  return canvas.toDataURL("image/jpeg", 0.85);
}
export function PageCapture({ attach, cancel }: { attach: (photo: string) => void; cancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false),
    [paper, setPaper] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    let closed = false,
      stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    panel.current?.scrollIntoView({ block: "nearest" });
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
        });
        if (closed) {
          stop();
          return;
        }
        video.current!.srcObject = stream;
        await video.current!.play();
        if (!closed) setReady(true);
      } catch {
        stop();
        if (!closed) setError("Camera unavailable. Allow camera access, or attach an existing photo.");
      }
    }
    void start();
    return () => {
      closed = true;
      stop();
    };
  }, []);
  return renderScreen("page_capture", {
    panel,
    video,
    bookPageCameraPreviewClassName: paper ? "paper" : "",
    ifError: error
      ? [true, { error }]
      : [
          false,
          {
            rowsTrueFalse: [true, false].map((v) => ({
              buttonKey: String(v),
              buttonAriaPressed: paper === v,
              buttonOnClick: () => setPaper(v),
              buttonText: v ? "Paper" : "Color",
            })),
            primaryDisabled: !ready,
            primaryOnClick: () => {
              const v = video.current;
              if (v?.videoWidth) {
                try {
                  attach(pageJpeg(v, v.videoWidth, v.videoHeight, paper));
                } catch {
                  setError("The frame could not be captured. Try again.");
                }
              }
            },
            camera: Camera,
          },
        ],
    cancel,
  });
}
