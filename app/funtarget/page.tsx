"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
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
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Info,
  PlayCircle,
  Coins,
  BookOpen,
  RotateCcw,
  Zap,
  Flame,
} from "lucide-react";
import { toast } from "@/components/Toast";
import { parseApiError } from "@/lib/error-parser";
import { ClearHistoryButton } from "@/components/ClearHistoryButton";
import {
  clearFunTargetRounds,
  getFunTargetSettings,
  updateFunTargetSettings,
  getFunTargetStats,
  getFunTargetBets,
  getFunTargetRounds,
  FunTargetConfig,
} from "@/lib/admin";

const NUMBER_COLORS: Record<number, string> = {
  0: "bg-blue-600 text-white",
  1: "bg-yellow-600 text-white",
  2: "bg-purple-600 text-white",
  3: "bg-pink-600 text-white",
  4: "bg-emerald-600 text-white",
  5: "bg-red-600 text-white",
  6: "bg-orange-600 text-white",
  7: "bg-cyan-600 text-white",
  8: "bg-indigo-600 text-white",
  9: "bg-violet-600 text-white",
};

const GLOBE_LABELS: Record<string, { label: string; badge: string }> = {
  chest: { label: "Chest (10x)", badge: "bg-slate-700 text-slate-100" },
  coins: { label: "Coins (10x)", badge: "bg-amber-500/20 text-amber-300 border border-amber-500/30" },
  double_bonus: { label: "Double Bonus (20x)", badge: "bg-rose-500/20 text-rose-300 border border-rose-500/40" },
};

const DEFAULT_CONFIG: FunTargetConfig = {
  mode: "profit_driven",
  target_margin: 30,
  min_win_rate_percent: 75,
  max_losing_streak_trigger: 3,
  double_bonus_percent: 16,
  coins_percent: 20,
  chest_percent: 64,
  manual_override_number: null,
  manual_override_globe: null,
};

