"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Button,
  Card,
  PageHeader,
  EmptyState,
  Modal,
  cn,
} from "@/components/ui";
import { parseApiError } from "@/lib/error-parser";
import { ClearHistoryButton } from "@/components/ClearHistoryButton";
import { clearAndarBaharBets, getAndarBaharBets, getAndarBaharStats } from "@/lib/admin";

export default function AndarBaharBidsHistoryPage() {
  const [items, setItems] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sideFilter, setSideFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedBet, setSelectedBet] = useState<any | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = { limit: 200 };
      if (statusFilter !== "all") params.status = statusFilter;
      if (sideFilter !== "all") params.side = sideFilter;
      if (search.trim()) params.search = search.trim();

      const [betsRes, statsRes] = await Promise.all([
        getAndarBaharBets(params),
        getAndarBaharStats().catch(() => null),
      ]);
      setItems(Array.isArray(betsRes) ? betsRes : []);
      if (statsRes) setStats(statsRes);
    } catch (e: any) {
      setError(parseApiError(e, "Failed to load Andar Bahar bets"));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, sideFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-14">
      <PageHeader
        title="Andar Bahar Bids History"
        description="Complete player bet ledger across global synchronized rounds."
        actions={
          <div className="flex items-center gap-2">
            <ClearHistoryButton
              clearType="bets"
              label="Clear Bids History"
              confirmTitle="Clear Andar Bahar Bids History?"
              confirmDescription="This permanently deletes settled and refunded Andar Bahar bets from completed rounds."
              onClear={clearAndarBaharBets}
              onCleared={loadData}
            />
            <Button variant="outline" size="sm" onClick={loadData} loading={loading}>
              Refresh
            </Button>
          </div>
        }
      />

      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="p-4">
            <div className="text-xs text-slate-500">Total Wagered</div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              ₹{Number(stats.total_wagered || 0).toLocaleString("en-IN")}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Total Payout</div>
            <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              ₹{Number(stats.total_payout || 0).toLocaleString("en-IN")}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">House Profit</div>
            <div className="text-xl font-black text-purple-600 dark:text-purple-400 mt-1">
              ₹{Number(stats.total_profit || 0).toLocaleString("en-IN")}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Actual Edge / Goal</div>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
              {stats.house_edge_pct ?? 0}% / {stats.target_share_pct ?? 30}%
            </div>
          </Card>
        </div>
      )}

      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search phone, username, round..."
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs w-64"
          />
          <select
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value)}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold"
          >
            <option value="all">All Sides</option>
            <option value="andar">ANDAR Only</option>
            <option value="bahar">BAHAR Only</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold"
          >
            <option value="all">All Outcomes</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
            <option value="pending">Pending</option>
          </select>
        </div>

        {error && (
          <div className="text-xs text-rose-500 font-semibold">{error}</div>
        )}

        {items.length === 0 ? (
          <EmptyState
            title="No Andar Bahar Bets Found"
            description="Try adjusting your search or filter selections."
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 font-semibold text-slate-500 uppercase text-[11px]">
                  <th className="py-3 px-3">Bet ID</th>
                  <th className="py-3 px-3">Player</th>
                  <th className="py-3 px-3">Round #</th>
                  <th className="py-3 px-3">Side</th>
                  <th className="py-3 px-3">Amount</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">Payout</th>
                  <th className="py-3 px-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => setSelectedBet(b)}
                    className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 px-3 font-mono text-slate-500">#{b.id}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                      {b.phone || b.username}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      #{b.round_number || b.round_id}
                    </td>
                    <td className="py-2.5 px-3 uppercase font-bold">
                      {b.selected_side}
                    </td>
                    <td className="py-2.5 px-3 font-bold">
                      ₹{Number(b.amount).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded text-[10px] font-black uppercase",
                          b.status === "won"
                            ? "bg-emerald-500/15 text-emerald-600"
                            : b.status === "lost"
                            ? "bg-rose-500/15 text-rose-600"
                            : "bg-amber-500/15 text-amber-600"
                        )}
                      >
                        {b.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-black text-emerald-600">
                      ₹{Number(b.payout || 0).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">{b.time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selectedBet && (
        <Modal
          open={true}
          onClose={() => setSelectedBet(null)}
          title={`Andar Bahar Bet #${selectedBet.id}`}
          size="md"
        >
          <div className="space-y-2 text-xs">
            <div>
              <strong>Player:</strong> {selectedBet.username} ({selectedBet.phone})
            </div>
            <div>
              <strong>Round #:</strong> {selectedBet.round_number || selectedBet.round_id}
            </div>
            <div>
              <strong>Selected Side:</strong> {String(selectedBet.selected_side).toUpperCase()}
            </div>
            <div>
              <strong>Winning Side:</strong>{" "}
              {selectedBet.winning_side
                ? String(selectedBet.winning_side).toUpperCase()
                : "Pending"}
            </div>
            <div>
              <strong>Bet Amount:</strong> ₹{Number(selectedBet.amount).toFixed(2)}
            </div>
            <div>
              <strong>Payout:</strong> ₹{Number(selectedBet.payout || 0).toFixed(2)}
            </div>
            <div>
              <strong>Time:</strong> {selectedBet.time}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
