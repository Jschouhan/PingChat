import { useState } from "react";

import {
  Ban,
  Check,
  CheckCheck,
  Copy,
  Download,
  FileIcon,
  Forward,
  Pencil,
  Reply,
  SmilePlus,
  Trash2,
  Languages,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { formatBytes, formatMessageTime, senderColorClass, typePreview } from "@/lib/chat-utils";
import { getSignedUrl, useSignedUrl } from "@/lib/media";
import { translationLanguages, type TranslationLanguage } from "@/lib/translation-preference";
import { supabase } from "@/integrations/supabase/client";
import type { Attachment, ChatMessage, Reaction } from "@/lib/types";
import { cn } from "@/lib/utils";

const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

interface MessageBubbleProps {
  message: ChatMessage;
  mine: boolean;
  isGroup: boolean;
  myId: string;
  /** Number of chat members other than me — drives tick states. */
  otherMembers: number;
  targetLanguage: TranslationLanguage;
  onReply: (m: ChatMessage) => void;
  onForward: (m: ChatMessage) => void;
  onEdit: (m: ChatMessage) => void;
  onDelete: (m: ChatMessage) => void;
  onReact: (m: ChatMessage, emoji: string) => void;
  onJumpTo: (messageId: string) => void;
}

function AttachmentView({
  attachment,
  onImageClick,
}: {
  attachment: Attachment;
  onImageClick: (a: Attachment) => void;
}) {
  const url = useSignedUrl("chat-media", attachment.file_path);
  const mime = attachment.mime_type ?? "";

  if (mime.startsWith("image/")) {
    return (
      <button
        type="button"
        onClick={() => url && onImageClick(attachment)}
        className="block overflow-hidden rounded-lg"
        aria-label={`View image ${attachment.file_name}`}
      >
        {url ? (
          <img
            src={url}
            alt={attachment.file_name}
            loading="lazy"
            className="max-h-72 max-w-full rounded-lg object-cover"
          />
        ) : (
          <div className="flex h-40 w-64 animate-pulse items-center justify-center rounded-lg bg-muted" />
        )}
      </button>
    );
  }
  if (mime.startsWith("video/") && url) {
    return (
      <video src={url} controls preload="metadata" className="max-h-72 max-w-full rounded-lg" />
    );
  }
  if (mime.startsWith("audio/") && url) {
    return <audio src={url} controls preload="metadata" className="w-64 max-w-full" />;
  }
  return (
    <a
      href={url ?? "#"}
      target="_blank"
      rel="noreferrer"
      className="flex w-64 max-w-full items-center gap-3 rounded-lg bg-background/40 p-3 transition-colors hover:bg-background/60"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15">
        <FileIcon className="h-5 w-5 text-primary" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{attachment.file_name}</span>
        <span className="text-xs opacity-70">{formatBytes(attachment.file_size)}</span>
      </span>
      <Download className="h-4 w-4 shrink-0 opacity-60" />
    </a>
  );
}

function ReactionChips({
  reactions,
  myId,
  onToggle,
}: {
  reactions: Reaction[];
  myId: string;
  onToggle: (emoji: string) => void;
}) {
  const grouped = new Map<string, { count: number; mine: boolean }>();
  for (const r of reactions) {
    const g = grouped.get(r.emoji) ?? { count: 0, mine: false };
    g.count += 1;
    if (r.user_id === myId) g.mine = true;
    grouped.set(r.emoji, g);
  }
  if (grouped.size === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {[...grouped.entries()].map(([emoji, g]) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onToggle(emoji)}
          className={cn(
            "flex items-center gap-1 rounded-full border px-2 py-0.5 text-sm shadow-sm transition-transform hover:scale-105",
            g.mine ? "border-primary/50 bg-primary/15" : "border-border bg-card",
          )}
          aria-label={`React ${emoji}`}
        >
          <span>{emoji}</span>
          <span className="text-xs text-muted-foreground">{g.count}</span>
        </button>
      ))}
    </div>
  );
}

