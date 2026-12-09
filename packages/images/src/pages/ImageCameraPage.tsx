import { ImagePlus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useCameraStream } from "../hooks/use-camera-stream";
import { preloadImageEditorSurface } from "../surfaces";
import type { ImageCameraSurfaceProps } from "../controllers/use-entity-images.controller";
import { useSurfaceHeader } from "@beyo/hooks";
import { useSurfaceProps } from "@beyo/hooks";

export function ImageCameraPage(): React.JSX.Element {
  const {
    onCapture,
    cameraSessionId: rawCameraSessionId,
    captureFlow,
    onEditCapturedImage,
    onCloseCamera,
  } = useSurfaceProps<ImageCameraSurfaceProps>();
  const cameraSessionId = rawCameraSessionId ?? "missing-image-camera-session";
  const header = useSurfaceHeader();
  const { videoRef, isReady, hasError, startStream, captureFrame } =
    useCameraStream(cameraSessionId);
  const [isFlashing, setIsFlashing] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSelecting, setIsSelecting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const flashTimeoutRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    header?.setTitle("");
    header?.setHeaderHidden(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void startStream();
  }, [startStream]);

  useEffect(() => {
    if (captureFlow === "camera-to-editor") {
      void preloadImageEditorSurface();
    }
  }, [captureFlow]);

  useEffect(
    () => () => {
      if (flashTimeoutRef.current !== null) {
        window.clearTimeout(flashTimeoutRef.current);
      }
      onCloseCamera?.();
    },
    [onCloseCamera],
  );

  const triggerFlash = useCallback(() => {
    if (flashTimeoutRef.current !== null) {
      window.clearTimeout(flashTimeoutRef.current);
    }

    setIsFlashing(true);
    flashTimeoutRef.current = window.setTimeout(() => {
      setIsFlashing(false);
      flashTimeoutRef.current = null;
    }, 300);
  }, []);

  const handleCapture = useCallback(async () => {
    if (!onCapture || isCapturing) {
      return;
    }

    const pendingBlob = captureFrame();
    if (!pendingBlob) {
      return;
    }

    // The frame is frozen at this point — acknowledge the tap now, not after
    // the encode.
    triggerFlash();
    navigator.vibrate?.(10);
    setIsCapturing(true);

    try {
      const blob = await pendingBlob;

      // The camera was closed while the frame encoded: drop the capture
      // instead of opening the editor over whatever is on screen now.
      if (!blob || !isMountedRef.current) {
        return;
      }

      const capturedImage = onCapture(blob);

      if (captureFlow === "camera-to-editor") {
        onEditCapturedImage?.(capturedImage);
      }
    } finally {
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }
  }, [
    captureFlow,
    captureFrame,
    isCapturing,
    onCapture,
    onEditCapturedImage,
    triggerFlash,
  ]);

  const handleChooseFromDevice = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";

      if (
        !file ||
        !onCapture ||
        isCapturing ||
        isSelecting ||
        !file.type.startsWith("image/")
      ) {
        return;
      }

      setIsSelecting(true);

      try {
        const capturedImage = onCapture(file);

        if (captureFlow === "camera-to-editor") {
          onEditCapturedImage?.(capturedImage);
        }
      } finally {
        setIsSelecting(false);
      }
    },
    [captureFlow, isCapturing, isSelecting, onCapture, onEditCapturedImage],
  );

  const handleClose = useCallback(() => {
    header?.requestClose();
  }, [header]);

  if (hasError) {
    return (
      <div
        className="flex min-h-full flex-col items-center justify-center bg-black px-6 text-center text-white"
        data-testid="image-camera-error"
      >
        <p className="text-sm text-white/80">Camera unavailable.</p>
        <button
          type="button"
          className="mt-4 rounded-full border border-white/30 px-4 py-2 text-sm text-white"
          data-testid="camera-error-close"
          onClick={handleClose}
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div
      className="relative flex min-h-full flex-col bg-black"
      data-testid="image-camera-page"
    >
      <div className="flex flex-1 items-center justify-center overflow-hidden">
        {/* Square viewport — exactly matches captureFrame's center crop of the raw stream */}
        <div className="relative aspect-square w-full overflow-hidden">
          <video
            ref={videoRef}
            autoPlay
            className="h-full w-full object-cover"
            data-testid="camera-video-preview"
            muted
            playsInline
          />

          {isFlashing ? (
            <div
              className="pointer-events-none absolute inset-0 animate-camera-flash bg-white"
              data-testid="camera-flash-overlay"
            />
          ) : null}
        </div>
      </div>

      <input
        ref={fileInputRef}
        accept="image/*"
        className="sr-only"
        data-testid="camera-file-input"
        onChange={(event) => {
          void handleFileSelected(event);
        }}
        type="file"
      />

      <div
        className="flex items-center justify-between gap-4 px-5 pb-[calc(var(--safe-bottom)+1rem)] pt-4"
        data-testid="camera-controls"
      >
        <button
          type="button"
          aria-label="Select image from device"
          className="flex size-14 items-center justify-center overflow-hidden rounded-2xl border border-white/30 bg-white/10 disabled:opacity-60"
          data-testid="camera-select-image-button"
          disabled={isSelecting}
          onClick={handleChooseFromDevice}
        >
          <ImagePlus aria-hidden="true" className="size-5 text-white/70" />
        </button>

        <button
          type="button"
          aria-label="Take photo"
          className="flex size-20 items-center justify-center rounded-full border-4 border-white bg-white/20 transition-transform duration-75 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
          data-testid="camera-capture-button"
          disabled={!isReady || isCapturing}
          onClick={() => {
            void handleCapture();
          }}
        >
          <div className="size-14 rounded-full bg-white" />
        </button>

        <button
          type="button"
          aria-label="Close camera"
          className="flex size-14 items-center justify-center rounded-full bg-white/10 text-white transition-colors duration-150 hover:bg-white/15"
          data-testid="camera-close-button"
          onClick={handleClose}
        >
          <X className="size-6" />
        </button>
      </div>
    </div>
  );
}
