"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  Card,
  Badge,
  Spinner,
  ErrorMsg,
  PageHeader,
  Input,
  Select,
  Button,
  DataTable,
  Modal,
  EmptyState,
} from "@/components/ui";
import { listTransactions, getTransactionsBifurcation } from "@/lib/admin";
import { fmtMoney, fmtDateTime, fmtNum } from "@/lib/format";
import { parseApiError } from "@/lib/error-parser";
import { DateRangeFilter } from "@/components/DateRangeFilter";
import { UserCell } from "@/components/UserCell";
import { toast } from "@/components/Toast";

const TYPE_FILTERS = [
  { id: "all", label: "All Types", icon: "📋" },
  { id: "deposit", label: "Deposits", icon: "➕" },
  { id: "withdrawal", label: "Withdrawals", icon: "💸" },
  { id: "bet_debit", label: "Bets Placed", icon: "🎲" },
  { id: "win_credit", label: "Wins Won", icon: "🏆" },
  { id: "bonus", label: "Bonuses", icon: "🎁" },
  { id: "adjustment", label: "Adjustments", icon: "⚙️" },
];

const GAME_FILTERS = [
  { id: "all", label: "All Games & Wallet", icon: "🌐" },
  { id: "main_market", label: "Main Market Matka", icon: "🏛️" },
  { id: "starline", label: "Starline", icon: "⭐" },
  { id: "jackpot", label: "Jackpot", icon: "💎" },
  { id: "realspinpro", label: "RealSpinPro", icon: "🎡" },
  { id: "andarbahar", label: "Andar Bahar", icon: "🃏" },
  { id: "funtarget", label: "Fun Target", icon: "🎯" },
  { id: "wingo", label: "WinGo", icon: "🎨" },
  { id: "deposit", label: "Deposits", icon: "➕" },
  { id: "withdrawal", label: "Withdrawals", icon: "💸" },
  { id: "bonus_adjustment", label: "Bonus & Adjustments", icon: "🎁" },
];

const STATUS_FILTERS = [
  { id: "all", label: "All Status" },
  { id: "completed", label: "Completed" },
  { id: "pending", label: "Pending" },
  { id: "failed", label: "Failed" },
  { id: "cancelled", label: "Cancelled" },
];

const TYPE_META: Record<string, { label: string; icon: string }> = {
  deposit: { label: "Deposits", icon: "➕" },
  withdrawal: { label: "Withdrawals", icon: "💸" },
  bet_debit: { label: "Bet Stakes", icon: "🎲" },
  win_credit: { label: "Win Credits", icon: "🏆" },
  bonus: { label: "Bonuses", icon: "🎁" },
  adjustment: { label: "Adjustments", icon: "⚙️" },
  refund: { label: "Refunds", icon: "↩️" },
  win_reversal: { label: "Win Reversals", icon: "⏪" },
  commission: { label: "Commissions", icon: "💠" },
};

function toIstRangeIso(ymd: string, endOfDay: boolean): string {
  const clean = ymd.trim().slice(0, 10);
  return new Date(`${clean}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+05:30`).toISOString();
}

function getTypeBadge(type: string) {
  switch (type) {
    case "deposit":
      return <Badge color="emerald">Deposit</Badge>;
    case "withdrawal":
      return <Badge color="amber">Withdrawal</Badge>;
    case "bet_debit":
      return <Badge color="slate">Bet Stake</Badge>;
    case "win_credit":
      return <Badge color="brand">Win Credit</Badge>;
    case "bonus":
      return <Badge color="violet">Bonus</Badge>;
    case "refund":
      return <Badge color="blue">Refund</Badge>;
    case "adjustment":
      return <Badge color="blue">Adjustment</Badge>;
    default:
      return <Badge color="slate">{type}</Badge>;
  }
}

