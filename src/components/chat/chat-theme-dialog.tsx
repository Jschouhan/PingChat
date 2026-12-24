import { useEffect, useMemo, useState, type CSSProperties } from "react";

import { Check, ImagePlus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { chatThemeCategories, chatThemePresets } from "@/lib/chat-themes";
import { useTheme } from "@/lib/theme";
import { supabase } from "@/integrations/supabase/client";
import { useSignedUrl } from "@/lib/media";

export interface ChatThemeSettings {
  theme: string;
  background_image_path: string | null;
  background_position_x: number;
  background_position_y: number;
  background_zoom: number;
  background_fit: "cover" | "contain";
  background_overlay_opacity: number;
}

type ThemePatch = Omit<ChatThemeSettings, "theme"> & { theme: string };

interface ChatThemeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  settings: Partial<ChatThemeSettings> | null | undefined;
  onSave: (patch: ThemePatch) => Promise<boolean>;
}

const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const maxImageBytes = 20 * 1024 * 1024;

async function optimizeBackground(file: File): Promise<File> {
  const image = new Image();
  const sourceUrl = URL.createObjectURL(file);
  try {
    image.src = sourceUrl;
    await image.decode();
    const scale = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
    if (scale === 1 && file.size <= 2 * 1024 * 1024) return file;

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.82),
    );
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.webp`, {
      type: "image/webp",
    });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export function ChatThemeDialog({
  open,
  onOpenChange,
  userId,
  settings,
  onSave,
}: ChatThemeDialogProps) {
  const [theme, setTheme] = useState("default");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [positionX, setPositionX] = useState(50);
  const [positionY, setPositionY] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const [overlayOpacity, setOverlayOpacity] = useState(0.3);
  const [saving, setSaving] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const storedImageUrl = useSignedUrl("chat-backgrounds", settings?.background_image_path);
  const { theme: colorMode } = useTheme();

  useEffect(() => {
    if (!open) return;
    setTheme(settings?.theme ?? "default");
    setImageFile(null);
    setRemoveImage(false);
    setPositionX(settings?.background_position_x ?? 50);
    setPositionY(settings?.background_position_y ?? 50);
    setZoom(settings?.background_zoom ?? 1);
    setFit(settings?.background_fit ?? "cover");
    setOverlayOpacity(settings?.background_overlay_opacity ?? 0.3);
  }, [open, settings]);

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const selectedPreset = chatThemePresets.find((preset) => preset.value === theme);
  const previewImage = removeImage ? null : (previewUrl ?? storedImageUrl);
  const previewStyle = useMemo<CSSProperties>(() => {
    const style: CSSProperties = {
      backgroundColor:
        selectedPreset?.[colorMode] ?? (colorMode === "dark" ? "#20211f" : "#f3ead7"),
      backgroundPosition: `${positionX}% ${positionY}%`,
      backgroundSize: zoom === 1 ? fit : `${zoom * 100}% auto`,
      backgroundRepeat: "no-repeat",
    };
    if (previewImage) {
      style.backgroundImage = `linear-gradient(rgba(15, 23, 42, ${overlayOpacity}), rgba(15, 23, 42, ${overlayOpacity})), url("${previewImage}")`;
    }
    return style;
  }, [colorMode, fit, overlayOpacity, positionX, positionY, previewImage, selectedPreset, zoom]);

  async function applyTheme() {
    if (saving) return;
    setSaving(true);
    let uploadedPath: string | null = null;
    const oldPath = settings?.background_image_path ?? null;
    try {
      if (imageFile) {
        const optimized = await optimizeBackground(imageFile);
        const extension =
          optimized.type === "image/webp" ? "webp" : optimized.type === "image/png" ? "png" : "jpg";
        uploadedPath = `${userId}/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage
          .from("chat-backgrounds")
          .upload(uploadedPath, optimized, {
            contentType: optimized.type,
            cacheControl: "3600",
          });
        if (error) throw error;
      }

      const path = uploadedPath ?? (removeImage ? null : oldPath);
      const saved = await onSave({
        theme,
        background_image_path: path,
        background_position_x: positionX,
        background_position_y: positionY,
        background_zoom: zoom,
        background_fit: fit,
        background_overlay_opacity: overlayOpacity,
      });
      if (!saved) {
        if (uploadedPath) {
          const { error } = await supabase.storage.from("chat-backgrounds").remove([uploadedPath]);
          if (error) console.error("Could not remove an unapplied chat background", error);
        }
        return;
      }

      if (oldPath && oldPath !== path) {
        const { error } = await supabase.storage.from("chat-backgrounds").remove([oldPath]);
        if (error) {
          toast.error("Theme saved, but the old background could not be removed", {
            description: error.message,
          });
        }
      }
      onOpenChange(false);
      toast.success("Chat theme updated");
    } catch (error) {
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage
          .from("chat-backgrounds")
          .remove([uploadedPath]);
        if (cleanupError)
          console.error("Could not clean up an incomplete background upload", cleanupError);
      }
      toast.error("Could not save this chat theme", {
        description:
          error instanceof Error ? error.message : "Check your connection and try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  function resetDraft() {
    setTheme("default");
    setImageFile(null);
    setRemoveImage(true);
    setPositionX(50);
    setPositionY(50);
    setZoom(1);
    setFit("cover");
    setOverlayOpacity(0.3);
  }

  function selectImage(file: File | undefined) {
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase();
    const extensionMimeType =
      extension === "png"
        ? "image/png"
        : extension === "webp"
          ? "image/webp"
          : extension === "jpg" || extension === "jpeg"
            ? "image/jpeg"
            : "";
    const mimeType = allowedTypes.has(file.type) ? file.type : extensionMimeType;
    if (!allowedTypes.has(mimeType)) {
      toast.error("Choose a JPG, PNG, or WebP image");
      return;
    }
    if (file.size > maxImageBytes) {
      toast.error("That image is too large", { description: "Choose an image under 20 MB." });
      return;
    }
    setImageFile(
      file.type === mimeType
        ? file
        : new File([file], file.name, { type: mimeType, lastModified: file.lastModified }),
    );
    setRemoveImage(false);
  }

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !saving && onOpenChange(nextOpen)}>
      <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Chat theme</DialogTitle>
          <DialogDescription>
            Customize this conversation only. Your choices are saved to your account.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(220px,0.7fr)]">
          <div className="space-y-4">
            {chatThemeCategories.map((category) => (
              <section key={category} aria-label={category}>
                <h3 className="mb-2 text-sm font-medium">{category}</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {chatThemePresets
                    .filter((preset) => preset.category === category)
                    .map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        aria-pressed={theme === preset.value}
                        onClick={() => setTheme(preset.value)}
                        className="flex min-h-11 items-center gap-2 rounded-lg border px-2 text-left text-xs transition aria-pressed:border-primary aria-pressed:ring-2 aria-pressed:ring-primary/30"
                      >
                        <span
                          className="h-7 w-7 shrink-0 rounded-full border"
                          style={{ backgroundColor: preset.light }}
                        />
                        <span className="min-w-0 flex-1 truncate">{preset.label}</span>
                        {theme === preset.value ? <Check className="h-4 w-4 text-primary" /> : null}
                      </button>
                    ))}
                </div>
              </section>
            ))}
            <section className="space-y-3 rounded-xl border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-medium">Custom device image</h3>
                  <p className="text-xs text-muted-foreground">JPG, PNG, or WebP · up to 20 MB</p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
                  <ImagePlus className="h-4 w-4" />
                  Choose image
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    className="sr-only"
                    onChange={(event) => {
                      selectImage(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                {previewImage ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setImageFile(null);
                      setRemoveImage(true);
                    }}
                  >
                    <Trash2 className="mr-2 h-4 w-4" /> Remove image
                  </Button>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="flex justify-between">
                    Horizontal position <span>{positionX}%</span>
                  </span>
                  <input
                    aria-label="Image horizontal position"
                    className="w-full accent-primary"
                    type="range"
                    min="0"
                    max="100"
                    value={positionX}
                    onChange={(event) => setPositionX(Number(event.target.value))}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="flex justify-between">
                    Vertical position <span>{positionY}%</span>
                  </span>
                  <input
                    aria-label="Image vertical position"
                    className="w-full accent-primary"
                    type="range"
                    min="0"
                    max="100"
                    value={positionY}
                    onChange={(event) => setPositionY(Number(event.target.value))}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="flex justify-between">
                    Zoom <span>{Math.round(zoom * 100)}%</span>
                  </span>
                  <input
                    aria-label="Image zoom"
                    className="w-full accent-primary"
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.05"
                    value={zoom}
                    onChange={(event) => setZoom(Number(event.target.value))}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="flex justify-between">
                    Readability overlay <span>{Math.round(overlayOpacity * 100)}%</span>
                  </span>
                  <input
                    aria-label="Image overlay opacity"
                    className="w-full accent-primary"
                    type="range"
                    min="0"
                    max="0.8"
                    step="0.05"
                    value={overlayOpacity}
                    onChange={(event) => setOverlayOpacity(Number(event.target.value))}
                  />
                </label>
              </div>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Image fit</span>
                <select
                  aria-label="Image fit"
                  className="rounded-md border bg-background px-2 py-1.5"
                  value={fit}
                  onChange={(event) => setFit(event.target.value as "cover" | "contain")}
                >
                  <option value="cover">Fill conversation</option>
                  <option value="contain">Fit whole image</option>
                </select>
              </label>
            </section>
          </div>
          <aside className="space-y-2 lg:sticky lg:top-0 lg:self-start">
            <h3 className="text-sm font-medium">Preview</h3>
            <div className="overflow-hidden rounded-xl border shadow-sm">
              <div className="flex items-center gap-2 border-b bg-panel px-3 py-2">
                <span className="h-7 w-7 rounded-full bg-primary/20" />
                <span className="text-xs font-medium">Conversation</span>
              </div>
              <div className="flex min-h-64 flex-col justify-end gap-3 p-3" style={previewStyle}>
                <span className="max-w-[85%] self-start rounded-2xl bg-panel/95 px-3 py-2 text-xs shadow">
                  This is a message preview.
                </span>
                <span className="max-w-[85%] self-end rounded-2xl bg-primary/90 px-3 py-2 text-xs text-primary-foreground shadow">
                  Backgrounds stay behind your messages.
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Settings are private to your account and do not change another member’s chat.
            </p>
          </aside>
        </div>
        <DialogFooter className="flex-wrap sm:justify-between">
          <Button type="button" variant="ghost" onClick={resetDraft} disabled={saving}>
            <RotateCcw className="mr-2 h-4 w-4" /> Reset
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="button" onClick={() => void applyTheme()} disabled={saving}>
              {saving ? "Applying…" : "Apply"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
