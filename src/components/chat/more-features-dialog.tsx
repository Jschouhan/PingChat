import { useEffect, useState } from "react";

import { useNavigate } from "@tanstack/react-router";
import { Bluetooth, Megaphone, Palette, Radio, Smartphone, Star, UsersRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useTheme, type AccentColor } from "@/lib/theme";

import { NewChatDialog } from "./new-chat-dialog";

interface MoreFeaturesDialogProps {
  myId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSettings: () => void;
}

const accents: Array<{ id: AccentColor; label: string; className: string }> = [
  { id: "green", label: "Emerald", className: "bg-emerald-500" },
  { id: "blue", label: "Ocean", className: "bg-blue-500" },
  { id: "purple", label: "Violet", className: "bg-violet-500" },
  { id: "orange", label: "Sunset", className: "bg-orange-500" },
  { id: "pink", label: "Rose", className: "bg-pink-500" },
];

export function MoreFeaturesDialog({
  myId,
  open,
  onOpenChange,
  onSettings,
}: MoreFeaturesDialogProps) {
  const navigate = useNavigate();
  const { accent, setAccent } = useTheme();
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [starredOpen, setStarredOpen] = useState(false);
  const [listName, setListName] = useState("");
  const [lists, setLists] = useState<string[]>([]);

  useEffect(() => {
    try {
      setLists(JSON.parse(localStorage.getItem("ping:broadcast-lists") ?? "[]") as string[]);
    } catch {
      setLists([]);
    }
  }, [broadcastOpen]);

  function addBroadcastList() {
    const name = listName.trim();
    if (!name) return;
    const next = [...lists, name];
    setLists(next);
    localStorage.setItem("ping:broadcast-lists", JSON.stringify(next));
    setListName("");
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ping AI &amp; Smart Tools</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <NewChatDialog
              myId={myId}
              defaultTab="group"
              trigger={
                <button className="flex items-center gap-3 rounded-xl border p-3 text-left hover:bg-accent">
                  <UsersRound className="h-5 w-5 text-primary" />
                  <span>
                    <b className="block">New group</b>
                    <small className="text-muted-foreground">Chat with several people</small>
                  </span>
                </button>
              }
            />
            <button
              className="flex items-center gap-3 rounded-xl border p-3 text-left hover:bg-accent"
              onClick={() => {
                onOpenChange(false);
                navigate({ to: "/communities" });
              }}
            >
              <Radio className="h-5 w-5 text-primary" />
              <span>
                <b className="block">New community</b>
                <small className="text-muted-foreground">Bring groups into one space</small>
              </span>
            </button>
            <button
              className="flex items-center gap-3 rounded-xl border p-3 text-left hover:bg-accent"
              onClick={() => setBroadcastOpen(true)}
            >
              <Megaphone className="h-5 w-5 text-primary" />
              <span>
                <b className="block">Broadcast lists</b>
                <small className="text-muted-foreground">Send updates to selected people</small>
              </span>
            </button>
            <button
              className="flex items-center gap-3 rounded-xl border p-3 text-left hover:bg-accent"
              onClick={() => setDeviceOpen(true)}
            >
              <Smartphone className="h-5 w-5 text-primary" />
              <span>
                <b className="block">Linked devices</b>
                <small className="text-muted-foreground">Manage devices using your account</small>
              </span>
            </button>
            <button
              className="flex items-center gap-3 rounded-xl border p-3 text-left hover:bg-accent"
              onClick={() => setStarredOpen(true)}
            >
              <Star className="h-5 w-5 text-primary" />
              <span>
                <b className="block">Starred messages</b>
                <small className="text-muted-foreground">Keep important messages close</small>
              </span>
            </button>
            <button
              className="flex items-center gap-3 rounded-xl border p-3 text-left hover:bg-accent"
              onClick={onSettings}
            >
              <Palette className="h-5 w-5 text-primary" />
              <span>
                <b className="block">Themes and settings</b>
                <small className="text-muted-foreground">Personalize your Ping experience</small>
              </span>
            </button>
          </div>
          <div className="border-t pt-4">
            <p className="mb-2 text-sm font-medium">Color theme</p>
            <div className="flex gap-2">
              {accents.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => setAccent(item.id)}
                  className={`h-8 w-8 rounded-full ${item.className} ${accent === item.id ? "ring-2 ring-foreground ring-offset-2" : ""}`}
                />
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={broadcastOpen} onOpenChange={setBroadcastOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Broadcast lists</DialogTitle>
          </DialogHeader>
          <div className="flex gap-2">
            <Input
              value={listName}
              onChange={(event) => setListName(event.target.value)}
              placeholder="List name"
              onKeyDown={(event) => event.key === "Enter" && addBroadcastList()}
            />
            <Button onClick={addBroadcastList}>Create</Button>
          </div>
          {lists.length ? (
            <div className="space-y-2">
              {lists.map((list) => (
                <div key={list} className="rounded-lg border px-3 py-2">
                  {list}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Create a list to organize announcement recipients.
            </p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={deviceOpen} onOpenChange={setDeviceOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Linked devices</DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-3 rounded-xl border p-3">
            <Bluetooth className="h-5 w-5 text-primary" />
            <span>
              <b className="block">This browser</b>
              <small className="text-muted-foreground">Active now · localhost</small>
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Device linking is protected by your Supabase session. Additional device pairing can be
            added when QR pairing is enabled.
          </p>
        </DialogContent>
      </Dialog>

      <Dialog open={starredOpen} onOpenChange={setStarredOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Starred messages</DialogTitle>
          </DialogHeader>
          <div className="rounded-xl border border-dashed p-8 text-center">
            <Star className="mx-auto h-8 w-8 text-primary" />
            <p className="mt-3 font-medium">No starred messages yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Use the message menu to star important messages.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
