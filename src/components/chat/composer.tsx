import { Suspense, lazy, useEffect, useRef, useState } from "react";

import { Camera, Check, Loader2, Mic, Paperclip, Send, Smile, Trash2, X } from "lucide-react";

import { CameraDialog } from "@/components/chat/camera-dialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { typePreview } from "@/lib/chat-utils";
import { useTheme } from "@/lib/theme";
import type { ChatMessage } from "@/lib/types";

// Emoji picker is heavy — load it on first open.
const EmojiPicker = lazy(() => import("emoji-picker-react"));

interface ComposerProps {
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
  editing: ChatMessage | null;
  onCancelEdit: () => void;
  sending: boolean;
  onSend: (text: string, files: File[]) => void;
  onTyping: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Message composer: emoji, camera, voice notes, attachments, reply/edit. */
export function Composer({
  replyTo,
  onCancelReply,
  editing,
  onCancelEdit,
  sending,
  onSend,
  onTyping,
}: ComposerProps) {
  const { theme } = useTheme();
  const [text, setText] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const [editSeed, setEditSeed] = useState<string | null>(null);

  // Pre-fill the composer when an edit starts (seeded once per message).
  if (editing && editSeed !== editing.id) {
    setEditSeed(editing.id);
    setText(editing.content);
  }
  if (!editing && editSeed) {
    setEditSeed(null);
    setText("");
  }

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setElapsed((v) => v + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  function autoGrow() {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }

  function submit() {
    const value = text.trim();
    if ((!value && !editing) || sending) return;
    onSend(value, []);
    setText("");
    requestAnimationFrame(autoGrow);
  }

  function pickFiles(files: FileList | null, input?: HTMLInputElement | null) {
    if (!files || files.length === 0) return;
    onSend(text.trim(), Array.from(files).slice(0, 10));
    setText("");
    if (input) input.value = "";
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      cancelledRef.current = false;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        setElapsed(0);
        if (cancelledRef.current) return;
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size < 1000) return;
        const file = new File([blob], `voice-${Date.now()}.webm`, {
          type: blob.type,
        });
        onSend("", [file]);
      };
      recorder.start();
      recorderRef.current = recorder;
      setElapsed(0);
      setRecording(true);
    } catch {
      setRecording(false);
    }
  }

  function stopRecording(cancel: boolean) {
    cancelledRef.current = cancel;
    recorderRef.current?.stop();
    recorderRef.current = null;
  }

  const enterToSend = () =>
    typeof window === "undefined" || localStorage.getItem("ping:enter-to-send") !== "off";

  return (
    <div className="border-t bg-panel px-2.5 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:px-3 md:px-5">
      {replyTo ? (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-4 border-primary bg-card px-3 py-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-primary">
              Reply to {replyTo.sender?.display_name ?? "message"}
            </p>
            <p className="truncate text-sm text-muted-foreground">
              {replyTo.type !== "text" ? typePreview(replyTo.type) : replyTo.content}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancel reply"
            className="rounded-full p-1 hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}
      {editing ? (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-4 border-primary bg-card px-3 py-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-primary">Edit message</p>
            <p className="truncate text-sm text-muted-foreground">{editing.content}</p>
          </div>
          <button
            type="button"
            onClick={onCancelEdit}
            aria-label="Cancel edit"
            className="rounded-full p-1 hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {recording ? (
        <div className="flex items-center gap-3 rounded-xl bg-card px-4 py-3">
          <span className="h-3 w-3 animate-pulse rounded-full bg-destructive" />
          <span className="text-sm font-medium tabular-nums">
            Recording {formatDuration(elapsed)}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-xl text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              aria-label="Cancel recording"
              onClick={() => stopRecording(true)}
            >
              <Trash2 className="h-5 w-5 text-destructive" />
            </Button>
            <Button
              size="icon"
              variant="brand"
              className="h-[42px] w-[42px] rounded-[1.1rem] rounded-br-md"
              aria-label="Send voice message"
              onClick={() => stopRecording(false)}
            >
              <Send className="h-5 w-5" />
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-end gap-1 sm:gap-1.5">
          <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 rounded-xl text-muted-foreground hover:bg-primary/10 hover:text-primary"
                aria-label="Emoji picker"
              >
                <Smile className="h-5 w-5" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              side="top"
              align="start"
              className="w-auto border-none bg-transparent p-0 shadow-none"
            >
              {emojiOpen ? (
                <Suspense fallback={<Skeleton className="h-[380px] w-[330px] rounded-xl" />}>
                  <EmojiPicker
                    onEmojiClick={(data: { emoji: string }) => setText((t) => t + data.emoji)}
                    theme={theme as never}
                    height={380}
                    width={330}
                    lazyLoadEmojis
                    searchPlaceHolder="Search emoji"
                    previewConfig={{ showPreview: false }}
                  />
                </Suspense>
              ) : null}
            </PopoverContent>
          </Popover>

          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 rounded-xl text-muted-foreground hover:bg-primary/10 hover:text-primary"
            aria-label="Attach files"
            onClick={() => fileRef.current?.click()}
            disabled={sending || !!editing}
          >
            <Paperclip className="h-5 w-5" />
          </Button>
          <input
            ref={fileRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => pickFiles(e.target.files, e.target)}
          />

          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 rounded-xl text-muted-foreground hover:bg-primary/10 hover:text-primary"
            aria-label="Take a photo"
            onClick={() => setCameraOpen(true)}
            disabled={sending || !!editing}
          >
            <Camera className="h-5 w-5" />
          </Button>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*,video/*"
            capture="environment"
            className="hidden"
            onChange={(e) => pickFiles(e.target.files, e.target)}
          />
          <CameraDialog
            open={cameraOpen}
            onOpenChange={setCameraOpen}
            onCapture={(file) => {
              onSend(text.trim(), [file]);
              setText("");
            }}
            onUnavailable={() => cameraRef.current?.click()}
          />

          <textarea
            ref={areaRef}
            value={text}
            rows={1}
            placeholder={editing ? "Edit your message…" : "Type a message"}
            aria-label="Message"
            className="max-h-[140px] min-h-[42px] flex-1 resize-none rounded-xl border bg-card px-3.5 py-2.5 text-[15px] leading-5 outline-none placeholder:text-muted-foreground focus:border-primary/60 sm:px-4"
            onChange={(e) => {
              setText(e.target.value);
              autoGrow();
              onTyping();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && enterToSend()) {
                e.preventDefault();
                submit();
              }
            }}
          />

          {text.trim() || editing ? (
            <Button
              size="icon"
              variant="brand"
              className="h-[42px] w-[42px] shrink-0 rounded-[1.1rem] rounded-br-md"
              onClick={submit}
              disabled={sending}
              aria-label={editing ? "Save edit" : "Send message"}
            >
              {sending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : editing ? (
                <Check className="h-5 w-5" />
              ) : (
                <Send className="h-5 w-5" />
              )}
            </Button>
          ) : (
            <Button
              size="icon"
              variant="brand"
              className="h-[42px] w-[42px] shrink-0 rounded-[1.1rem] rounded-br-md"
              onClick={() => void startRecording()}
              disabled={sending}
              aria-label="Record voice message"
            >
              {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mic className="h-5 w-5" />}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
