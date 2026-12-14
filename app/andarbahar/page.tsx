"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Card,
  Button,
  Badge,
  ErrorMsg,
  Modal,
  cn,
} from "@/components/ui";
import {
  Target,
  Settings,
  RefreshCw,
  Save,
  Sparkles,
  TrendingUp,
  Coins,
  BookOpen,
  RotateCcw,
  Flame,
  Users,
} from "lucide-react";
import { toast } from "@/components/Toast";
import { parseApiError } from "@/lib/error-parser";
import { ClearHistoryButton } from "@/components/ClearHistoryButton";
import {
  clearAndarBaharRounds,
  getAndarBaharSettings,
  updateAndarBaharSettings,
  getAndarBaharStats,
  getAndarBaharBets,
  getAndarBaharRounds,
  AndarBaharConfig,
} from "@/lib/admin";

const SUIT_SYMBOL: Record<string, string> = {
  hearts: "♥",
  diamonds: "♦",
  clubs: "♣",
  spades: "♠",
};

const DEFAULT_CONFIG: AndarBaharConfig = {
  mode: "profit_driven",
  target_margin: 30,
  player_payout_pct: 70,
  min_win_rate_percent: 70,
  max_losing_streak_trigger: 3,
  manual_override_side: null,
  betting_duration_sec: 40,
  card_deal_interval_ms: 750,
  inter_round_delay_sec: 5,
  min_bet_amount: 10,
  max_bet_amount: 50000,
  andar_payout_multiplier: 1.9,
  bahar_payout_multiplier: 2.0,
};

function CardChip({ rank, suit }: { rank?: string; suit?: string }) {
  if (!rank || !suit) return <span className="text-slate-400">—</span>;
  const s = suit.toLowerCase();
  const isRed = s === "hearts" || s === "diamonds";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md border text-xs font-black bg-white shadow-xs",
        isRed ? "text-rose-600 border-rose-200" : "text-slate-900 border-slate-300"
      )}
    >
      {rank}
      <span>{SUIT_SYMBOL[s] || s}</span>
    </span>
  );
}

