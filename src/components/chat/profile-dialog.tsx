import { useEffect, useRef, useState } from "react";

import { useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { uploadAvatar } from "@/lib/media";
import type { Profile } from "@/lib/types";

import { UserAvatar } from "./user-avatar";

interface ProfileDialogProps {
  profile: Profile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Edit display name, username, bio, and profile picture. */
export function ProfileDialog({ profile, open, onOpenChange }: ProfileDialogProps) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [bio, setBio] = useState(profile.bio);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(profile.display_name);
    setUsername(profile.username);
    setPhone(profile.phone ?? "");
    setBio(profile.bio);
    setAvatarFile(null);
    setPreview(null);
  }, [open, profile]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function pickFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5 MB");
      return;
    }
    setAvatarFile(file);
    const nextPreview = URL.createObjectURL(file);
    setPreview((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return nextPreview;
    });
  }

  async function save() {
    const name = displayName.trim();
    const uname = username.trim().toLowerCase();
    if (!name) {
      toast.error("Display name cannot be empty");
      return;
    }
    if (!/^[a-z0-9_-]{3,30}$/.test(uname)) {
      toast.error("Username must be 3–30 characters: letters, numbers, _ and -");
      return;
    }
    if (uname !== profile.username.toLowerCase()) {
      const { data: available, error: availabilityError } = await supabase.rpc(
        "is_username_available",
        { _username: uname },
      );
      if (availabilityError) {
        toast.error("Could not validate username", { description: availabilityError.message });
        return;
      }
      if (!available) {
        toast.error("That username is already taken");
        return;
      }
    }
    // Normalize to +<digits> so search-by-phone matches regardless of
    // spaces, dashes, or a missing country-code plus sign.
    let normalizedPhone: string | null = null;
    if (phone.trim()) {
      const digits = phone.replace(/[^0-9]/g, "");
      if (digits.length < 6 || digits.length > 15) {
        toast.error("Enter a valid phone number with country code, e.g. +91 98765 43210");
        return;
      }
      normalizedPhone = `+${digits}`;
    }
    setSaving(true);
    try {
      let avatarUrl = profile.avatar_url;
      if (avatarFile) {
        avatarUrl = await uploadAvatar(profile.id, avatarFile);
      }
      const { error } = await supabase
        .from("profiles")
        .update({
          display_name: name.slice(0, 60),
          username: uname,
          phone: normalizedPhone,
          bio: bio.trim().slice(0, 200),
          avatar_url: avatarUrl,
        })
        .eq("id", profile.id);
      if (error) {
        if (error.code === "23505") {
          toast.error(
            error.message.includes("phone")
              ? "That phone number is already registered"
              : "That username is already taken",
          );
          return;
        }
        throw error;
      }
      await queryClient.invalidateQueries({ queryKey: ["profile", profile.id] });
      await queryClient.invalidateQueries({ queryKey: ["chat-overview"] });
      toast.success("Profile updated");
      onOpenChange(false);
    } catch (e) {
      toast.error("Could not save profile", {
        description: e instanceof Error ? e.message : "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit profile</DialogTitle>
          <DialogDescription>This is how other people see you on Ping.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="group relative rounded-full"
              aria-label="Change profile picture"
            >
              {preview ? (
                <img
                  src={preview}
                  alt="New profile picture preview"
                  className="h-24 w-24 rounded-full object-cover"
                />
              ) : (
                <UserAvatar
                  path={profile.avatar_url}
                  name={profile.display_name}
                  className="h-24 w-24"
                  fallbackClassName="text-2xl"
                />
              )}
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                <Camera className="h-6 w-6 text-white" />
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="display-name">Display name</Label>
            <Input
              id="display-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={60}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={30}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Phone number</Label>
            <Input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              maxLength={17}
            />
            <p className="text-xs text-muted-foreground">
              Add your number with country code so friends can find you by phone.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="bio">About</Label>
            <Textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={200}
              rows={3}
              placeholder="Hey there! I'm using Ping."
            />
          </div>
          <Button className="w-full" onClick={() => void save()} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save changes
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
