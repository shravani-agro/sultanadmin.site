"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCheck,
  CircleDot,
  ExternalLink,
  FolderCheck,
  FolderClosed,
  Image as ImageIcon,
  LayoutDashboard,
  MessageSquare,
  MoreVertical,
  Paperclip,
  RotateCw,
  Search,
  SendHorizonal,
  Smile,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useUserModal } from "@/components/UserModalContext";
import { Spinner } from "@/components/ui";
import {
  getSupportConversation,
  getSupportStats,
  listSupportConversations,
  sendSupportMessage,
  setSupportStatus,
} from "@/lib/admin";
import { API_BASE } from "@/lib/config";
import { parseApiError } from "@/lib/error-parser";
import { toast } from "@/components/Toast";

const CATEGORY_LABELS: Record<string, string> = {
  payment: "Payment / Deposit",
  withdrawal: "Withdrawal",
  login: "Login / Account",
  bet: "Bet / Game",
  result: "Result Discrepancy",
  other: "Other",
};

const QUICK_REPLIES = [
  "Hello! How can I help you today?",
  "Please share your UTR number and payment screenshot so we can verify.",
  "Your deposit has been verified and credited to your wallet.",
  "Your withdrawal request is currently under processing and will be credited soon.",
  "Your issue has been resolved. Please check your app and let us know.",
];

const QUICK_EMOJIS = ["👍", "✅", "🙏", "👋", "💳", "⏳", "🎉", "⚠️"];

const AVATAR_PALETTE = [
  "bg-emerald-600",
  "bg-sky-600",
  "bg-amber-600",
  "bg-rose-600",
  "bg-violet-600",
  "bg-teal-600",
  "bg-indigo-600",
];

// Subtle dark WhatsApp-like geometric doodle wallpaper as an inline SVG data URI
const WHATSAPP_BG_PATTERN = `url("data:image/svg+xml,%3Csvg width='160' height='160' viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%23ffffff' stroke-opacity='0.045' stroke-width='1.4'%3E%3Cpath d='M22 24h18a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H29l-7 6v-6a4 4 0 0 1-4-4V28a4 4 0 0 1 4-4z'/%3E%3Ccircle cx='116' cy='34' r='10'/%3E%3Cpath d='M111 34l3 3 7-7'/%3E%3Cpath d='M48 92l8-14 8 14z'/%3E%3Ccircle cx='124' cy='108' r='12'/%3E%3Cpath d='M119 105c1.5-2 8.5-2 10 0'/%3E%3Ccircle cx='30' cy='132' r='8'/%3E%3Cpath d='M78 52c6-6 14 0 8 8l-8 8-8-8c-6-8 2-14 8-8z'/%3E%3Cpath d='M76 128h16M84 120v16'/%3E%3C/g%3E%3C/svg%3E")`;

function categoryLabel(key?: string) {
  if (!key) return "Support";
  return CATEGORY_LABELS[key] ?? key;
}

function getAvatarBg(seed?: string | number) {
  const s = String(seed ?? "U");
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function getInitials(name?: string) {
  const clean = (name || "U").trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function formatClockTime(raw?: string) {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true }).toLowerCase();
}

function formatListTime(raw?: string) {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((startToday.getTime() - startTarget.getTime()) / 86400000);
  if (diffDays === 0) return formatClockTime(raw);
  if (diffDays === 1) return "Yesterday";
  return d.toLocaleDateString([], { day: "2-digit", month: "2-digit", year: "2-digit" });
}

function formatDayPill(raw?: string) {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((startToday.getTime() - startTarget.getTime()) / 86400000);
  if (diffDays === 0) return "TODAY";
  if (diffDays === 1) return "YESTERDAY";
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }).toUpperCase();
}

