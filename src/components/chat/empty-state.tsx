import { MessagesSquare, Search } from "lucide-react";

import { BrandMark } from "./brand";
import { useLanguage } from "@/lib/language";

/** Shown in the main pane when no conversation is selected (desktop). */
export function NoChatSelected() {
  const { t } = useLanguage();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-panel px-6 text-center">
      <BrandMark className="h-16 w-16 rounded-2xl" />
      <div>
        <h2 className="text-xl font-semibold text-foreground">Ping</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{t("selectConversation")}</p>
      </div>
    </div>
  );
}

/** Shown in the sidebar when the user has no conversations yet. */
export function NoChatsYet() {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
        <MessagesSquare className="h-7 w-7 text-primary" />
      </div>
      <p className="text-sm font-medium text-foreground">{t("noConversations")}</p>
      <p className="text-xs text-muted-foreground">{t("startConversation")}</p>
    </div>
  );
}

/** Shown when the sidebar search has no matches. */
export function NoSearchResults({ term }: { term: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <Search className="h-6 w-6 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">No chats match “{term}”</p>
    </div>
  );
}
