import { useCallback, useEffect, useRef, useState } from "react";

import {
  attachCameraStream,
  detachCameraStream,
  prewarmCameraStream,
} from "../lib/camera-session-manager";
import { DEFAULT_IMAGE_COMPRESSION_OPTIONS } from "../lib/compress-image-for-upload";

const CAPTURE_MIME_TYPE = "image/jpeg";
const CAPTURE_QUALITY = 0.92;

type UseCameraStreamResult = {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  isReady: boolean;
  hasError: boolean;
  startStream: () => Promise<void>;
  captureFrame: () => Promise<Blob | null> | null;
};

export { prewarmCameraStream };

export function useCameraStream(sessionId: string): UseCameraStreamResult {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [hasError, setHasError] = useState(false);
  const isMountedRef = useRef(true);

  const startStream = useCallback(async () => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    try {
      setHasError(false);
      await attachCameraStream(video, sessionId);

      if (videoRef.current !== video) {
        detachCameraStream(video);
        return;
      }

      if (isMountedRef.current) {
        setIsReady(true);
      }
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }

      setHasError(true);
      setIsReady(false);
      console.error('[useCameraStream] Failed to start stream.', error);
    }
  }, [sessionId]);

  // Returns null synchronously when no frame can be taken. Otherwise the frame
  // is already frozen (drawn) when this returns, and the promise only covers
  // the encode — so callers can give tap feedback immediately.
  //
  // Encode as JPEG at the upload size: a lossless PNG of the full-resolution
  // frame took seconds on phones (iOS especially), and during that gap the tap
  // looked dead and the editor opened late — even after the camera had been
  // closed. The upload pipeline re-encodes to its own format anyway.
  const captureFrame = useCallback((): Promise<Blob | null> | null => {
    const video = videoRef.current;
    if (!video || !isReady || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }

    const sourceSize = Math.min(video.videoWidth, video.videoHeight);
    const sourceX = Math.floor((video.videoWidth - sourceSize) / 2);
    const sourceY = Math.floor((video.videoHeight - sourceSize) / 2);
    const outputSize = Math.min(
      sourceSize,
      DEFAULT_IMAGE_COMPRESSION_OPTIONS.maxWidthPx,
      DEFAULT_IMAGE_COMPRESSION_OPTIONS.maxHeightPx,
    );

    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;

    const context = canvas.getContext('2d');
    if (!context) {
      return null;
    }

    context.drawImage(
      video,
      sourceX,
      sourceY,
      sourceSize,
      sourceSize,
      0,
      0,
      outputSize,
      outputSize,
    );

    return new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), CAPTURE_MIME_TYPE, CAPTURE_QUALITY);
    });
  }, [isReady]);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      detachCameraStream(videoRef.current);
    };
  }, []);

  return { videoRef, isReady, hasError, startStream, captureFrame };
}