export default function AndarBaharAdminPage() {
  const [enabled, setEnabled] = useState<boolean>(false);
  const [savingToggle, setSavingToggle] = useState<boolean>(false);
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [config, setConfig] = useState<AndarBaharConfig>(DEFAULT_CONFIG);

  const [stats, setStats] = useState<Awaited<ReturnType<typeof getAndarBaharStats>> | null>(
    null
  );
  const [activeTab, setActiveTab] = useState<
    "rounds" | "bets" | "manual_control" | "reference"
  >("rounds");
  const [bets, setBets] = useState<any[]>([]);
  const [rounds, setRounds] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [betOutcomeFilter, setBetOutcomeFilter] = useState<
    "all" | "won" | "lost" | "pending"
  >("all");
  const [loadingData, setLoadingData] = useState<boolean>(true);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);

  const fetchLiveGameData = useCallback(async () => {
    try {
      const [statsData, betsData, roundsData] = await Promise.all([
        getAndarBaharStats().catch(() => null),
        getAndarBaharBets(60).catch(() => []),
        getAndarBaharRounds(30).catch(() => []),
      ]);
      if (statsData) setStats(statsData);
      if (betsData) setBets(Array.isArray(betsData) ? betsData : []);
      if (roundsData) setRounds(Array.isArray(roundsData) ? roundsData : []);
    } catch {
      // ignore transient polling failure
    } finally {
      setLoadingData(false);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const data = await getAndarBaharSettings();
      setEnabled(Boolean(data.enabled));
      if (data.config) {
        setConfig({
          ...DEFAULT_CONFIG,
          ...data.config,
          target_margin: data.config.target_margin ?? 30,
        });
      }
    } catch (err: any) {
      setError(parseApiError(err));
    }
  }, []);

  useEffect(() => {
    fetchSettings();
    fetchLiveGameData();

    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchLiveGameData();
    }, 3000);
    return () => clearInterval(interval);
  }, [fetchSettings, fetchLiveGameData, autoRefresh]);

  const handleToggle = async (nextState: boolean) => {
    setSavingToggle(true);
    setError(null);
    try {
      await updateAndarBaharSettings({ enabled: nextState });
      setEnabled(nextState);
      toast.success(
        nextState
          ? "Andar Bahar is now LIVE on the Mobile App"
          : "Andar Bahar is now DISABLED and strictly hidden on Mobile"
      );
      await fetchLiveGameData();
    } catch (err: any) {
      setError(parseApiError(err));
    } finally {
      setSavingToggle(false);
    }
  };

  const handleSaveConfig = async (overrideConfig?: AndarBaharConfig) => {
    setSavingConfig(true);
    setError(null);
    const targetConfig = overrideConfig || config;
    try {
      const res = await updateAndarBaharSettings({ config: targetConfig });
      if (res?.config) {
        setConfig({ ...DEFAULT_CONFIG, ...res.config });
      } else {
        setConfig(targetConfig);
      }
      toast.success("Andar Bahar house profit & game settings saved!");
      setIsSettingsOpen(false);
      await fetchLiveGameData();
    } catch (err: any) {
      setError(parseApiError(err));
      toast.error("Failed to save settings: " + parseApiError(err));
    } finally {
      setSavingConfig(false);
    }
  };

  const filteredBets = bets.filter((b) => {
    if (betOutcomeFilter !== "all" && b.status !== betOutcomeFilter) return false;
    if (!searchTerm.trim()) return true;
    const s = searchTerm.toLowerCase();
    return (
      String(b.username || "").toLowerCase().includes(s) ||
      String(b.phone || "").toLowerCase().includes(s) ||
      String(b.round_number || b.round_id || "").includes(s) ||
      String(b.selected_side || "").toLowerCase().includes(s)
    );
  });

  const playerPayoutPct = Math.max(0, Math.min(100, 100 - (config.target_margin ?? 30)));
  const curRound = stats?.current_round;

  return (
    <div className="space-y-4 sm:space-y-6 max-w-7xl mx-auto pb-16 px-1 sm:px-0">
      {/* HEADER BAR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-sm backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-xl sm:text-2xl shrink-0 shadow-inner">
            🃏
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h1 className="text-base sm:text-xl font-black text-slate-900 dark:text-white tracking-wide truncate">
                Andar Bahar Live Console
              </h1>
              <Badge
                variant={enabled ? "success" : "danger"}
                className="text-[10px] sm:text-xs px-2 py-0.5 font-bold uppercase"
              >
                {enabled ? "● LIVE ON APP" : "○ HIDDEN / OFF"}
              </Badge>
              {config.manual_override_side && (
                <Badge
                  variant="warning"
                  className="text-[10px] px-2 py-0.5 font-extrabold uppercase animate-pulse"
                >
                  ⚡ OVERRIDE: {config.manual_override_side.toUpperCase()}
                </Badge>
              )}
              {stats?.redis_connected && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-cyan-600 dark:text-cyan-400 font-medium">
                  ⚡ Redis Hub
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              Global Synchronized Table • Profit Split:{" "}
              <strong className="text-purple-600 dark:text-purple-400">
                {config.target_margin}% House
              </strong>{" "}
              /{" "}
              <strong className="text-emerald-600 dark:text-emerald-400">
                {playerPayoutPct}% Players
              </strong>
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200 dark:border-slate-800">
          <Link href="/andarbahar-bids-history">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-9 font-bold px-2.5 hidden md:inline-flex"
            >
              Bids History 🎴
            </Button>
          </Link>

          {/* Master ON/OFF Switch */}
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 hidden xs:inline">
              App:
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => handleToggle(!enabled)}
              disabled={savingToggle}
              className={cn(
                "relative inline-flex h-6 w-12 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                enabled ? "bg-purple-600" : "bg-slate-300 dark:bg-neutral-700",
                savingToggle && "opacity-60 cursor-not-allowed"
              )}
              title={
                enabled
                  ? "Click to hide & disable Andar Bahar on mobile"
                  : "Click to show & enable Andar Bahar on mobile"
              }
            >
              <span
                className={cn(
                  "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out text-[9px] font-black text-center leading-5",
                  enabled
                    ? "translate-x-6 text-purple-600"
                    : "translate-x-0.5 text-slate-500 dark:text-neutral-400"
                )}
              >
                {enabled ? "ON" : "OFF"}
              </span>
            </button>
          </div>

          {/* Settings Gear Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSettingsOpen(true)}
            className="bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300 border-purple-500/30 text-xs gap-1.5 h-9 font-bold px-3 shadow-xs"
          >
            <Settings className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span>Profit &amp; Settings</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setAutoRefresh((v) => !v)}
            className={cn(
              "text-xs h-9 px-2.5",
              autoRefresh && "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
            )}
            title="Toggle 3s auto-refresh"
          >
            {autoRefresh ? "Live" : "Paused"}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchLiveGameData}
            loading={loadingData}
            className="text-xs gap-1 h-9 px-2.5"
            title="Refresh game data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {error && <ErrorMsg error={error} onDismiss={() => setError(null)} />}

      {/* KPI STATS CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3.5">
        <Card className="p-3 sm:p-4 rounded-xl shadow-xs">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Total Wagered
            </span>
            <span className="text-amber-500 text-sm sm:text-base">💰</span>
          </div>
          <div className="text-base sm:text-2xl font-black text-slate-900 dark:text-white truncate">
            ₹
            {(stats?.total_wagered ?? 0).toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 truncate mt-0.5">
            All player bets pooled
          </p>
        </Card>

        <Card className="p-3 sm:p-4 rounded-xl shadow-xs">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Total Payout
            </span>
            <span className="text-emerald-500 text-sm sm:text-base">🏆</span>
          </div>
          <div className="text-base sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 truncate">
            ₹
            {(stats?.total_payout ?? 0).toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 truncate mt-0.5">
            Target RTP: {stats?.payout_budget_pct ?? playerPayoutPct}%
          </p>
        </Card>

        <Card className="p-3 sm:p-4 rounded-xl shadow-xs">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              House Profit (GGR)
            </span>
            <span className="text-purple-500 text-sm sm:text-base">📈</span>
          </div>
          <div
            className={cn(
              "text-base sm:text-2xl font-black truncate",
              (stats?.total_profit ?? 0) >= 0
                ? "text-purple-600 dark:text-purple-400"
                : "text-rose-600 dark:text-rose-400"
            )}
          >
            ₹
            {(stats?.total_profit ?? 0).toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 truncate mt-0.5">
            Actual: {stats?.house_edge_pct ?? 0}% (Goal: {stats?.target_share_pct ?? 30}%)
          </p>
        </Card>

        <Card className="p-3 sm:p-4 rounded-xl shadow-xs">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Players
            </span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-base sm:text-2xl font-black text-slate-900 dark:text-white truncate">
            {stats?.total_players ?? 0}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 truncate mt-0.5">
            {stats?.active_connections ?? 0} live online
          </p>
        </Card>

        <Card className="p-3 sm:p-4 rounded-xl shadow-xs col-span-2 sm:col-span-1">
          <div className="flex justify-between items-start mb-1">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Global Rounds
            </span>
            <span className="text-purple-500 text-sm sm:text-base">🃏</span>
          </div>
          <div className="text-base sm:text-2xl font-black text-slate-900 dark:text-white truncate">
            {stats?.total_rounds ?? 0}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 truncate mt-0.5">
            {curRound ? `#${curRound.round_number} (${curRound.state})` : "Idle"}
          </p>
        </Card>
      </div>

      {/* LIVE ROUND POOL MONITOR */}
      {curRound && (
        <Card className="p-4 rounded-2xl border border-purple-500/25 bg-gradient-to-r from-purple-950/10 via-white dark:via-slate-900 to-rose-950/10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CardChip
                rank={curRound.joker_card?.rank}
                suit={curRound.joker_card?.suit}
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-slate-900 dark:text-white">
                    Live Global Round #{curRound.round_number}
                  </span>
                  <Badge variant="primary" className="text-[10px] font-bold">
                    {curRound.state}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Countdown remaining: <strong>{curRound.remaining_seconds}s</strong> • Engine
                  Mode: <strong>{config.mode.toUpperCase()}</strong> ({config.target_margin}% Profit)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:min-w-[320px]">
              <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/25">
                <div className="text-[10px] font-bold text-purple-600 dark:text-purple-300 uppercase">
                  ANDAR POOL ({config.andar_payout_multiplier}x)
                </div>
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  ₹{Number(curRound.andar_total || 0).toLocaleString("en-IN")}
                </div>
                <div className="text-[10px] text-slate-500">
                  Liability: ₹{Number(curRound.andar_liability || 0).toLocaleString("en-IN")}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25">
                <div className="text-[10px] font-bold text-rose-600 dark:text-rose-300 uppercase">
                  BAHAR POOL ({config.bahar_payout_multiplier}x)
                </div>
                <div className="text-sm font-black text-slate-900 dark:text-white">
                  ₹{Number(curRound.bahar_total || 0).toLocaleString("en-IN")}
                </div>
                <div className="text-[10px] text-slate-500">
                  Liability: ₹{Number(curRound.bahar_liability || 0).toLocaleString("en-IN")}
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* MAIN TABS CARD */}
      <Card className="p-3 sm:p-5 rounded-2xl shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {[
              { id: "rounds", label: "Rounds History", icon: RotateCcw },
              { id: "bets", label: "Live Player Bets", icon: Coins },
              { id: "manual_control", label: "Manual Control", icon: Flame },
              { id: "reference", label: "Profit & Payout Rules", icon: BookOpen },
            ].map((t) => {
              const Icon = t.icon;
              const isTabActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id as any)}
                  className={cn(
                    "px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0",
                    isTabActive
                      ? "bg-purple-600 text-white shadow-sm font-black"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

          {/* TAB 1: ROUNDS HISTORY */}
          {activeTab === "rounds" && (
            <div className="mt-3 sm:mt-4 space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Completed Andar Bahar rounds history
                </p>
                <ClearHistoryButton
                  clearType="rounds"
                  label="Clear Rounds History"
                  confirmTitle="Clear Andar Bahar Rounds History?"
                  confirmDescription="This permanently removes completed Andar Bahar rounds and their logs/bets. Any live round is preserved."
                  onClear={clearAndarBaharRounds}
                  onCleared={fetchLiveGameData}
                />
              </div>
              {rounds.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs sm:text-sm">
                  No Andar Bahar global rounds recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-600 dark:text-slate-400 font-semibold uppercase text-[10px] sm:text-[11px]">
                        <th className="py-3 px-3">Round #</th>
                        <th className="py-3 px-3">Joker</th>
                        <th className="py-3 px-3">Winner</th>
                        <th className="py-3 px-3">Cards</th>
                        <th className="py-3 px-3">Andar / Bahar</th>
                        <th className="py-3 px-3">Total Pool</th>
                        <th className="py-3 px-3">Payout</th>
                        <th className="py-3 px-3">House P/L</th>
                        <th className="py-3 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {rounds.map((r) => (
                        <tr
                          key={r.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-700 dark:text-slate-300">
                            #{r.round_number}
                          </td>
                          <td className="py-2.5 px-3">
                            <CardChip rank={r.joker_card?.rank} suit={r.joker_card?.suit} />
                          </td>
                          <td className="py-2.5 px-3">
                            {r.winning_side ? (
                              <Badge
                                variant={r.winning_side === "andar" ? "primary" : "danger"}
                                className="text-[10px] font-black uppercase"
                              >
                                {r.winning_side.toUpperCase()}
                              </Badge>
                            ) : (
                              <span className="text-amber-500 font-semibold text-[11px] animate-pulse">
                                Live...
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                            {r.dealt_cards_count ?? 0} cards
                          </td>
                          <td className="py-2.5 px-3 text-[11px] font-semibold">
                            <span className="text-purple-600 dark:text-purple-400">
                              A: ₹{Number(r.andar_total || 0).toFixed(0)}
                            </span>{" "}
                            /{" "}
                            <span className="text-rose-600 dark:text-rose-400">
                              B: ₹{Number(r.bahar_total || 0).toFixed(0)}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                            ₹{Number(r.total_pool || 0).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-emerald-600 dark:text-emerald-400">
                            ₹{Number(r.total_payout || 0).toFixed(2)}
                          </td>
                          <td
                            className={cn(
                              "py-2.5 px-3 font-black",
                              (r.actual_profit_loss ?? 0) >= 0
                                ? "text-purple-600 dark:text-purple-400"
                                : "text-rose-600 dark:text-rose-400"
                            )}
                          >
                            ₹{Number(r.actual_profit_loss || 0).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge
                              variant={r.status === "completed" ? "success" : "warning"}
                              className="text-[10px] font-bold uppercase"
                            >
                              {r.state || r.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE PLAYER BETS */}
          {activeTab === "bets" && (
            <div className="mt-3 sm:mt-4">
              {filteredBets.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs sm:text-sm">
                  No Andar Bahar bets found matching filter criteria.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse min-w-[650px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-600 dark:text-slate-400 font-semibold uppercase text-[10px] sm:text-[11px]">
                        <th className="py-3 px-3">Bet ID</th>
                        <th className="py-3 px-3">Player</th>
                        <th className="py-3 px-3">Round #</th>
                        <th className="py-3 px-3">Side Picked</th>
                        <th className="py-3 px-3">Bet Amount</th>
                        <th className="py-3 px-3">Outcome</th>
                        <th className="py-3 px-3">Payout</th>
                        <th className="py-3 px-3">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredBets.map((b) => (
                        <tr
                          key={b.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-mono text-slate-500">#{b.id}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                            {b.phone || b.username || b.user}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">
                            #{b.round_number || b.round_id}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge
                              variant={
                                b.selected_side === "andar" ? "primary" : "danger"
                              }
                              className="text-[10px] font-black uppercase"
                            >
                              {String(b.selected_side || "").toUpperCase()}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                            ₹{Number(b.amount).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3">
                            {b.status === "won" ? (
                              <Badge variant="success" className="text-[10px] font-bold">
                                WON
                              </Badge>
                            ) : b.status === "lost" ? (
                              <Badge variant="danger" className="text-[10px] font-bold">
                                LOST
                              </Badge>
                            ) : (
                              <Badge variant="warning" className="text-[10px] font-bold">
                                PENDING
                              </Badge>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-black">
                            {b.payout > 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                ₹{Number(b.payout).toFixed(2)}
                              </span>
                            ) : (
                              <span className="text-slate-400">₹0.00</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 text-[11px] whitespace-nowrap">
                            {b.time || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: OPERATOR MANUAL OVERRIDE */}
          {activeTab === "manual_control" && (
            <div className="mt-3 sm:mt-5 space-y-5 max-w-2xl">
              <div className="p-4 rounded-xl border border-purple-500/30 bg-purple-50/50 dark:bg-purple-950/20">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Flame className="w-4 h-4 text-purple-500" />
                  Next Round Winner Override
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Optionally force <strong>ANDAR</strong> or <strong>BAHAR</strong> as the
                  outcome when the active betting timer closes. Automatically reverts back
                  to your configured House Profit Engine ({config.target_margin}% house /{" "}
                  {playerPayoutPct}% players) after one round.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { key: null, label: "Auto (Profit Driven)", desc: `${config.target_margin}% House Profit` },
                  { key: "andar", label: "Force ANDAR", desc: `${config.andar_payout_multiplier}x Payout` },
                  { key: "bahar", label: "Force BAHAR", desc: `${config.bahar_payout_multiplier}x Payout` },
                ].map((opt) => {
                  const isSelected = (config.manual_override_side ?? null) === opt.key;
                  return (
                    <button
                      key={String(opt.key)}
                      type="button"
                      onClick={() => {
                        const next: AndarBaharConfig = {
                          ...config,
                          manual_override_side: opt.key as any,
                        };
                        setConfig(next);
                        handleSaveConfig(next);
                      }}
                      className={cn(
                        "p-4 rounded-xl border text-left transition-all",
                        isSelected
                          ? "border-purple-600 bg-purple-600/15 shadow-sm"
                          : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:border-purple-400"
                      )}
                    >
                      <div className="font-black text-sm text-slate-900 dark:text-white">
                        {opt.label}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: PROFIT & PAYOUT REFERENCE */}
          {activeTab === "reference" && (
            <div className="mt-3 sm:mt-5 grid grid-cols-1 md:grid-cols-3 gap-3">
              <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                  📊 Default 30% / 70% Global Split
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  By default, the profit balancer targets <strong>30% House Profit</strong>{ " "}
                  and returns <strong>70% to all players</strong> across cumulative
                  pooled wagers while keeping dealt card parity 100% authentic.
                </p>
              </Card>
              <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                  🔒 Strict Admin Visibility Switch
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Andar Bahar only appears in the DPSara mobile app and accepts WebSocket
                  connections when the Master App switch above is toggled{ " "}
                  <strong>ON</strong>.
                </p>
              </Card>
              <Card className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1.5">
                  💳 Atomic DPSara Wallet Sync
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Every bet debits and settles directly against the shared{" "}
                  <code>users.wallet_balance</code> and <code>transactions</code> ledger
                  with idempotent duplicate protection.
                </p>
              </Card>
            </div>
          )}
      </Card>

          {/* SETTINGS MODAL */}
          <Modal
            open={isSettingsOpen}
            onClose={() => setIsSettingsOpen(false)}
            title={
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-purple-500" />
                <span>Andar Bahar Profit &amp; Table Controls</span>
              </div>
            }
            description="Configure House Profit vs Player Payout share (default 30% / 70%), multipliers, and round timers."
            size="lg"
          >
            <div className="space-y-5 pt-1">
              {/* Operating Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  onClick={() =>
                    setConfig((prev) => ({ ...prev, mode: "profit_driven" }))
                  }
                  className={cn(
                    "p-4 rounded-xl border cursor-pointer transition-all",
                    config.mode === "profit_driven"
                      ? "border-purple-500 bg-purple-500/10 shadow-sm"
                      : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-purple-500" />
                      Profit Driven
                    </span>
                    <Badge variant="primary" className="text-[9px] font-bold">
                      RECOMMENDED
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Maintains configured House Profit % and distributes remaining % to active
                    players across all rounds.
                  </p>
                </div>

                <div
                  onClick={() => setConfig((prev) => ({ ...prev, mode: "random" }))}
                  className={cn(
                    "p-4 rounded-xl border cursor-pointer transition-all",
                    config.mode === "random"
                      ? "border-blue-500 bg-blue-500/10 shadow-sm"
                      : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                  )}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-blue-500" />
                      Fair (Pure RNG)
                    </span>
                    <Badge variant="success" className="text-[9px] font-bold">
                      UNBIASED
                    </Badge>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Uses raw 52-card cryptographic shuffle without profit target rebalancing.
                  </p>
                </div>
              </div>

              {/* House Profit Slider */}
              {config.mode === "profit_driven" && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Target className="w-3.5 h-3.5 text-purple-500" />
                        House Profit Target vs Player Payout
                      </label>
                      <p className="text-[11px] text-slate-500">
                        Default: 30% House Profit / 70% Distributed to Players
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-black text-purple-600 dark:text-purple-400">
                        {config.target_margin}% Profit
                      </span>
                      <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        {playerPayoutPct}% To Players
                      </div>
                    </div>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="60"
                    value={config.target_margin}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        target_margin: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-purple-600 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                  />

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="text-[10px] text-slate-500 font-semibold self-center mr-1">
                      Presets:
                    </span>
                    {[15, 20, 25, 30, 35, 40].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({ ...prev, target_margin: preset }))
                        }
                        className={cn(
                          "px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all",
                          config.target_margin === preset
                            ? "bg-purple-600 text-white"
                            : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                        )}
                      >
                        {preset}% {preset === 30 ? "★ Default" : ""}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Anti-Losing-Streak & Separate Player Pool Controls */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Anti-Losing-Streak Win-Back (Separate Player Pool)
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Keeps your {config.target_margin}% House Profit Vault strictly separate while preventing consecutive player losses using unused Player Payout Pool surplus.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      <span>Player Win Rate Target</span>
                      <span className="text-purple-600 dark:text-purple-400">{config.min_win_rate_percent}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={config.min_win_rate_percent}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          min_win_rate_percent: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-purple-600"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      <span>Max Losing Streak Trigger</span>
                      <span className="text-amber-600 dark:text-amber-400">{config.max_losing_streak_trigger} Losses</span>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={config.max_losing_streak_trigger}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          max_losing_streak_trigger: Math.max(1, Math.min(20, Number(e.target.value) || 3)),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Round Timer & Pacing Controls */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Round Timer &amp; Pacing
                    </div>
                    <p className="text-[11px] text-slate-500">
                      1-Min Round = 40s Betting (cuts off at 5s) + 20s Dealing &amp; Result
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig((prev) => ({
                        ...prev,
                        betting_duration_sec: 40,
                        card_deal_interval_ms: 750,
                        inter_round_delay_sec: 5,
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold transition-colors"
                  >
                    1-Min Round (40s)
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Betting (sec)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={180}
                      value={config.betting_duration_sec}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          betting_duration_sec: Number(e.target.value) || 40,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Deal Pace (ms)
                    </label>
                    <input
                      type="number"
                      min={200}
                      max={3000}
                      step={50}
                      value={config.card_deal_interval_ms}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          card_deal_interval_ms: Number(e.target.value) || 750,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-1">
                      Wait Delay (sec)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={30}
                      value={config.inter_round_delay_sec}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          inter_round_delay_sec: Number(e.target.value) || 5,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <Button
                  variant="outline"
                  onClick={() => setIsSettingsOpen(false)}
                  disabled={savingConfig}
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => handleSaveConfig()}
                  loading={savingConfig}
                  className="bg-purple-600 hover:bg-purple-700 text-white gap-1.5 font-bold"
                >
                  <Save className="w-4 h-4" />
                  Save Controls
                </Button>
              </div>
            </div>
          </Modal>
        </div>
      );
    }