/** A single chat bubble with media, replies, reactions, ticks and actions. */
export function MessageBubble({
  message,
  mine,
  isGroup,
  myId,
  otherMembers,
  targetLanguage,
  onReply,
  onForward,
  onEdit,
  onDelete,
  onReact,
  onJumpTo,
}: MessageBubbleProps) {
  const [lightbox, setLightbox] = useState<Attachment | null>(null);
  const [translationOpen, setTranslationOpen] = useState(false);
  const [translation, setTranslation] = useState("");
  const [translationLanguage, setTranslationLanguage] = useState("");
  const [translationError, setTranslationError] = useState("");
  const [translating, setTranslating] = useState(false);
  const lightboxUrl = useSignedUrl("chat-media", lightbox?.file_path);
  const deleted = !!message.deleted_at;

  async function translateMessage() {
    if (translation && translationLanguage === targetLanguage) {
      setTranslationOpen(true);
      return;
    }
    setTranslationOpen(true);
    setTranslating(true);
    setTranslationError("");
    if (translationLanguage !== targetLanguage) setTranslation("");
    try {
      const { data, error } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (error || !token) throw new Error("Sign in again to translate messages.");
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ text: message.content, targetLanguage }),
      });
      const result = (await response.json()) as { translation?: string; error?: string };
      if (!response.ok || !result.translation) {
        if (result.error === "translation_not_configured") {
          throw new Error(
            "Translation isn’t set up yet. Configure LIBRETRANSLATE_URL on the server.",
          );
        }
        if (result.error === "language_unsupported" || result.error === "language_pair_unsupported")
          throw new Error(
            "This language pair is not available in the installed Argos models. Try English, Hindi, Bengali, or Urdu.",
          );
        if (result.error === "translation_unavailable")
          throw new Error(
            "The self-hosted translation service is unreachable. Check that LibreTranslate is running.",
          );
        if (response.status === 401)
          throw new Error("Your session expired. Sign in again and retry.");
        if (result.error === "invalid_request")
          throw new Error("This message can’t be translated (it may be too long or unsupported).");
        throw new Error("Translation failed. Please try again.");
      }
      const decodedTranslation = document.createElement("textarea");
      decodedTranslation.innerHTML = result.translation;
      setTranslation(decodedTranslation.value);
      setTranslationLanguage(targetLanguage);
    } catch (error) {
      setTranslationError(
        error instanceof Error ? error.message : "Translation failed. Please try again.",
      );
    } finally {
      setTranslating(false);
    }
  }

  const receipts = message.receipts ?? [];
  const readCount = receipts.filter((r) => r.status === "read").length;
  const tickState =
    otherMembers > 0 && readCount >= otherMembers
      ? "read"
      : receipts.length > 0
        ? "delivered"
        : "sent";

  const bubble = (
    <div
      id={`msg-${message.id}`}
      className={cn("flex w-full", mine ? "justify-end" : "justify-start")}
    >
      <div
        className={cn(
          "max-w-[90%] sm:max-w-[80%] md:max-w-[65%] xl:max-w-[60%]",
          mine && "items-end",
        )}
      >
        <div
          className={cn(
            "message-bubble animate-message-in rounded-2xl px-3 py-2 shadow-sm",
            mine
              ? "rounded-br-md bg-bubble-out text-bubble-out-foreground"
              : "rounded-bl-md bg-bubble-in text-bubble-in-foreground",
            message.attachments.length > 0 && message.type !== "file" && "p-1.5",
          )}
        >
          {isGroup && !mine && !deleted ? (
            <p
              className={cn(
                "mb-0.5 px-1.5 pt-0.5 text-xs font-semibold",
                senderColorClass(message.sender_id),
              )}
            >
              {message.sender?.display_name ?? "Unknown"}
            </p>
          ) : null}

          {message.forwarded_from_id && !deleted ? (
            <p className="flex items-center gap-1 px-1.5 text-xs italic opacity-70">
              <Forward className="h-3 w-3" /> Forwarded
            </p>
          ) : null}

          {message.reply_to && !deleted ? (
            <button
              type="button"
              onClick={() => message.reply_to && onJumpTo(message.reply_to.id)}
              className="mb-1 block w-full rounded-lg border-l-4 border-primary bg-background/40 px-2.5 py-1.5 text-left"
            >
              <span className="block text-xs font-semibold text-primary">
                {message.reply_to.sender?.display_name ?? "Message"}
              </span>
              <span className="block truncate text-sm opacity-80">
                {message.reply_to.deleted_at
                  ? "This message was deleted"
                  : message.reply_to.type !== "text"
                    ? typePreview(message.reply_to.type)
                    : message.reply_to.content}
              </span>
            </button>
          ) : null}

          {deleted ? (
            <p className="flex items-center gap-1.5 px-1.5 text-sm italic opacity-70">
              <Ban className="h-3.5 w-3.5" /> This message was deleted
            </p>
          ) : (
            <>
              {message.attachments.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {message.attachments.map((a) => (
                    <AttachmentView key={a.id} attachment={a} onImageClick={setLightbox} />
                  ))}
                </div>
              ) : null}
              {message.content ? (
                <p
                  className={cn(
                    "px-1.5 text-[15px] leading-relaxed break-words whitespace-pre-wrap",
                    message.attachments.length > 0 && "pt-1",
                  )}
                >
                  {message.content}
                </p>
              ) : null}
              {message.content && translationOpen ? (
                <div className="mx-1.5 mt-2 rounded-xl border border-border/70 bg-background/50 p-2.5 text-foreground">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-primary">
                      {translationLanguage
                        ? `Translated to ${translationLanguages.find((item) => item.code === translationLanguage)?.english ?? translationLanguage}`
                        : "Translation"}
                    </p>
                    {translation ? (
                      <button
                        type="button"
                        onClick={() => setTranslationOpen(false)}
                        className="text-xs text-muted-foreground underline"
                      >
                        Hide translation
                      </button>
                    ) : null}
                  </div>
                  {translating ? (
                    <p
                      role="status"
                      className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"
                    >
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />
                      Translating message…
                    </p>
                  ) : null}
                  {translationError ? (
                    <div role="alert" className="mt-2">
                      <p className="text-sm text-destructive">{translationError}</p>
                      <button
                        type="button"
                        onClick={() => void translateMessage()}
                        className="mt-2 rounded-md border px-2.5 py-1.5 text-xs"
                      >
                        Retry
                      </button>
                    </div>
                  ) : null}
                  {translation && !translating ? (
                    <>
                      <p className="mt-2 whitespace-pre-wrap text-sm">{translation}</p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void navigator.clipboard
                              .writeText(translation)
                              .then(() => toast.success("Translation copied"))
                          }
                          className="rounded-md border px-2.5 py-1.5 text-xs"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!window.speechSynthesis) {
                              toast.error("Text-to-speech isn’t available in this browser");
                              return;
                            }
                            window.speechSynthesis.cancel();
                            const utterance = new SpeechSynthesisUtterance(translation);
                            utterance.lang = translationLanguage;
                            window.speechSynthesis.speak(utterance);
                          }}
                          className="flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs"
                        >
                          <Volume2 className="h-3.5 w-3.5" /> Play
                        </button>
                      </div>
                    </>
                  ) : null}
                </div>
              ) : null}
            </>
          )}

          <div className="flex items-center justify-end gap-1 pr-1 pl-6">
            {message.edited_at && !deleted ? (
              <span className="text-[11px] italic opacity-60">edited</span>
            ) : null}
            <span className="text-[11px] opacity-60">{formatMessageTime(message.created_at)}</span>
            {mine && !deleted ? (
              tickState === "read" ? (
                <CheckCheck className="h-3.5 w-3.5 text-tick-read" />
              ) : tickState === "delivered" ? (
                <CheckCheck className="h-3.5 w-3.5 opacity-60" />
              ) : (
                <Check className="h-3.5 w-3.5 opacity-60" />
              )
            ) : null}
          </div>
        </div>

        {!deleted ? (
          <ReactionChips
            reactions={message.reactions ?? []}
            myId={myId}
            onToggle={(emoji) => onReact(message, emoji)}
          />
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>{bubble}</ContextMenuTrigger>
        <ContextMenuContent className="w-48">
          {!deleted ? (
            <>
              <ContextMenuSub>
                <ContextMenuSubTrigger>
                  <SmilePlus className="mr-2 h-4 w-4" /> React
                </ContextMenuSubTrigger>
                <ContextMenuSubContent className="flex w-auto gap-1 p-2">
                  {QUICK_EMOJIS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => onReact(message, e)}
                      className="rounded-lg p-1.5 text-xl transition-transform hover:scale-125 hover:bg-accent"
                    >
                      {e}
                    </button>
                  ))}
                </ContextMenuSubContent>
              </ContextMenuSub>
              <ContextMenuItem onSelect={() => onReply(message)}>
                <Reply className="mr-2 h-4 w-4" /> Reply
              </ContextMenuItem>
              {message.type === "text" ? (
                <ContextMenuItem onSelect={() => void translateMessage()}>
                  <Languages className="mr-2 h-4 w-4" /> Translate message
                </ContextMenuItem>
              ) : null}
              {message.type === "text" ? (
                <ContextMenuItem
                  onSelect={() => {
                    void navigator.clipboard.writeText(message.content);
                    toast.success("Copied to clipboard");
                  }}
                >
                  <Copy className="mr-2 h-4 w-4" /> Copy
                </ContextMenuItem>
              ) : null}
              <ContextMenuItem onSelect={() => onForward(message)}>
                <Forward className="mr-2 h-4 w-4" /> Forward
              </ContextMenuItem>
            </>
          ) : null}
          {mine && !deleted && message.type === "text" ? (
            <ContextMenuItem onSelect={() => onEdit(message)}>
              <Pencil className="mr-2 h-4 w-4" /> Edit
            </ContextMenuItem>
          ) : null}
          {mine && !deleted ? (
            <>
              <ContextMenuSeparator />
              <ContextMenuItem
                onSelect={() => onDelete(message)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" /> Delete
              </ContextMenuItem>
            </>
          ) : null}
        </ContextMenuContent>
      </ContextMenu>

      <Dialog open={!!lightbox} onOpenChange={(v) => !v && setLightbox(null)}>
        <DialogContent className="max-w-3xl border-none bg-transparent p-0 shadow-none">
          {lightboxUrl ? (
            <img
              src={lightboxUrl}
              alt={lightbox?.file_name ?? "Image preview"}
              className="max-h-[80vh] w-full rounded-lg object-contain"
            />
          ) : null}
          {lightbox ? (
            <div className="mt-2 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  lightbox &&
                  void getSignedUrl("chat-media", lightbox.file_path).then(
                    (u) => u && window.open(u, "_blank"),
                  )
                }
                className="flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-medium shadow-lg"
              >
                <Download className="h-4 w-4" /> Download
              </button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
