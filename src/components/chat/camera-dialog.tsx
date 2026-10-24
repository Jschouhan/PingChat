import { useCallback, useEffect, useRef, useState } from "react";

import { Camera, RefreshCw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

interface CameraDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCapture: (file: File) => void;
  /** Called when the live camera can't be used, so a file input can take over. */
  onUnavailable?: () => void;
}

/**
 * In-app camera: opens the live device camera instead of the file picker.
 * Falls back to the caller's file input when getUserMedia is unavailable.
 */
export function CameraDialog({ open, onOpenChange, onCapture, onUnavailable }: CameraDialogProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("environment");
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setReady(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stop();
      return;
    }
    let cancelled = false;

    async function start() {
      setError(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        onUnavailable?.();
        onOpenChange(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setReady(true);
      } catch (err) {
        const name = (err as DOMException)?.name;
        if (name === "NotAllowedError" || name === "SecurityError") {
          setError(
            "Camera access is blocked. Allow camera permission for this site, then try again.",
          );
        } else if (name === "NotFoundError" || name === "OverconstrainedError") {
          setError("No camera was found on this device.");
        } else {
          setError("The camera could not be started on this device.");
        }
      }
    }

    void start();
    return () => {
      cancelled = true;
      stop();
    };
  }, [open, facing, onOpenChange, onUnavailable, stop]);

  function shoot() {
    const video = videoRef.current;
    if (!video || !ready) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" }));
        onOpenChange(false);
      },
      "image/jpeg",
      0.92,
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg overflow-hidden p-0">
        <DialogTitle className="sr-only">Take a photo</DialogTitle>
        <div className="relative aspect-[3/4] w-full bg-black sm:aspect-video">
          <video ref={videoRef} playsInline muted className="size-full object-cover" />
          {error ? (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-primary-foreground">
              {error}
            </div>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close camera"
            className="absolute left-3 top-3 rounded-full bg-black/40 text-primary-foreground hover:bg-black/60"
            onClick={() => onOpenChange(false)}
          >
            <X className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Switch camera"
            className="absolute right-3 top-3 rounded-full bg-black/40 text-primary-foreground hover:bg-black/60"
            onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
          >
            <RefreshCw className="h-5 w-5" />
          </Button>
          <div className="absolute inset-x-0 bottom-0 flex justify-center p-6">
            <button
              type="button"
              aria-label="Capture photo"
              disabled={!ready}
              onClick={shoot}
              className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white/80 bg-white/20 backdrop-blur transition active:scale-95 disabled:opacity-40"
            >
              <Camera className="h-6 w-6 text-primary-foreground" />
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
