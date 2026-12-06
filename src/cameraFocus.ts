type FocusCapabilities = {
  focusMode?: string[];
  pointsOfInterest?: unknown;
};

function capabilities(track: MediaStreamTrack): FocusCapabilities {
  return (track.getCapabilities?.() ?? {}) as FocusCapabilities;
}

export async function continuousFocus(track: MediaStreamTrack) {
  const caps = capabilities(track);
  if (caps.focusMode?.includes("continuous")) {
    await track.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});
  }
  return !!(caps.pointsOfInterest || caps.focusMode?.includes("single-shot"));
}

export async function focusAt(video: HTMLVideoElement, clientX: number, clientY: number) {
  const track = (video.srcObject as MediaStream | null)?.getVideoTracks()[0];
  if (!track || !video.videoWidth || track.readyState !== "live") return;
  const caps = capabilities(track);
  const rect = video.getBoundingClientRect();
  // object-fit: cover crops the sensor image. Uncrop the tap before sending the metering point.
  const scale = Math.max(rect.width / video.videoWidth, rect.height / video.videoHeight);
  const width = video.videoWidth * scale, height = video.videoHeight * scale;
  const request: { pointsOfInterest?: {x: number; y: number}[]; focusMode?: string } = {};
  if (caps.pointsOfInterest) request.pointsOfInterest = [{
    x: (clientX - rect.left + (width - rect.width) / 2) / width,
    y: (clientY - rect.top + (height - rect.height) / 2) / height,
  }];
  if (caps.focusMode?.includes("single-shot")) request.focusMode = "single-shot";
  if (!Object.keys(request).length) return;
  await track.applyConstraints({ advanced: [request as MediaTrackConstraintSet] }).catch(() => {});
  return track;
}
