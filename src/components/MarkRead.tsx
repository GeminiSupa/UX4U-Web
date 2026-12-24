"use client";

import { useEffect } from "react";
import { markInquiryRead } from "@/lib/mail-actions";

/**
 * Marks a message read once it is actually open on screen, not when its link is prefetched.
 * Runs once per message, so "mark unread" sticks while the message stays open.
 */
export function MarkRead({ id, needed }: { id: string; needed: boolean }) {
  useEffect(() => {
    if (needed) void markInquiryRead(id);
    // Only the state at the moment of opening matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return null;
}