function getGameBadge(game?: string, gameLabel?: string) {
  const label = gameLabel || game || "Wallet";
  switch (game) {
    case "main_market":
      return <Badge color="brand">🏛️ {label}</Badge>;
    case "starline":
      return <Badge color="amber">⭐ {label}</Badge>;
    case "jackpot":
      return <Badge color="violet">💎 {label}</Badge>;
    case "realspinpro":
      return <Badge color="blue">🎡 {label}</Badge>;
    case "andarbahar":
      return <Badge color="violet">🃏 {label}</Badge>;
    case "funtarget":
      return <Badge color="rose">🎯 {label}</Badge>;
    case "wingo":
      return <Badge color="emerald">🎨 {label}</Badge>;
    case "deposit":
      return <Badge color="emerald">➕ {label}</Badge>;
    case "withdrawal":
      return <Badge color="amber">💸 {label}</Badge>;
    default:
      return <Badge color="slate">{label}</Badge>;
  }
}

function getStatusBadge(status: string) {
  switch (status) {
    case "completed":
      return <Badge color="emerald">Completed</Badge>;
    case "pending":
      return <Badge color="amber">Pending</Badge>;
    case "failed":
      return <Badge color="red">Failed</Badge>;
    case "cancelled":
      return <Badge color="slate">Cancelled</Badge>;
    default:
      return <Badge color="slate">{status}</Badge>;
  }
}