function sameDay(a?: string, b?: string) {
  if (!a || !b) return false;
  const da = new Date(a);
  const db = new Date(b);
  if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return false;
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

function attachmentSrc(url?: string) {
  if (!url) return "";
  if (url.startsWith("http")) return url;

  let base = API_BASE || "";
  if (base.endsWith("/api")) {
    base = base.substring(0, base.length - 4);
  } else if (base.endsWith("/api/")) {
    base = base.substring(0, base.length - 5);
  }

  if (base && !base.startsWith("/")) {
    return base + url;
  }

  if (typeof window !== "undefined") {
    return window.location.origin + base + url;
  }
  return url;
}

// Client-side message sanitization - strips HTML, URLs, and event handlers while preserving newlines
function sanitizeMessage(text: string): string {
  let result = text.replace(/<[^>]+>/g, "");
  result = result.replace(/\b(?:javascript|data):\S+/gi, "[link removed]");
  result = result.replace(/\b(?:https?:\/\/|www\.)\S+\b/gi, "[link removed]");
  result = result.replace(/[<>]/g, "");
  result = result.replace(/\bon\w+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+)/g, "");
  result = result.replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  return result;
}

type FilterChip = "all" | "unread" | "open" | "resolved" | "closed";

export default function SupportPage() {
  const { username } = useAuth();
  const { openUser } = useUserModal();

  const [conversations, setConversations] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [thread, setThread] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);

  const [filterChip, setFilterChip] = useState<FilterChip>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reply, setReply] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);

  const [threadSearchOpen, setThreadSearchOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedIdRef = useRef<number | null>(null);
  selectedIdRef.current = selectedId;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!file) {
      setFilePreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const backendStatusParam = useMemo(() => {
    if (filterChip === "open" || filterChip === "resolved" || filterChip === "closed") {
      return filterChip;
    }
    return "";
  }, [filterChip]);

  const loadConversations = useCallback(async () => {
    try {
      const params: Record<string, string> = {};
      if (backendStatusParam) params.status = backendStatusParam;
      if (debouncedSearch) params.search = debouncedSearch;
      const data = await listSupportConversations(params);
      setConversations(data.conversations ?? []);
      setError(null);
    } catch (e: any) {
      setError(parseApiError(e, "Failed to load conversations"));
    }
  }, [backendStatusParam, debouncedSearch]);

  const loadStats = useCallback(async () => {
    try {
      const data = await getSupportStats();
      setStats(data);
    } catch {
      /* ignore */
    }
  }, []);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }, 40);
  }, []);

  const isNearBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  }, []);

  const loadThread = useCallback(
    async (id: number, forceScroll = false) => {
      try {
        const shouldScroll = forceScroll || isNearBottom();
        const data = await getSupportConversation(id);
        if (selectedIdRef.current !== id) return;
        setThread(data.conversation);
        setMessages(data.conversation?.messages ?? []);
        if (shouldScroll) {
          scrollToBottom();
        }
      } catch (e: any) {
        if (selectedIdRef.current === id) {
          setError(parseApiError(e, "Failed to load conversation"));
        }
      }
    },
    [isNearBottom, scrollToBottom]
  );

  useEffect(() => {
    if (conversations.length === 0) setLoading(true);
    Promise.all([loadConversations(), loadStats()]).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadConversations, loadStats]);

  // Real-time background sync
  useEffect(() => {
    const interval = setInterval(() => {
      loadConversations();
      loadStats();
      if (selectedId != null) {
        loadThread(selectedId, false);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [selectedId, loadConversations, loadStats, loadThread]);

  const visibleConversations = useMemo(() => {
    if (filterChip === "unread") {
      return conversations.filter((c) => Number(c.unread_count ?? 0) > 0);
    }
    return conversations;
  }, [conversations, filterChip]);

  const visibleMessages = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => (m.message || "").toLowerCase().includes(q));
  }, [messages, threadSearch]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      loadConversations(),
      loadStats(),
      selectedId != null ? loadThread(selectedId, false) : Promise.resolve(),
    ]);
    setRefreshing(false);
  };

  async function handleSelect(id: number) {
    setSelectedId(id);
    setReply("");
    setFile(null);
    setThreadSearch("");
    setThreadSearchOpen(false);
    setQuickOpen(false);
    setMenuOpen(false);
    await loadThread(id, true);
    // Clear unread count in sidebar immediately after reading
    loadConversations();
    loadStats();
  }

  async function handleSend() {
    if (selectedId == null) return;
    if (!reply.trim() && !file) return;

    const sanitizedReply = sanitizeMessage(reply);
    if (!sanitizedReply && !file) return;

    setSending(true);
    setError(null);
    setQuickOpen(false);
    try {
      await sendSupportMessage(selectedId, sanitizedReply, file);
      setReply("");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadThread(selectedId, true);
      await loadConversations();
      await loadStats();
    } catch (e: any) {
      const msg = parseApiError(e, "Failed to send reply");
      setError(msg);
      toast.error(msg);
    } finally {
      setSending(false);
    }
  }

  async function handleStatusChange(next: string) {
    if (selectedId == null) return;
    setChangingStatus(true);
    setMenuOpen(false);
    try {
      await setSupportStatus(selectedId, next);
      await loadThread(selectedId, false);
      await loadConversations();
      await loadStats();
      toast.success(`Ticket marked as ${next}`);
    } catch (e: any) {
      const msg = parseApiError(e, "Failed to update status");
      setError(msg);
      toast.error(msg);
    } finally {
      setChangingStatus(false);
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      if (items[i].type.startsWith("image/")) {
        const blob = items[i].getAsFile();
        if (blob) {
          e.preventDefault();
          setFile(blob);
          toast.info("Screenshot pasted and ready to send");
          return;
        }
      }
    }
  };

  const unreadTotal = Number(stats?.unread_user_messages ?? 0);
  const openTotal = Number(stats?.open_conversations ?? 0);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#111b21] text-[#e9edef] select-none sm:select-text">
      {/* 1. Far-Left WhatsApp Desktop Navigation Rail */}
      <aside className="hidden sm:flex w-[60px] shrink-0 flex-col items-center justify-between border-r border-[#2a2f32] bg-[#1d1f1f] py-3">
        <div className="flex flex-col items-center gap-3">
          {/* Active Chats Icon */}
          <button
            type="button"
            onClick={() => setFilterChip("all")}
            title="All Support Chats"
            className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              filterChip === "all" || filterChip === "unread"
                ? "bg-[#2a3942] text-[#e9edef]"
                : "text-[#aebac1] hover:bg-[#202c33]"
            }`}
          >
            <MessageSquare className="h-5 w-5" />
            {unreadTotal > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#25d366] px-1 text-[10px] font-bold text-[#111b21]">
                {unreadTotal > 99 ? "99+" : unreadTotal}
              </span>
            )}
          </button>

          {/* Open Chats */}
          <button
            type="button"
            onClick={() => setFilterChip("open")}
            title="Open Tickets"
            className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              filterChip === "open"
                ? "bg-[#2a3942] text-[#25d366]"
                : "text-[#aebac1] hover:bg-[#202c33]"
            }`}
          >
            <CircleDot className="h-5 w-5" />
            {openTotal > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#00a884] px-1 text-[9px] font-bold text-[#111b21]">
                {openTotal > 99 ? "99+" : openTotal}
              </span>
            )}
          </button>

          {/* Resolved */}
          <button
            type="button"
            onClick={() => setFilterChip("resolved")}
            title="Resolved Tickets"
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              filterChip === "resolved"
                ? "bg-[#2a3942] text-[#25d366]"
                : "text-[#aebac1] hover:bg-[#202c33]"
            }`}
          >
            <FolderCheck className="h-5 w-5" />
          </button>

          {/* Closed */}
          <button
            type="button"
            onClick={() => setFilterChip("closed")}
            title="Closed Tickets"
            className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              filterChip === "closed"
                ? "bg-[#2a3942] text-[#25d366]"
                : "text-[#aebac1] hover:bg-[#202c33]"
            }`}
          >
            <FolderClosed className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={handleManualRefresh}
            title="Sync Now"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#aebac1] transition-colors hover:bg-[#202c33] hover:text-[#e9edef]"
          >
            <RotateCw className={`h-5 w-5 ${refreshing ? "animate-spin text-[#25d366]" : ""}`} />
          </button>

          <Link
            href="/"
            title="Back to SultanAdmin Panel"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#aebac1] transition-colors hover:bg-[#202c33] hover:text-[#e9edef]"
          >
            <LayoutDashboard className="h-5 w-5" />
          </Link>

          <div
            title={`Signed in as ${username || "Admin"}`}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#00a884] text-xs font-bold text-[#111b21] shadow"
          >
            {getInitials(username || "Admin")}
          </div>
        </div>
      </aside>

      {/* 2. Conversation List Sidebar */}
      <section
        className={`${
          selectedId != null ? "hidden md:flex" : "flex"
        } w-full md:w-[360px] lg:w-[410px] shrink-0 flex-col border-r border-[#222e35] bg-[#111b21]`}
      >
        {/* Top WhatsApp Header */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <div className="flex items-center gap-2">
            <h1 className="text-[21px] font-bold tracking-tight text-[#e9edef]">
              Support Chat
            </h1>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleManualRefresh}
              title="Refresh chats"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#aebac1] transition-colors hover:bg-[#202c33] hover:text-[#e9edef]"
            >
              <RotateCw className={`h-[18px] w-[18px] ${refreshing ? "animate-spin text-[#25d366]" : ""}`} />
            </button>
            <Link
              href="/"
              title="Return to Main Admin Panel"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#25d366] text-[#111b21] transition-transform hover:scale-105"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Search Input */}
        <div className="px-3 pb-2">
          <div className="flex items-center gap-2.5 rounded-full bg-[#202c33] px-3.5 py-2 focus-within:ring-1 focus-within:ring-[#00a884]/70">
            <Search className="h-4 w-4 shrink-0 text-[#8696a0]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player, phone or message"
              className="w-full bg-transparent text-[13px] text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="text-[#8696a0] hover:text-[#e9edef]"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Filter Chips Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto px-3 pb-2.5 no-scrollbar">
          {(
            [
              { key: "all", label: "All" },
              {
                key: "unread",
                label: unreadTotal > 0 ? `Unread ${unreadTotal}` : "Unread",
              },
              {
                key: "open",
                label: openTotal > 0 ? `Open ${openTotal}` : "Open",
              },
              { key: "resolved", label: "Resolved" },
              { key: "closed", label: "Closed" },
            ] as { key: FilterChip; label: string }[]
          ).map((chip) => {
            const active = filterChip === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilterChip(chip.key)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[#0a332c] text-[#25d366] border border-[#144d37]"
                    : "bg-[#202c33] text-[#aebac1] hover:bg-[#2a3942]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mx-3 mb-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* Chat List Items */}
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {loading && visibleConversations.length === 0 ? (
            <div className="flex justify-center py-12">
              <Spinner />
            </div>
          ) : visibleConversations.length === 0 ? (
            <div className="px-4 py-12 text-center text-sm text-[#8696a0]">
              No matching support chats found.
            </div>
          ) : (
            <ul className="space-y-0.5">
              {visibleConversations.map((c) => {
                const active = c.id === selectedId;
                const unread = Number(c.unread_count ?? 0);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(c.id)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        active ? "bg-[#2a3942]" : "hover:bg-[#202c33]/80"
                      }`}
                    >
                      {/* Avatar */}
                      <div className="relative shrink-0">
                        <div
                          className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm ${getAvatarBg(
                            c.username || c.user_id
                          )}`}
                        >
                          {getInitials(c.username)}
                        </div>
                        <span
                          title={`Status: ${c.status}`}
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-[#111b21] ${
                            c.status === "open"
                              ? "bg-[#25d366]"
                              : c.status === "resolved"
                              ? "bg-sky-400"
                              : "bg-slate-500"
                          }`}
                        />
                      </div>

                      {/* Middle Summary */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[15px] font-medium text-[#e9edef]">
                            {c.username || `User #${c.user_id}`}
                          </span>
                          <span
                            className={`shrink-0 text-[11px] ${
                              unread > 0 ? "font-semibold text-[#25d366]" : "text-[#8696a0]"
                            }`}
                          >
                            {formatListTime(c.last_message_at)}
                          </span>
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="shrink-0 rounded bg-[#202c33] px-1.5 py-0.5 text-[10px] font-medium text-[#8696a0]">
                              {categoryLabel(c.category).split(" / ")[0]}
                            </span>
                            <p
                              className={`truncate text-[13px] ${
                                unread > 0 ? "font-medium text-[#d1d7db]" : "text-[#8696a0]"
                              }`}
                            >
                              {c.last_message || "Tap to view messages"}
                            </p>
                          </div>

                          {unread > 0 && (
                            <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#25d366] px-1.5 text-[11px] font-bold text-[#111b21]">
                              {unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Bottom Status Footer (replaces WhatsApp Desktop promo bar) */}
        <div className="flex items-center justify-between border-t border-[#222e35] bg-[#111b21] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[#25d366]">
            <span className="h-2 w-2 rounded-full bg-[#25d366] animate-pulse" />
            <span className="font-medium">Live Support Sync Active</span>
          </div>
          <Link
            href="/"
            className="text-[11px] font-medium text-[#8696a0] hover:text-[#25d366] transition-colors"
          >
            Main Admin ↗
          </Link>
        </div>
      </section>

      {/* 3. Main Chat Workspace */}
      <main
        className={`${
          selectedId == null ? "hidden md:flex" : "flex"
        } relative min-w-0 flex-1 flex-col bg-[#0b141a]`}
      >
        {/* Subtle WhatsApp Doodle Background Layer */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: WHATSAPP_BG_PATTERN }}
        />

        {!thread ? (
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[#202c33] text-[#25d366] shadow-lg ring-1 ring-[#2a3942]">
              <MessageSquare className="h-9 w-9" />
            </div>
            <h2 className="text-2xl font-light tracking-tight text-[#e9edef]">
              SultanAdmin Support Web
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#8696a0]">
              Select any player conversation from the left to inspect deposit screenshots, answer
              questions, and resolve tickets in real time.
            </p>
            {stats && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs">
                <span className="rounded-full border border-[#222e35] bg-[#202c33] px-3.5 py-1.5 text-[#aebac1]">
                  Total Chats: <strong className="text-[#e9edef]">{stats.total_conversations ?? 0}</strong>
                </span>
                <span className="rounded-full border border-[#144d37] bg-[#0a332c] px-3.5 py-1.5 text-[#25d366]">
                  Open: <strong>{openTotal}</strong>
                </span>
                <span className="rounded-full border border-[#222e35] bg-[#202c33] px-3.5 py-1.5 text-[#aebac1]">
                  Unread Messages: <strong className="text-[#25d366]">{unreadTotal}</strong>
                </span>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Active Chat Header */}
            <header className="relative z-20 flex h-[60px] shrink-0 items-center justify-between border-b border-[#222e35] bg-[#202c33] px-3 sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#aebac1] hover:bg-[#2a3942] md:hidden"
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={() => thread.user_id && openUser(Number(thread.user_id))}
                  className="flex min-w-0 items-center gap-3 text-left group"
                  title="Open player profile & wallet"
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${getAvatarBg(
                      thread.username || thread.user_id
                    )}`}
                  >
                    {getInitials(thread.username)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-semibold text-[#e9edef] group-hover:text-[#25d366] transition-colors">
                        {thread.username || `User #${thread.user_id}`}
                      </span>
                      <BadgeCheck className="h-4 w-4 shrink-0 text-[#3897f0]" />
                      <span
                        className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          thread.status === "open"
                            ? "bg-[#0a332c] text-[#25d366]"
                            : thread.status === "resolved"
                            ? "bg-sky-500/15 text-sky-300"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {thread.status}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#8696a0]">
                      click here for player info · {categoryLabel(thread.category)}
                      {thread.phone ? ` · ${thread.phone}` : ""}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setThreadSearchOpen((v) => !v);
                    setThreadSearch("");
                  }}
                  title="Search messages in chat"
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    threadSearchOpen
                      ? "bg-[#2a3942] text-[#25d366]"
                      : "text-[#aebac1] hover:bg-[#2a3942]"
                  }`}
                >
                  <Search className="h-[18px] w-[18px]" />
                </button>

                <button
                  type="button"
                  onClick={() => thread.user_id && openUser(Number(thread.user_id))}
                  title="Inspect Player Account"
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full text-[#aebac1] transition-colors hover:bg-[#2a3942] hover:text-[#e9edef]"
                >
                  <UserIcon className="h-[18px] w-[18px]" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((v) => !v)}
                    title="Chat options"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[#aebac1] transition-colors hover:bg-[#2a3942]"
                  >
                    <MoreVertical className="h-[18px] w-[18px]" />
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 top-11 z-40 w-48 rounded-xl border border-[#2a3942] bg-[#233138] py-1.5 text-sm shadow-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          if (thread.user_id) openUser(Number(thread.user_id));
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-[#d1d7db] hover:bg-[#182229]"
                      >
                        <UserIcon className="h-4 w-4 text-[#8696a0]" />
                        View Player Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          loadThread(thread.id, true);
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-[#d1d7db] hover:bg-[#182229]"
                      >
                        <RotateCw className="h-4 w-4 text-[#8696a0]" />
                        Refresh Thread
                      </button>
                      <div className="my-1 border-t border-[#2a3942]" />
                      {(["open", "resolved", "closed"] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={changingStatus || thread.status === st}
                          onClick={() => handleStatusChange(st)}
                          className="flex w-full items-center justify-between px-4 py-2 text-left capitalize text-[#d1d7db] hover:bg-[#182229] disabled:opacity-45"
                        >
                          <span>Mark {st}</span>
                          {thread.status === st && (
                            <span className="text-xs font-bold text-[#25d366]">Active</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* Optional In-Thread Search Bar */}
            {threadSearchOpen && (
              <div className="relative z-20 flex items-center gap-2 border-b border-[#222e35] bg-[#182229] px-4 py-2">
                <Search className="h-4 w-4 text-[#8696a0]" />
                <input
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Filter messages in this conversation..."
                  autoFocus
                  className="flex-1 bg-transparent text-xs text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
                />
                {threadSearch && (
                  <span className="text-[11px] text-[#8696a0]">
                    {visibleMessages.length} match(es)
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setThreadSearchOpen(false);
                    setThreadSearch("");
                  }}
                  className="text-[#8696a0] hover:text-[#e9edef]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Message Thread Scroll Area */}
            <div
              ref={scrollRef}
              onClick={() => {
                if (menuOpen) setMenuOpen(false);
                if (quickOpen) setQuickOpen(false);
              }}
              className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-8 lg:px-14 py-4 space-y-1.5"
            >
              {visibleMessages.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <span className="rounded-lg bg-[#182229] px-4 py-2 text-xs text-[#8696a0] shadow">
                    {threadSearch ? "No matching messages." : "No messages in this chat yet."}
                  </span>
                </div>
              ) : (
                visibleMessages.map((m, idx) => {
                  const isAdmin = m.sender_type === "admin";
                  const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                  const showDay = !prev || !sameDay(prev.created_at, m.created_at);
                  const isFirstInGroup = !prev || prev.sender_type !== m.sender_type || showDay;

                  return (
                    <React.Fragment key={m.id}>
                      {showDay && m.created_at && (
                        <div className="flex justify-center py-2">
                          <span className="rounded-lg bg-[#182229] px-3 py-1 text-[11px] font-medium tracking-wide text-[#8696a0] shadow-sm">
                            {formatDayPill(m.created_at)}
                          </span>
                        </div>
                      )}

                      <div
                        className={`flex ${isAdmin ? "justify-end" : "justify-start"} ${
                          isFirstInGroup ? "mt-2" : "mt-0.5"
                        }`}
                      >
                        <div
                          className={`relative max-w-[85%] sm:max-w-[70%] lg:max-w-[62%] rounded-lg px-3 py-2 text-[14px] leading-relaxed shadow-sm ${
                            isAdmin
                              ? `bg-[#005c4b] text-[#e9edef] ${isFirstInGroup ? "rounded-tr-none" : ""}`
                              : `bg-[#202c33] text-[#e9edef] ${isFirstInGroup ? "rounded-tl-none" : ""}`
                          }`}
                        >
                          {/* Subtle WhatsApp bubble corner notch */}
                          {isFirstInGroup && (
                            <span
                              className={`pointer-events-none absolute top-0 h-3 w-3 ${
                                isAdmin
                                  ? "-right-2 border-l-[8px] border-t-[8px] border-l-[#005c4b] border-t-transparent border-b-[6px] border-b-transparent"
                                  : "-left-2 border-r-[8px] border-t-[8px] border-r-[#202c33] border-t-transparent border-b-[6px] border-b-transparent"
                              }`}
                            />
                          )}

                          {m.attachment_url && (
                            <button
                              type="button"
                              onClick={() => setLightboxUrl(attachmentSrc(m.attachment_url))}
                              className="mb-1.5 block overflow-hidden rounded-md bg-black/30"
                            >
                              <img
                                src={attachmentSrc(m.attachment_url)}
                                alt="Screenshot attachment"
                                className="max-h-64 w-full object-cover transition-opacity hover:opacity-95"
                              />
                            </button>
                          )}

                          {m.message && (
                            <p className="whitespace-pre-wrap break-words">{m.message}</p>
                          )}

                          <div className="mt-1 flex items-center justify-end gap-1 select-none">
                            <span
                              className={`text-[10px] leading-none ${
                                isAdmin ? "text-[#a6d3c9]" : "text-[#8696a0]"
                              }`}
                            >
                              {formatClockTime(m.created_at)}
                            </span>
                            {isAdmin && (
                              <CheckCheck
                                className={`h-3.5 w-3.5 ${
                                  m.is_read ? "text-[#53bdeb]" : "text-[#a6d3c9]/80"
                                }`}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Bottom Context Action Strip / Attachment Preview */}
            {file ? (
              <div className="relative z-20 flex items-center justify-between gap-3 border-t border-[#222e35] bg-[#182229] px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  {filePreview ? (
                    <img
                      src={filePreview}
                      alt="Preview"
                      className="h-12 w-12 rounded-lg object-cover ring-1 ring-[#2a3942]"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#202c33]">
                      <ImageIcon className="h-5 w-5 text-[#25d366]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#e9edef]">{file.name}</p>
                    <p className="text-[11px] text-[#8696a0]">
                      {(file.size / 1024).toFixed(1)} KB · Ready to send
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="rounded-full border border-[#3b4a54] px-3 py-1 text-xs font-medium text-rose-400 hover:bg-rose-500/10"
                >
                  Remove
                </button>
              </div>
            ) : (
              <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-t border-[#222e35] bg-[#182229]/95 px-4 py-2 text-xs">
                <span className="text-[#aebac1]">
                  Ticket <strong className="text-[#e9edef]">#{thread.id}</strong> ·{" "}
                  {categoryLabel(thread.category)}
                  {thread.subject ? ` — ${thread.subject}` : ""}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={changingStatus || thread.status === "closed"}
                    onClick={() => handleStatusChange("closed")}
                    className="rounded-full border border-[#3b4a54] px-3.5 py-1 text-xs font-medium text-[#f15c6d] transition-colors hover:bg-[#f15c6d]/10 disabled:opacity-40"
                  >
                    Close
                  </button>
                  {thread.status !== "resolved" ? (
                    <button
                      type="button"
                      disabled={changingStatus}
                      onClick={() => handleStatusChange("resolved")}
                      className="rounded-full border border-[#144d37] bg-[#0a332c] px-3.5 py-1 text-xs font-medium text-[#25d366] transition-colors hover:bg-[#0f453b] disabled:opacity-40"
                    >
                      ✓ Resolve
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={changingStatus}
                      onClick={() => handleStatusChange("open")}
                      className="rounded-full border border-[#144d37] bg-[#0a332c] px-3.5 py-1 text-xs font-medium text-[#25d366] transition-colors hover:bg-[#0f453b] disabled:opacity-40"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Bottom WhatsApp Composer */}
            <footer className="relative z-20 flex items-end gap-2 bg-[#202c33] px-3 py-2.5">
              {/* Quick Replies / Emoji Popover */}
              {quickOpen && (
                <div className="absolute bottom-16 left-3 z-40 w-80 max-w-[calc(100vw-24px)] rounded-2xl border border-[#2a3942] bg-[#233138] p-3 shadow-2xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#8696a0]">
                      Quick Replies &amp; Emojis
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickOpen(false)}
                      className="text-[#8696a0] hover:text-[#e9edef]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mb-2 flex flex-wrap gap-1.5 border-b border-[#2a3942] pb-2">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setReply((prev) => prev + em)}
                        className="rounded-lg bg-[#182229] px-2 py-1 text-base hover:bg-[#2a3942]"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1">
                    {QUICK_REPLIES.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        onClick={() => {
                          setReply((prev) => (prev ? `${prev} ${qr}` : qr));
                          setQuickOpen(false);
                        }}
                        className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-[#d1d7db] hover:bg-[#182229]"
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Attach screenshot image"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#8696a0] transition-colors hover:bg-[#2a3942] hover:text-[#e9edef]"
              >
                <Paperclip className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setQuickOpen((v) => !v)}
                title="Emojis & Quick Replies"
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                  quickOpen
                    ? "bg-[#2a3942] text-[#25d366]"
                    : "text-[#8696a0] hover:bg-[#2a3942] hover:text-[#e9edef]"
                }`}
              >
                <Smile className="h-5 w-5" />
              </button>

              <div className="flex-1 rounded-2xl bg-[#2a3942] px-4 py-2">
                <textarea
                  rows={1}
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  onPaste={handlePaste}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Type a message (Enter to send, Shift+Enter for new line)"
                  className="max-h-28 w-full resize-none bg-transparent text-sm text-[#e9edef] placeholder:text-[#8696a0] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleSend}
                disabled={sending || (!reply.trim() && !file)}
                title="Send message"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-[#111b21] shadow transition-all hover:bg-[#06cf9c] disabled:cursor-not-allowed disabled:bg-[#2a3942] disabled:text-[#8696a0]"
              >
                {sending ? (
                  <RotateCw className="h-4 w-4 animate-spin" />
                ) : (
                  <SendHorizonal className="h-5 w-5" />
                )}
              </button>
            </footer>
          </>
        )}
      </main>

      {/* Lightbox for Inspecting Payment/Support Screenshots */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setLightboxUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-end gap-2">
              <a
                href={lightboxUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-[#202c33] px-3 py-1.5 text-xs font-medium text-[#e9edef] hover:bg-[#2a3942]"
              >
                Open original ↗
              </a>
              <button
                type="button"
                onClick={() => setLightboxUrl(null)}
                className="rounded-lg bg-[#202c33] p-1.5 text-[#e9edef] hover:bg-[#2a3942]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={lightboxUrl}
              alt="Full attachment"
              className="max-h-[82vh] max-w-full rounded-xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}