export default function FunTargetAdminPage() {
  const [enabled, setEnabled] = useState<boolean>(true);
  const [savingToggle, setSavingToggle] = useState<boolean>(false);
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [config, setConfig] = useState<FunTargetConfig>(DEFAULT_CONFIG);

  const [stats, setStats] = useState<{
    total_wagered: number;
    total_payout: number;
    total_profit: number;
    total_players: number;
    total_rounds: number;
    house_edge_pct: number;
    target_share_pct?: number;
    payout_budget_pct?: number;
    active_connections?: number;
    redis_connected?: boolean;
  } | null>(null);

  const [activeTab, setActiveTab] = useState<"rounds" | "bets" | "manual_control" | "reference">("rounds");
  const [bets, setBets] = useState<any[]>([]);
  const [rounds, setRounds] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [betOutcomeFilter, setBetOutcomeFilter] = useState<"all" | "won" | "lost" | "pending">("all");
  const [loadingData, setLoadingData] = useState<boolean>(true);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(60);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setSecondsRemaining(60 - now.getSeconds());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchLiveGameData = useCallback(async () => {
    try {
      const [statsData, betsData, roundsData] = await Promise.all([
        getFunTargetStats().catch(() => null),
        getFunTargetBets(60).catch(() => []),
        getFunTargetRounds(30).catch(() => []),
      ]);
      if (statsData) setStats(statsData);
      if (betsData) setBets(Array.isArray(betsData) ? betsData : []);
      if (roundsData) setRounds(Array.isArray(roundsData) ? roundsData : []);
    } catch {
      // ignore polling hiccups
    } finally {
      setLoadingData(false);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const data = await getFunTargetSettings();
      setEnabled(Boolean(data.enabled));
      if (data.config) {
        setConfig({ ...DEFAULT_CONFIG, ...data.config });
      }
    } catch (err: any) {
      setError(parseApiError(err));
    }
  }, []);

  useEffect(() => {
    fetchSettings();
    fetchLiveGameData();
    const interval = setInterval(fetchLiveGameData, 3500);
    return () => clearInterval(interval);
  }, [fetchSettings, fetchLiveGameData]);

  const handleToggle = async (nextState: boolean) => {
    setSavingToggle(true);
    setError(null);
    try {
      await updateFunTargetSettings({ enabled: nextState });
      setEnabled(nextState);
      toast.success(`Fun Target is now ${nextState ? "ACTIVATED on Mobile" : "DEACTIVATED / Paused"}`);
    } catch (err: any) {
      setError(parseApiError(err));
    } finally {
      setSavingToggle(false);
    }
  };

  const handleSaveConfig = async (overrideConfig?: FunTargetConfig) => {
    setSavingConfig(true);
    setError(null);
    const targetConfig = overrideConfig || config;
    try {
      const res = await updateFunTargetSettings({ config: targetConfig });
      if (res?.config) {
        setConfig({ ...DEFAULT_CONFIG, ...res.config });
      } else {
        setConfig(targetConfig);
      }
      toast.success("Fun Target 70/30 settings saved successfully!");
      setIsSettingsOpen(false);
      fetchLiveGameData();
    } catch (err: any) {
      const parsed = parseApiError(err);
      setError(parsed);
      toast.error("Failed to save controls: " + parsed);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResetDefaults = () => {
    setConfig(DEFAULT_CONFIG);
    toast.info("Controls reset to default (30% House Profit / 70% Payout). Remember to click Save.");
  };

  const totalGlobeWeight =
    (config.chest_percent || 0) +
    (config.coins_percent || 0) +
    (config.double_bonus_percent || 0);

  const getWeightPct = (w: number) => {
    if (totalGlobeWeight <= 0) return 0;
    return Math.round((w / totalGlobeWeight) * 100);
  };

  const activeRound = useMemo(() => {
    if (!rounds || rounds.length === 0) return null;
    return rounds[0];
  }, [rounds]);

  const activeRoundBetsByNumber = useMemo(() => {
    const map: Record<number, number> = {
      0: 0, 1: 0, 2: 0, 3: 0, 4: 0,
      5: 0, 6: 0, 7: 0, 8: 0, 9: 0,
    };
    if (!activeRound) return map;
    for (const b of bets) {
      if (Number(b.round_id) === Number(activeRound.id)) {
        const num = Number(b.number);
        if (num >= 0 && num <= 9) {
          map[num] = (map[num] || 0) + (Number(b.amount) || 0);
        }
      }
    }
    return map;
  }, [bets, activeRound]);

  const activeRoundTotalBets = useMemo(
    () => Object.values(activeRoundBetsByNumber).reduce((a, b) => a + b, 0),
    [activeRoundBetsByNumber]
  );

  const filteredBets = bets.filter((b) => {
    if (betOutcomeFilter !== "all") {
      if (betOutcomeFilter === "won" && b.status !== "won") return false;
      if (betOutcomeFilter === "lost" && b.status !== "lost") return false;
      if (betOutcomeFilter === "pending" && (b.status === "won" || b.status === "lost")) return false;
    }
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      (b.user && b.user.toLowerCase().includes(q)) ||
      (b.phone && b.phone.toLowerCase().includes(q)) ||
      (b.username && b.username.toLowerCase().includes(q)) ||
      String(b.round_id).includes(q)
    );
  });

  const payoutCapPct = Math.max(0, 100 - Number(config.target_margin ?? 30));

  return (
    <div className="space-y-4 sm:space-y-6 max-w-7xl mx-auto pb-16 px-1 sm:px-0">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-sm backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-xl sm:text-2xl shrink-0 shadow-inner">
            🎯
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <h1 className="text-base sm:text-xl font-black text-slate-900 dark:text-white tracking-wide truncate">
                Fun Target Console
              </h1>
              <Badge
                variant={enabled ? "success" : "danger"}
                className="text-[10px] sm:text-xs px-2 py-0.5 font-bold uppercase"
              >
                {enabled ? "● LIVE" : "○ OFF"}
              </Badge>
              <Badge variant="warning" className="text-[10px] px-2 py-0.5 font-extrabold uppercase">
                {payoutCapPct}/{config.target_margin} Engine
              </Badge>
              {config.manual_override_number !== null && config.manual_override_number !== undefined && (
                <Badge variant="danger" className="text-[10px] px-2 py-0.5 font-extrabold uppercase animate-pulse">
                  ⚡ OVERRIDE: {config.manual_override_number}
                </Badge>
              )}
              {stats?.redis_connected && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-cyan-600 dark:text-cyan-400 font-medium">
                  ⚡ Redis Hub
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              10x / 20x Double Bonus Cabinet • Real-time 70/30 DPSara Wallet &amp; Profit Controller
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200 dark:border-slate-800">
          <Link href="/funtarget-bids-history">
            <Button variant="outline" size="sm" className="text-xs h-9 font-bold px-2.5 hidden md:inline-flex">
              Bids History 📋
            </Button>
          </Link>

          {/* Master Toggle Switch */}
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 hidden xs:inline">App:</span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => handleToggle(!enabled)}
              disabled={savingToggle}
              className={cn(
                "relative inline-flex h-6 w-12 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-neutral-700",
                savingToggle && "opacity-60 cursor-not-allowed"
              )}
            >
              <span
                className={cn(
                  "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out text-[9px] font-black text-center leading-5",
                  enabled ? "translate-x-6 text-amber-600" : "translate-x-0.5 text-slate-500 dark:text-neutral-400"
                )}
              >
                {enabled ? "ON" : "OFF"}
              </span>
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsSettingsOpen(true)}
            className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/30 text-xs gap-1.5 h-9 font-bold px-3 shadow-xs"
          >
            <Settings className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Settings</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchLiveGameData}
            loading={loadingData}
            className="text-xs gap-1 h-9 px-2.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {error && <ErrorMsg error={error} onDismiss={() => setError(null)} />}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3.5">
        <Card className="p-3 sm:p-4 rounded-xl shadow-xs">
          <div className="flex justify-between items-start mb-1 sm:mb-1.5">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Total Wagered
            </span>
            <span className="text-amber-500 text-sm sm:text-base">💰</span>
          </div>
          <div className="text-base sm:text-2xl font-black text-slate-900 dark:text-white truncate">
            ₹{(stats?.total_wagered ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            70% Payout Cap
          </p>
        </Card>

        <Card className="p-3 sm:p-4 rounded-xl shadow-xs">
          <div className="flex justify-between items-start mb-1 sm:mb-1.5">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Total Payout
            </span>
            <span className="text-emerald-500 text-sm sm:text-base">🏆</span>
          </div>
          <div className="text-base sm:text-2xl font-black text-emerald-600 dark:text-emerald-400 truncate">
            ₹{(stats?.total_payout ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">Won by players</p>
        </Card>

        <Card className="p-3 sm:p-4 rounded-xl shadow-xs">
          <div className="flex justify-between items-start mb-1 sm:mb-1.5">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              House Profit (GGR)
            </span>
            <span className="text-blue-500 text-sm sm:text-base">📈</span>
          </div>
          <div
            className={cn(
              "text-base sm:text-2xl font-black truncate",
              (stats?.total_profit ?? 0) >= 0 ? "text-blue-600 dark:text-blue-400" : "text-rose-600 dark:text-rose-400"
            )}
          >
            ₹{(stats?.total_profit ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            Margin: {stats?.house_edge_pct ?? 0}% (Target {stats?.target_share_pct ?? config.target_margin}%)
          </p>
        </Card>

        <Card className="p-3 sm:p-4 rounded-xl shadow-xs">
          <div className="flex justify-between items-start mb-1 sm:mb-1.5">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Players
            </span>
            <span className="text-purple-500 text-sm sm:text-base">👥</span>
          </div>
          <div className="text-base sm:text-2xl font-black text-slate-900 dark:text-white truncate">
            {stats?.total_players ?? 0}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {stats?.total_rounds ?? 0} rounds settled
          </p>
        </Card>

        <Card className="p-3 sm:p-4 rounded-xl shadow-xs col-span-2 sm:col-span-1">
          <div className="flex justify-between items-start mb-1 sm:mb-1.5">
            <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Live Sockets
            </span>
            <span className="text-cyan-500 text-sm sm:text-base">⚡</span>
          </div>
          <div className="text-base sm:text-2xl font-black text-cyan-600 dark:text-cyan-400 truncate">
            {stats?.active_connections ?? 0}
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
            {enabled ? "Online app users" : "Offline"}
          </p>
        </Card>
      </div>

      {/* Active Round Radar */}
      {activeRound && (
        <Card className="p-4 sm:p-5 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/5 via-transparent to-transparent shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="relative">
                <span className="w-3.5 h-3.5 rounded-full bg-amber-500 block animate-ping" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 absolute top-0.5 left-0.5" />
              </div>
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Current Active Round #{activeRound.id}</span>
                  <Badge variant={secondsRemaining > 10 ? "warning" : "danger"} className="text-[10px] font-black uppercase">
                    {secondsRemaining > 10 ? `BETTING OPEN (${secondsRemaining}s)` : `LOCKED / SPIN (${secondsRemaining}s)`}
                  </Badge>
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Pool: ₹{Number(activeRound.total_pool || activeRoundTotalBets).toFixed(2)} • {activeRound.bets_count ?? activeRound.bet_count ?? 0} Bets placed • 70% Max Payout: ₹{(Number(activeRound.total_pool || activeRoundTotalBets) * (payoutCapPct / 100)).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 min-w-[200px]">
              <div className="flex-1 bg-slate-200 dark:bg-slate-700 h-2.5 rounded-full overflow-hidden">
                <div
                  className={cn(
                    "h-full transition-all duration-1000",
                    secondsRemaining > 20 ? "bg-amber-500" : secondsRemaining > 10 ? "bg-orange-500" : "bg-rose-500 animate-pulse"
                  )}
                  style={{ width: `${(secondsRemaining / 60) * 100}%` }}
                />
              </div>
              <span className="font-mono text-xs font-black text-slate-900 dark:text-white shrink-0">
                {secondsRemaining}s
              </span>
            </div>
          </div>

          <div className="mt-3">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">
              Active Round Wager Distribution by Number (0 – 9)
            </span>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                const amount = activeRoundBetsByNumber[num] || 0;
                const isOverridden = config.manual_override_number === num;
                return (
                  <div
                    key={num}
                    className={cn(
                      "p-2 rounded-xl border text-center transition-all",
                      isOverridden
                        ? "border-amber-500 bg-amber-500/20 ring-1 ring-amber-500/50"
                        : amount > 0
                        ? "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850/50 opacity-60"
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex items-center justify-center w-6 h-6 rounded-full font-black text-xs shadow-xs mx-auto mb-1",
                        NUMBER_COLORS[num]
                      )}
                    >
                      {num}
                    </span>
                    <span className="text-[10px] font-bold block text-slate-900 dark:text-white truncate">
                      ₹{amount}
                    </span>
                    {isOverridden && (
                      <span className="text-[8px] font-black uppercase text-amber-600 dark:text-amber-400 block">
                        ★ NEXT WIN
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {/* Main Tabs Card */}
      <Card className="p-3 sm:p-6 rounded-2xl shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 sm:pb-4 border-b border-slate-200 dark:border-slate-800 gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5">
            <button
              onClick={() => setActiveTab("rounds")}
              className={cn(
                "px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 shrink-0",
                activeTab === "rounds"
                  ? "bg-amber-500 text-neutral-950 shadow-md font-black"
                  : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400"
              )}
            >
              <PlayCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              Live Rounds ({rounds.length})
            </button>

            <button
              onClick={() => setActiveTab("bets")}
              className={cn(
                "px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 shrink-0",
                activeTab === "bets"
                  ? "bg-amber-500 text-neutral-950 shadow-md font-black"
                  : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400"
              )}
            >
              <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              Recent Bets ({bets.length})
            </button>

            <button
              onClick={() => setActiveTab("manual_control")}
              className={cn(
                "px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 shrink-0",
                activeTab === "manual_control"
                  ? "bg-amber-500 text-neutral-950 shadow-md font-black"
                  : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400"
              )}
            >
              <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              Manual Override
            </button>

            <button
              onClick={() => setActiveTab("reference")}
              className={cn(
                "px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1.5 shrink-0",
                activeTab === "reference"
                  ? "bg-amber-500 text-neutral-950 shadow-md font-black"
                  : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400"
              )}
            >
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              70/30 Rules &amp; Matrix
            </button>
          </div>

          {activeTab === "bets" && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search phone or round #..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-500 w-full sm:w-60"
              />
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700">
                {(["all", "won", "lost"] as const).map((filter) => (
                  <button
                    key={filter}
                    onClick={() => setBetOutcomeFilter(filter)}
                    className={cn(
                      "px-2 py-1 rounded-lg text-[10px] font-bold uppercase transition",
                      betOutcomeFilter === filter
                        ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    )}
                  >
                    {filter}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* TAB 1: LIVE ROUNDS */}
        {activeTab === "rounds" && (
          <div className="mt-3 sm:mt-4 space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Completed &amp; settled Fun Target rounds history
              </p>
              <ClearHistoryButton
                clearType="rounds"
                label="Clear Rounds History"
                confirmTitle="Clear Fun Target Rounds History?"
                confirmDescription="This permanently removes settled Fun Target rounds and their bets. Active open or locked rounds are preserved."
                onClear={clearFunTargetRounds}
                onCleared={fetchLiveGameData}
              />
            </div>
            {rounds.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
                No Fun Target rounds settled yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-600 dark:text-slate-400 font-semibold uppercase text-[10px] sm:text-[11px]">
                      <th className="py-3 px-3">Round ID</th>
                      <th className="py-3 px-3">Winning #</th>
                      <th className="py-3 px-3">Globe / Mult</th>
                      <th className="py-3 px-3">Total Bets</th>
                      <th className="py-3 px-3">Round Pool</th>
                      <th className="py-3 px-3">70% Budget</th>
                      <th className="py-3 px-3">Payout</th>
                      <th className="py-3 px-3">Profit / Loss</th>
                      <th className="py-3 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rounds.map((r) => {
                      const pl = Number(r.actual_profit_loss ?? (Number(r.total_pool || 0) - Number(r.total_payout || 0)));
                      return (
                        <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 px-3 font-mono font-bold text-slate-900 dark:text-white">#{r.id}</td>
                          <td className="py-2.5 px-3">
                            {r.winning_number !== null && r.winning_number !== undefined ? (
                              <span
                                className={cn(
                                  "inline-flex items-center justify-center w-7 h-7 rounded-full font-black text-xs shadow-sm",
                                  NUMBER_COLORS[r.winning_number] || "bg-neutral-700 text-white"
                                )}
                              >
                                {r.winning_number}
                              </span>
                            ) : (
                              <span className="text-amber-500 font-semibold text-[11px] animate-pulse">
                                Betting / Spin...
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={cn(
                                "font-bold px-2 py-0.5 rounded text-[11px]",
                                GLOBE_LABELS[r.globe_key || "chest"]?.badge || "bg-slate-700 text-slate-100"
                              )}
                            >
                              {GLOBE_LABELS[r.globe_key || "chest"]?.label || `${r.multiplier || 10}x`}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-300">
                            {r.bets_count ?? r.bet_count ?? 0} bets
                          </td>
                          <td className="py-2.5 px-3 font-black text-amber-600 dark:text-amber-400">
                            ₹{Number(r.total_pool || 0).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 font-semibold">
                            ₹{Number(r.payout_budget ?? Number(r.total_pool || 0) * 0.7).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-emerald-600 dark:text-emerald-400">
                            ₹{Number(r.total_payout || 0).toFixed(2)}
                          </td>
                          <td className={cn("py-2.5 px-3 font-black", pl >= 0 ? "text-blue-600 dark:text-blue-400" : "text-rose-600 dark:text-rose-400")}>
                            {pl >= 0 ? "+" : ""}₹{pl.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge
                              variant={r.status === "settled" ? "success" : r.status === "locked" ? "warning" : "primary"}
                              className="text-[10px] font-bold uppercase"
                            >
                              {r.status}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: RECENT BETS */}
        {activeTab === "bets" && (
          <div className="mt-3 sm:mt-4">
            {filteredBets.length === 0 ? (
              <div className="py-12 text-center text-slate-500 dark:text-slate-400 text-xs sm:text-sm">
                No betting activity found matching search criteria.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs border-collapse min-w-[640px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-600 dark:text-slate-400 font-semibold uppercase text-[10px] sm:text-[11px]">
                      <th className="py-3 px-3">Bet ID</th>
                      <th className="py-3 px-3">Player</th>
                      <th className="py-3 px-3">Round #</th>
                      <th className="py-3 px-3">Number Picked</th>
                      <th className="py-3 px-3">Bet Amount</th>
                      <th className="py-3 px-3">Outcome</th>
                      <th className="py-3 px-3">Payout</th>
                      <th className="py-3 px-3">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredBets.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">#{b.id}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                          {b.phone || b.username || b.user}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">#{b.round_id}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={cn(
                              "inline-flex items-center justify-center w-7 h-7 rounded-full font-black text-xs shadow-sm",
                              NUMBER_COLORS[b.number] || "bg-neutral-700 text-white"
                            )}
                          >
                            {b.number}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                          ₹{Number(b.amount).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3">
                          {b.status === "won" ? (
                            <Badge variant="success" className="text-[10px] font-bold">
                              WIN ({b.multiplier || 10}x)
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
                            <span className="text-emerald-600 dark:text-emerald-400">₹{Number(b.payout).toFixed(2)}</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">₹0.00</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">
                          {b.time || (b.created_at ? new Date(b.created_at).toLocaleTimeString() : "—")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: MANUAL OVERRIDE */}
        {activeTab === "manual_control" && (
          <div className="mt-3 sm:mt-5 space-y-5 max-w-3xl">
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-500" />
                Next Round Lucky Number &amp; Globe Override
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Force a winning number (0–9) and/or center globe sticker for the upcoming round. Automatically reverts to 70/30 Profit-Driven mode once settled.
              </p>
            </div>

            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                Choose Target Winning Number:
              </label>
              <div className="grid grid-cols-5 sm:grid-cols-11 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...config, manual_override_number: null };
                    setConfig(next);
                    handleSaveConfig(next);
                  }}
                  className={cn(
                    "py-2.5 px-2 rounded-xl border text-xs font-bold transition-all",
                    config.manual_override_number === null
                      ? "bg-amber-500 text-neutral-950 border-amber-600 shadow-md font-black"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                  )}
                >
                  AUTO
                </button>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
                  const isSelected = config.manual_override_number === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        const next = { ...config, manual_override_number: num };
                        setConfig(next);
                        handleSaveConfig(next);
                      }}
                      className={cn(
                        "py-2 px-1 rounded-xl border font-black text-sm transition-all flex flex-col items-center justify-center gap-1",
                        isSelected
                          ? "ring-2 ring-amber-500 scale-105 shadow-md bg-amber-500/20 border-amber-500"
                          : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-amber-400"
                      )}
                    >
                      <span className={cn("w-6 h-6 rounded-full inline-flex items-center justify-center text-xs", NUMBER_COLORS[num])}>
                        {num}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
                Globe Sticker / Payout Override:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { key: null, label: "Auto (Roll Odds)" },
                  { key: "chest", label: "Black Chest (10x)" },
                  { key: "coins", label: "Gold Coins (10x)" },
                  { key: "double_bonus", label: "Double Bonus (20x)" },
                ].map((opt) => (
                  <button
                    key={String(opt.key)}
                    type="button"
                    onClick={() => {
                      const next = { ...config, manual_override_globe: opt.key as any };
                      setConfig(next);
                      handleSaveConfig(next);
                    }}
                    className={cn(
                      "py-2.5 px-3 rounded-xl border text-xs font-bold transition-all",
                      (config.manual_override_globe ?? null) === opt.key
                        ? "bg-amber-500 text-neutral-950 border-amber-600 font-black shadow-sm"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                  Current Status:
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {config.manual_override_number !== null && config.manual_override_number !== undefined
                    ? `Overriding Next Round to Number ${config.manual_override_number} (${config.manual_override_globe || "auto globe"})`
                    : "Automatic 70/30 Profit-Driven Engine Active"}
                </span>
              </div>
              {config.manual_override_number !== null && config.manual_override_number !== undefined && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const next = { ...config, manual_override_number: null, manual_override_globe: null };
                    setConfig(next);
                    handleSaveConfig(next);
                  }}
                  className="text-xs font-bold text-rose-600"
                >
                  Cancel Override
                </Button>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: 70/30 RULES & PAYOUT MATRIX */}
        {activeTab === "reference" && (
          <div className="mt-3 sm:mt-5 space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Card className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-850/60">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
                  <span className="text-amber-500 text-base">💰</span> 70 / 30 Profit Split
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  For every 60s round pool collected across all players, the engine reserves 30% as house margin and caps round payout liability to 70% (safely downgrading 20x Double Bonus or falling back to low/zero-exposure pockets when needed).
                </p>
              </Card>

              <Card className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-850/60">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
                  <span className="text-blue-500 text-base">⏱️</span> 60-Second Round Cycle
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  50 seconds open betting, 10s final countdown lock, followed by a 7-second clockwise wheel &amp; 3D globe reveal. Winners are settled automatically into DPSara wallets.
                </p>
              </Card>

              <Card className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-850/60">
                <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-1.5 flex items-center gap-2">
                  <span className="text-emerald-500 text-base">🌟</span> 10x Standard &amp; 20x Bonus
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Black Chest and Gold Coins pay 10x stake on digits 0–9. When affordable inside the 70% payout budget, Funrep Double Bonus triggers 20x!
                </p>
              </Card>
            </div>

            <Card className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-850/60 space-y-3">
              <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Payout Matrix by Globe Sticker
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[440px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold text-[11px]">
                      <th className="py-2 px-3">Chip / Bet</th>
                      <th className="py-2 px-3">Chest / Gold Coins (10x)</th>
                      <th className="py-2 px-3">Double Bonus (20x)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-bold">
                    {[1, 5, 10, 50, 100, 500, 1000].map((chip) => (
                      <tr key={chip}>
                        <td className="py-2 px-3 text-slate-900 dark:text-white">₹{chip}</td>
                        <td className="py-2 px-3 text-emerald-600 dark:text-emerald-400">₹{(chip * 10).toLocaleString("en-IN")}</td>
                        <td className="py-2 px-3 text-amber-600 dark:text-amber-400">₹{(chip * 20).toLocaleString("en-IN")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </Card>

      {/* Settings Modal */}
      <Modal
        open={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        title={
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-amber-400" />
            <span>Fun Target 70/30 Engine Settings</span>
          </div>
        }
        description="Configure 70/30 profit margin, Double Bonus odds, and streak protection."
        size="lg"
      >
        <div className="space-y-6 pt-1">
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
            <div>
              <span className="text-sm font-bold text-slate-900 dark:text-white block">
                Mobile Game Availability
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Shows Fun Target in the mobile app Games tab and floating launcher bar.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              onClick={() => handleToggle(!enabled)}
              disabled={savingToggle}
              className={cn(
                "relative inline-flex h-8 w-16 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                enabled ? "bg-amber-500" : "bg-slate-300 dark:bg-neutral-700"
              )}
            >
              <span
                className={cn(
                  "pointer-events-none inline-block h-7 w-7 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out flex items-center justify-center text-[10px] font-black",
                  enabled ? "translate-x-8 text-amber-600" : "translate-x-0.5 text-slate-500"
                )}
              >
                {enabled ? "ON" : "OFF"}
              </span>
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Game Engine Algorithm Mode
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                onClick={() => setConfig((prev) => ({ ...prev, mode: "profit_driven" }))}
                className={cn(
                  "p-4 rounded-xl border cursor-pointer transition-all",
                  config.mode === "profit_driven"
                    ? "border-amber-500 bg-amber-500/10 shadow-sm"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-amber-500" />
                    Profit Driven (70/30)
                  </span>
                  <Badge variant="warning" className="text-[9px] font-bold">RECOMMENDED</Badge>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Protects your 30% house profit margin on every round while rotating active winners smoothly.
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
                  <Badge variant="primary" className="text-[9px] font-bold">UNBIASED</Badge>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  Draws digits purely at random without checking round bet exposure.
                </p>
              </div>
            </div>
          </div>

          {config.mode === "profit_driven" && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-amber-500" />
                    Target House Margin (%) — 70/30 Split
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Retained profit share ({config.target_margin}% House / {payoutCapPct}% Max Player Payout Budget).
                  </p>
                </div>
                <span className="text-xl font-black text-amber-600 dark:text-amber-400">
                  {config.target_margin}%
                </span>
              </div>

              <input
                type="range"
                min="5"
                max="70"
                value={config.target_margin}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, target_margin: Number(e.target.value) }))
                }
                className="w-full accent-amber-500 cursor-pointer h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
              />

              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="text-[10px] text-slate-500 font-semibold self-center mr-1">Presets:</span>
                {[15, 20, 25, 30, 35, 40].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, target_margin: preset }))}
                    className={cn(
                      "px-2.5 py-0.5 rounded-md text-[11px] font-bold transition-all",
                      config.target_margin === preset
                        ? "bg-amber-500 text-neutral-950"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300"
                    )}
                  >
                    {preset}% {preset === 30 ? "★ (70/30)" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Globe Sticker Distribution */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Globe Outcomes Distribution (Relative Weights)
            </label>
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-center">
                <span className="text-xs font-bold text-slate-900 dark:text-white block">Black Chest (10x)</span>
                <Badge variant="primary" className="text-[9px] font-bold my-1">
                  {getWeightPct(config.chest_percent)}%
                </Badge>
                <input
                  type="number"
                  min="0"
                  value={config.chest_percent}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, chest_percent: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded px-2 py-1 text-xs text-center font-bold"
                />
              </div>

              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-50/5 text-center">
                <span className="text-xs font-bold text-amber-600 dark:text-amber-300 block">Gold Coins (10x)</span>
                <Badge variant="primary" className="text-[9px] font-bold my-1">
                  {getWeightPct(config.coins_percent)}%
                </Badge>
                <input
                  type="number"
                  min="0"
                  value={config.coins_percent}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, coins_percent: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded px-2 py-1 text-xs text-center font-bold"
                />
              </div>

              <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-50/5 text-center">
                <span className="text-xs font-bold text-rose-600 dark:text-rose-300 block">Double Bonus (20x)</span>
                <Badge variant="warning" className="text-[9px] font-bold my-1">
                  {getWeightPct(config.double_bonus_percent)}%
                </Badge>
                <input
                  type="number"
                  min="0"
                  value={config.double_bonus_percent}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      double_bonus_percent: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded px-2 py-1 text-xs text-center font-bold"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-emerald-500" />
                  Outcome Win Rate (%)
                </label>
                <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  {config.min_win_rate_percent}%
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                value={config.min_win_rate_percent}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, min_win_rate_percent: Number(e.target.value) }))
                }
                className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg"
              />
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 text-amber-500" />
                  Streak Breaker Assist
                </label>
                <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                  {config.max_losing_streak_trigger} Losses
                </span>
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-[11px] text-slate-500">Trigger after:</span>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={config.max_losing_streak_trigger}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      max_losing_streak_trigger: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-16 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded px-2 py-1 text-xs text-center font-bold"
                />
                <span className="text-[11px] text-slate-500">losses</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800 gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetDefaults}
              disabled={savingConfig}
              className="text-xs gap-1 text-slate-600 dark:text-slate-400"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults (70/30)
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsSettingsOpen(false)} className="text-xs">
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => handleSaveConfig()}
                loading={savingConfig}
                className="bg-amber-500 hover:bg-amber-600 text-neutral-950 font-bold text-xs gap-1.5"
              >
                <Save className="w-3.5 h-3.5" /> Save Controls
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
