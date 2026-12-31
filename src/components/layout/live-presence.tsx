"use client";

import { useEffect, useState } from "react";
import { AvatarFanOut, type FanAvatar } from "@/components/ui/motion-primitives";
import { createClient } from "@/lib/supabase/client";

interface LivePresenceProps {
  orgId?: string | null;
  user?: { id: string; email: string | null; displayName: string | null } | null;
  pathname: string;
}

export function LivePresence({ orgId, user, pathname }: LivePresenceProps) {
  const [peers, setPeers] = useState<FanAvatar[]>([]);

  useEffect(() => {
    if (!orgId || !user) return;
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      return;
    }

    const supabase = createClient();
    const channel = supabase.channel(`peerup-presence:${orgId}`, {
      config: { presence: { key: user.id } },
    });

    const syncPeers = () => {
      const state = channel.presenceState<{
        id: string;
        name: string;
        page?: string;
      }>();
      const unique = new Map<string, FanAvatar>();
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (entry.id && !unique.has(entry.id)) {
            unique.set(entry.id, {
              id: entry.id,
              name: entry.name || "Member",
              subtitle: entry.page ? `Viewing ${entry.page}` : "Online",
            });
          }
        }
      }
      setPeers(Array.from(unique.values()));
    };

    channel
      .on("presence", { event: "sync" }, syncPeers)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            id: user.id,
            name: user.displayName ?? user.email?.split("@")[0] ?? "Member",
            page: pathname,
          });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [orgId, user, pathname]);

  if (!user) return null;

  const displayPeers =
    peers.length > 0
      ? peers
      : [{ id: user.id, name: user.displayName ?? user.email ?? "You", subtitle: "Online now" }];

  return (
    <div
      className="hidden items-center gap-2 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)]/80 px-2 py-0.5 backdrop-blur-sm xl:flex"
      title={`${displayPeers.length} online in workspace`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
      <AvatarFanOut members={displayPeers} max={3} size="sm" />
    </div>
  );
}