export default function TransactionsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [bifurcation, setBifurcation] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [type, setType] = useState("all");
  const [gameFilter, setGameFilter] = useState("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showMatkaMarkets, setShowMatkaMarkets] = useState(false);
  const [selectedTxn, setSelectedTxn] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dfIso = dateFrom ? toIstRangeIso(dateFrom, false) : undefined;
      const dtIso = dateTo ? toIstRangeIso(dateTo, true) : undefined;

      const txnParams: any = { limit: 250 };
      if (type !== "all") txnParams.type = type;
      if (gameFilter !== "all") txnParams.game = gameFilter;
      if (brandFilter !== "all") txnParams.brand = brandFilter;
      if (status !== "all") txnParams.status = status;
      if (search.trim()) txnParams.search = search.trim();
      if (dfIso) txnParams.date_from = dfIso;
      if (dtIso) txnParams.date_to = dtIso;

      const bifParams: any = {};
      if (brandFilter !== "all") bifParams.brand = brandFilter;
      if (status !== "all") bifParams.status = status;
      if (search.trim()) bifParams.search = search.trim();
      if (dfIso) bifParams.date_from = dfIso;
      if (dtIso) bifParams.date_to = dtIso;

      const [txnData, bifData] = await Promise.all([
        listTransactions(txnParams),
        getTransactionsBifurcation(bifParams).catch(() => null),
      ]);
      setItems(txnData || []);
      if (bifData) setBifurcation(bifData);
    } catch (e: any) {
      setError(parseApiError(e, "Failed to load transactions"));
    } finally {
      setLoading(false);
    }
  }, [type, gameFilter, brandFilter, status, search, dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  const fallbackSummary = useMemo(() => {
    let credits = 0;
    let debits = 0;
    const people = new Set<number>();

    for (const t of items) {
      if (t.user_id) people.add(Number(t.user_id));
      const amt = Math.abs(Number(t.amount || 0));
      if (["deposit", "win_credit", "bonus", "refund", "commission"].includes(t.type)) {
        credits += amt;
      } else if (["withdrawal", "bet_debit", "win_reversal"].includes(t.type)) {
        debits += amt;
      } else if (t.type === "adjustment") {
        if (Number(t.amount || 0) < 0 || t.description?.toLowerCase().includes("deduct")) {
          debits += amt;
        } else {
          credits += amt;
        }
      }
    }

    return {
      activePeople: people.size,
      credits,
      debits,
      count: items.length,
      totalVolume: credits + debits,
    };
  }, [items]);

  const overall = bifurcation?.overall;
  const gamesTotals = bifurcation?.games_totals;
  const byGame: any[] = Array.isArray(bifurcation?.by_game) ? bifurcation.by_game : [];
  const byType: any[] = Array.isArray(bifurcation?.by_transaction_type) ? bifurcation.by_transaction_type : [];
  const matkaMarkets: any[] = Array.isArray(bifurcation?.main_markets_breakdown)
    ? bifurcation.main_markets_breakdown
    : [];

  const exportToCsv = () => {
    if (items.length === 0) {
      toast.error("No transactions to export");
      return;
    }
    const headers = [
      "ID",
      "User ID",
      "Username",
      "Brand",
      "Phone",
      "Type",
      "Game / Category",
      "Amount",
      "Balance After",
      "Status",
      "Date (IST)",
      "Description",
    ];
    const rows = items.map((t) => [
      t.id,
      t.user_id,
      `"${t.username || ""}"`,
      `"${t.app_brand || "dpsara"}"`,
      `"${t.phone || ""}"`,
      t.type,
      `"${t.game_label || t.game || ""}"`,
      t.amount,
      t.balance_after ?? "",
      t.status,
      `"${fmtDateTime(t.created_at)}"`,
      `"${(t.description || "").replace(/"/g, '""')}"`,
    ]);
    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `transactions_${dateFrom || "all"}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`${items.length} transactions exported to CSV`);
  };

  const activeDateLabel =
    dateFrom && dateTo
      ? dateFrom === dateTo
        ? dateFrom
        : `${dateFrom} → ${dateTo}`
      : dateFrom
      ? `From ${dateFrom}`
      : dateTo
      ? `Up to ${dateTo}`
      : "All Time";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions & Game Bifurcation"
        description="See exact people counts, transaction counts, and complete game-by-game + deposit/withdrawal breakdown for any date range"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="w-36 text-xs h-9"
            >
              <option value="all">All Brands</option>
              <option value="dpsara">👑 DPSara777</option>
              <option value="mahadev">🔱 Mahadev777</option>
            </Select>
            <Button
              variant="outline"
              size="sm"
              onClick={exportToCsv}
              disabled={items.length === 0}
              className="text-xs font-semibold"
            >
              📥 Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => load()}>
              🔄 Refresh
            </Button>
          </div>
        }
      />

      <ErrorMsg msg={error} />

      {/* Date Filter Bar at Top so all People, Txns, & Game Bifurcation update live */}
      <Card bodyClassName="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            📅 Filter People, Transactions & Games by Date
          </span>
          <Badge color="brand">{activeDateLabel}</Badge>
        </div>
        <DateRangeFilter
          onFilterChange={({ dateFrom: df, dateTo: dt }) => {
            setDateFrom(df);
            setDateTo(dt);
          }}
        />
      </Card>

      {/* Executive Summary KPI Cards (exact DB totals across selected date window) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
        <Card bodyClassName="p-3.5 sm:p-4">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400 truncate block">
            👥 People Transacted
          </span>
          <div className="mt-1 text-xl sm:text-2xl font-black text-slate-900 dark:text-white truncate">
            {fmtNum(overall?.active_people ?? fallbackSummary.activePeople)}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
            {overall
              ? `${fmtNum(overall.unique_game_players)} game players • ${fmtNum(overall.unique_txn_users)} wallet`
              : "Unique users in filter"}
          </span>
        </Card>

        <Card bodyClassName="p-3.5 sm:p-4">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate block">
            🧾 Transactions & Bets
          </span>
          <div className="mt-1 text-xl sm:text-2xl font-black text-slate-900 dark:text-white truncate">
            {fmtNum(overall?.total_transactions ?? fallbackSummary.count)}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
            {overall
              ? `${fmtNum(overall.total_game_bets)} total bets across 7 games`
              : "Ledger records"}
          </span>
        </Card>

        <Card bodyClassName="p-3.5 sm:p-4">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-600 truncate block">
            ➕ Deposits
          </span>
          <div className="mt-1 text-xl sm:text-2xl font-black text-emerald-600 truncate">
            {fmtMoney(overall?.deposits?.completed_amount ?? fallbackSummary.credits)}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
            {overall
              ? `${fmtNum(overall.deposits.unique_users)} people • ${fmtNum(overall.deposits.completed_count)} paid (${fmtNum(overall.deposits.pending_count)} pending)`
              : "Credits"}
          </span>
        </Card>

        <Card bodyClassName="p-3.5 sm:p-4">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-amber-600 truncate block">
            💸 Withdrawals
          </span>
          <div className="mt-1 text-xl sm:text-2xl font-black text-amber-600 truncate">
            {fmtMoney(overall?.withdrawals?.completed_amount ?? fallbackSummary.debits)}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
            {overall
              ? `${fmtNum(overall.withdrawals.unique_users)} people • ${fmtNum(overall.withdrawals.count)} txns (${fmtNum(overall.withdrawals.requests_by_status?.pending?.count ?? 0)} pending)`
              : "Debits"}
          </span>
        </Card>

        <Card bodyClassName="p-3.5 sm:p-4 col-span-2 lg:col-span-1">
          <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-brand-600 truncate block">
            📊 Game House Net P/L
          </span>
          <div
            className={`mt-1 text-xl sm:text-2xl font-black truncate ${
              Number(gamesTotals?.net_pl ?? 0) >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {fmtMoney(gamesTotals?.net_pl ?? 0)}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
            {gamesTotals
              ? `Staked ${fmtMoney(gamesTotals.total_staked)} • Won ${fmtMoney(gamesTotals.total_payout)}`
              : "All games combined"}
          </span>
        </Card>
      </div>

      {/* Game-by-Game Complete Bifurcation */}
      {byGame.length > 0 && (
        <Card
          title="🎮 Game-by-Game Activity & Revenue Bifurcation"
          subtitle="Click any game row to filter the wallet ledger below to that game"
          actions={
            <div className="flex items-center gap-2">
              {matkaMarkets.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowMatkaMarkets((v) => !v)}
                >
                  {showMatkaMarkets ? "Hide Matka Markets" : `Matka Markets (${matkaMarkets.length})`}
                </Button>
              )}
              {gameFilter !== "all" && (
                <Button size="sm" variant="ghost" onClick={() => setGameFilter("all")}>
                  Show All Games
                </Button>
              )}
            </div>
          }
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">Game</th>
                  <th className="py-2.5 px-3 text-right">People (Players)</th>
                  <th className="py-2.5 px-3 text-right">Bets Placed</th>
                  <th className="py-2.5 px-3 text-right">Wins</th>
                  <th className="py-2.5 px-3 text-right">Bet Volume (₹)</th>
                  <th className="py-2.5 px-3 text-right">Payout Won (₹)</th>
                  <th className="py-2.5 px-4 text-right">House Net P/L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {byGame.map((g) => {
                  const selected = gameFilter === g.game;
                  const netPositive = Number(g.net_pl || 0) >= 0;
                  return (
                    <tr
                      key={g.game}
                      onClick={() => setGameFilter(selected ? "all" : g.game)}
                      className={`cursor-pointer transition-colors ${
                        selected
                          ? "bg-brand-500/10 dark:bg-brand-500/15"
                          : "hover:bg-slate-50 dark:hover:bg-slate-850/60"
                      }`}
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <span className="text-base">{g.icon}</span>
                        <span>{g.label}</span>
                        {selected && <Badge color="brand">Filtered</Badge>}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-sky-600 dark:text-sky-400">
                        {fmtNum(g.unique_players)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {fmtNum(g.bet_count)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600 dark:text-slate-400">
                        {fmtNum(g.won_count)}
                        {g.pending_count > 0 && (
                          <span className="ml-1 text-[10px] text-amber-500">({g.pending_count} pend)</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {fmtMoney(g.total_staked)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-amber-600 dark:text-amber-400">
                        {fmtMoney(g.total_payout)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono font-bold ${
                          netPositive ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {netPositive ? "+" : ""}
                        {fmtMoney(g.net_pl)}
                        <span className="ml-1.5 text-[10px] opacity-75">
                          ({g.margin_pct >= 0 ? "+" : ""}
                          {g.margin_pct}%)
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {gamesTotals && (
                <tfoot>
                  <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-900/80 font-bold text-slate-900 dark:text-white">
                    <td className="py-3 px-4">All 7 Games Combined (Deduplicated People)</td>
                    <td className="py-3 px-3 text-right text-sky-600 dark:text-sky-400">
                      {fmtNum(gamesTotals.unique_players)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono">{fmtNum(gamesTotals.total_bets)}</td>
                    <td className="py-3 px-3 text-right font-mono">{fmtNum(gamesTotals.won_count)}</td>
                    <td className="py-3 px-3 text-right font-mono">{fmtMoney(gamesTotals.total_staked)}</td>
                    <td className="py-3 px-3 text-right font-mono text-amber-600">{fmtMoney(gamesTotals.total_payout)}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono ${
                        Number(gamesTotals.net_pl) >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {Number(gamesTotals.net_pl) >= 0 ? "+" : ""}
                      {fmtMoney(gamesTotals.net_pl)} ({gamesTotals.margin_pct}%)
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {showMatkaMarkets && matkaMarkets.length > 0 && (
            <div className="border-t border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-slate-900/40 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                🏛️ Main Matka Market-Wise Breakdown ({matkaMarkets.length} Active Markets)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {matkaMarkets.map((m) => (
                  <div
                    key={m.market_id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {m.market_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {fmtNum(m.unique_players)} people • {fmtNum(m.bet_count)} bets
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {fmtMoney(m.total_staked)}
                      </div>
                      <div className={`text-[11px] font-bold ${m.net_pl >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                        Net {m.net_pl >= 0 ? "+" : ""}
                        {fmtMoney(m.net_pl)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Transaction Type Bifurcation Strip */}
      {byType.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {byType.map((b) => {
            const meta = TYPE_META[b.type] || { label: b.type, icon: "📌" };
            const active = type === b.type;
            return (
              <button
                key={b.type}
                type="button"
                onClick={() => setType(active ? "all" : b.type)}
                className={`text-left rounded-2xl border p-3 transition-all ${
                  active
                    ? "border-brand-500 bg-brand-500/10 ring-1 ring-brand-500/30"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span className="truncate">
                    {meta.icon} {meta.label}
                  </span>
                  <span className="text-[11px] text-sky-600 dark:text-sky-400">
                    {fmtNum(b.unique_users)} ppl
                  </span>
                </div>
                <div className="mt-1 font-mono text-sm font-black text-slate-900 dark:text-white truncate">
                  {fmtMoney(b.amount)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {fmtNum(b.count)} txns • {fmtNum(b.completed_count)} ok
                  {b.pending_count > 0 ? ` • ${b.pending_count} pend` : ""}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Filter Tabs by Transaction Type */}
      <div className="flex flex-wrap gap-2 overflow-x-auto no-scrollbar pb-1">
        {TYPE_FILTERS.map((f) => {
          const active = type === f.id;
          return (
            <button
              key={f.id}
              onClick={() => setType(f.id)}
              className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shadow-sm border ${
                active
                  ? "bg-slate-900 text-white border-slate-900 shadow-md dark:bg-brand-500 dark:border-brand-500 dark:text-slate-950"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:border-slate-300 dark:bg-slate-850 dark:border-slate-700/80 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <span>{f.icon}</span>
              <span>{f.label}</span>
            </button>
          );
        })}
      </div>

      {/* Search, Game, and Status Filter Controls */}
      <Card bodyClassName="p-4 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Search User, Phone, or Reference
            </label>
            <Input
              placeholder="Name, Username, 10-digit mobile, or Txn ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && load()}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Game / Category
            </label>
            <Select value={gameFilter} onChange={(e) => setGameFilter(e.target.value)}>
              {GAME_FILTERS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.icon} {g.label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Status
            </label>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUS_FILTERS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Showing latest <span className="font-semibold text-slate-800 dark:text-slate-200">{items.length}</span> ledger rows
          </div>
          <div className="flex gap-2">
            {(search || status !== "all" || type !== "all" || gameFilter !== "all" || brandFilter !== "all" || dateFrom || dateTo) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setStatus("all");
                  setType("all");
                  setGameFilter("all");
                  setBrandFilter("all");
                  setDateFrom("");
                  setDateTo("");
                }}
              >
                Clear All Filters
              </Button>
            )}
            <Button size="sm" onClick={load}>
              Apply Filters
            </Button>
          </div>
        </div>
      </Card>

      {/* Main Transactions Table */}
      <Card title="Ledger Records" bodyClassName="p-0">
        {loading ? (
          <div className="p-8 text-center">
            <Spinner />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            title="No transactions found"
            hint="Try adjusting your filters or date range to see records."
          />
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block">
              <DataTable
                getRowKey={(t) => t.id}
                rows={items}
                responsive={false}
                columns={[
                  {
                    key: "id",
                    header: "Txn ID",
                    className: "w-20 font-mono text-xs text-slate-500",
                    render: (t) => `#${t.id}`,
                  },
                  {
                    key: "user",
                    header: "User Details",
                    render: (t) => (
                      <div className="space-y-0.5">
                        <UserCell
                          userId={t.user_id}
                          username={t.username}
                          fullName={t.full_name}
                          phone={t.phone}
                        />
                        {t.app_brand && (
                          <span className="inline-block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                            {t.app_brand === "mahadev" ? "🔱 Mahadev777" : "👑 DPSara777"}
                          </span>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: "game",
                    header: "Game / Source",
                    render: (t) => getGameBadge(t.game, t.game_label),
                  },
                  {
                    key: "type",
                    header: "Type",
                    render: (t) => getTypeBadge(t.type),
                  },
                  {
                    key: "amount",
                    header: "Amount",
                    render: (t) => {
                      const amt = Math.abs(Number(t.amount || 0));
                      const isDebit =
                        ["withdrawal", "bet_debit", "win_reversal"].includes(t.type) ||
                        (t.type === "adjustment" &&
                          (Number(t.amount || 0) < 0 || t.description?.toLowerCase().includes("deduct")));
                      return (
                        <span
                          className={`font-mono text-xs font-bold ${
                            isDebit ? "text-rose-600" : "text-emerald-600"
                          }`}
                        >
                          {isDebit ? "-" : "+"}
                          {fmtMoney(amt)}
                        </span>
                      );
                    },
                  },
                  {
                    key: "balance_after",
                    header: "Wallet After",
                    render: (t) => (
                      <span className="font-mono text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                        {fmtMoney(t.balance_after)}
                      </span>
                    ),
                  },
                  {
                    key: "description",
                    header: "Description / Reference",
                    render: (t) => (
                      <div className="max-w-xs truncate text-xs text-slate-700 dark:text-slate-300" title={t.description}>
                        <p className="truncate font-medium">{t.description || "—"}</p>
                        {t.reference_id && (
                          <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500 truncate">
                            Ref: {t.reference_id}
                          </p>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    header: "Status",
                    render: (t) => getStatusBadge(t.status),
                  },
                  {
                    key: "created_at",
                    header: "Date & Time",
                    render: (t) => (
                      <span className="text-xs text-slate-500 whitespace-nowrap">
                        {fmtDateTime(t.created_at)}
                      </span>
                    ),
                  },
                  {
                    key: "actions",
                    header: "",
                    className: "text-right w-16",
                    render: (t) => (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setSelectedTxn(t)}
                        title="View details"
                      >
                        🔍
                      </Button>
                    ),
                  },
                ]}
              />
            </div>

            {/* Mobile High-Density Record Row View */}
            <div className="md:hidden">
              <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-850/90 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span>Txn, User & Game ({items.length})</span>
                <span>Amount & Wallet After</span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((t) => {
                  const amt = Math.abs(Number(t.amount || 0));
                  const isDebit =
                    ["withdrawal", "bet_debit", "win_reversal"].includes(t.type) ||
                    (t.type === "adjustment" &&
                      (Number(t.amount || 0) < 0 || t.description?.toLowerCase().includes("deduct")));
                  const username = t.username || `User #${t.user_id}`;

                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTxn(t)}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 transition-colors cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-850/50 active:bg-slate-100 dark:active:bg-slate-800"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {username}
                          </span>
                          <span className="shrink-0">{getGameBadge(t.game, t.game_label)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                          <span className="shrink-0">{getTypeBadge(t.type)}</span>
                          <span>•</span>
                          <span>{fmtDateTime(t.created_at)}</span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right space-y-0.5">
                        <div
                          className={`font-mono text-sm font-black ${
                            isDebit ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {isDebit ? "-" : "+"}
                          {fmtMoney(amt)}
                        </div>
                        <div className="flex items-center justify-end gap-1">
                          <span className="shrink-0">{getStatusBadge(t.status)}</span>
                          <span className="text-slate-400 text-xs">›</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Transaction Detail Modal */}
      <Modal
        open={!!selectedTxn}
        onClose={() => setSelectedTxn(null)}
        title={`Transaction Details #${selectedTxn?.id}`}
      >
        {selectedTxn && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 dark:bg-slate-850 p-4 border border-slate-200 dark:border-slate-800">
              <div>
                <span className="text-slate-400 dark:text-slate-500 uppercase text-[10px] font-bold">Game / Category</span>
                <div className="mt-1">{getGameBadge(selectedTxn.game, selectedTxn.game_label)}</div>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 uppercase text-[10px] font-bold">Transaction Type</span>
                <div className="mt-1">{getTypeBadge(selectedTxn.type)}</div>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 uppercase text-[10px] font-bold">Status</span>
                <div className="mt-1">{getStatusBadge(selectedTxn.status)}</div>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 uppercase text-[10px] font-bold">Amount</span>
                <div className="mt-1 font-mono font-bold text-base text-slate-900 dark:text-slate-100">
                  {fmtMoney(selectedTxn.amount)}
                </div>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 uppercase text-[10px] font-bold">Balance After</span>
                <div className="mt-1 font-mono font-bold text-base text-slate-900 dark:text-slate-100">
                  {fmtMoney(selectedTxn.balance_after)}
                </div>
              </div>
              <div>
                <span className="text-slate-400 dark:text-slate-500 uppercase text-[10px] font-bold">App Brand</span>
                <div className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
                  {selectedTxn.app_brand === "mahadev" ? "🔱 Mahadev777" : "👑 DPSara777"}
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400 font-medium">User Profile</span>
                <UserCell
                  userId={selectedTxn.user_id}
                  username={selectedTxn.username}
                  fullName={selectedTxn.full_name}
                  phone={selectedTxn.phone}
                />
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Description</span>
                <span className="text-slate-800 dark:text-slate-200 max-w-[240px] text-right font-medium">
                  {selectedTxn.description || "—"}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">Reference ID</span>
                <span className="font-mono text-slate-800 dark:text-slate-200 max-w-[240px] truncate">
                  {selectedTxn.reference_id || "None"}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Created At</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {fmtDateTime(selectedTxn.created_at)}
                </span>
              </div>
            </div>

            <div className="pt-2 text-right">
              <Button size="sm" variant="outline" onClick={() => setSelectedTxn(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
