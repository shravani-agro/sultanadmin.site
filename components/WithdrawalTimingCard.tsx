"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Card, Button, Input, Badge, Modal, cn } from "@/components/ui";
import {
  getWithdrawalSettings,
  updateWithdrawalSettings,
  type WithdrawalSettings,
} from "@/lib/admin";
import { parseApiError } from "@/lib/error-parser";
import { toast } from "@/components/Toast";

function format12h(hhmm: string): string {
  const parts = (hhmm || "").split(":");
  if (parts.length !== 2) return hhmm;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return hhmm;
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

const TIMING_PRESETS = [
  { label: "8 AM – 11 PM (Default)", start: "08:00", end: "23:00" },
  { label: "9 AM – 9 PM", start: "09:00", end: "21:00" },
  { label: "10 AM – 10 PM", start: "10:00", end: "22:00" },
  { label: "8 AM – 8 PM", start: "08:00", end: "20:00" },
];

interface WithdrawalTimingCardProps {
  variant?: "card" | "banner";
  onSaved?: (settings: WithdrawalSettings) => void;
}

export function WithdrawalTimingCard({
  variant = "card",
  onSaved,
}: WithdrawalTimingCardProps) {
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("23:00");
  const [minAmount, setMinAmount] = useState("500");
  const [maxPerDay, setMaxPerDay] = useState("50000");
  const [maxCountPerDay, setMaxCountPerDay] = useState("3");
  const [feePercent, setFeePercent] = useState("0");
  const [isOpenNow, setIsOpenNow] = useState<boolean>(true);
  const [currentIstLabel, setCurrentIstLabel] = useState<string>("");

  const load = useCallback(async () => {
    try {
      const data = await getWithdrawalSettings();
      setEnabled(data.withdrawal_timing_enabled ?? true);
      setStartTime(data.withdrawal_start_time || "08:00");
      setEndTime(data.withdrawal_end_time || "23:00");
      if (data.min_withdrawal_amount !== undefined) {
        setMinAmount(String(data.min_withdrawal_amount));
      }
      if (data.max_withdrawal_per_day !== undefined) {
        setMaxPerDay(String(data.max_withdrawal_per_day));
      }
      if (data.max_withdrawals_per_day !== undefined) {
        setMaxCountPerDay(String(data.max_withdrawals_per_day));
      }
      if (data.withdrawal_fee_percent !== undefined) {
        setFeePercent(String(data.withdrawal_fee_percent));
      }
      if (data.is_open_now !== undefined) {
        setIsOpenNow(Boolean(data.is_open_now));
      }
      if (data.current_ist_label) {
        setCurrentIstLabel(data.current_ist_label);
      }
      setLoaded(true);
    } catch (e: any) {
      setError(parseApiError(e, "Failed to load withdrawal timing"));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await updateWithdrawalSettings({
        withdrawal_timing_enabled: enabled,
        withdrawal_start_time: startTime,
        withdrawal_end_time: endTime,
        min_withdrawal_amount: Number(minAmount) || 500,
        max_withdrawal_per_day: Number(maxPerDay) || 50000,
        max_withdrawals_per_day: Math.max(1, parseInt(maxCountPerDay, 10) || 1),
        withdrawal_fee_percent: Math.max(0, Number(feePercent) || 0),
      });
      setIsOpenNow(Boolean(res.is_open_now));
      if (res.current_ist_label) setCurrentIstLabel(res.current_ist_label);
      toast.success(
        enabled
          ? `Withdrawal timing saved: ${format12h(startTime)} – ${format12h(endTime)} IST`
          : "Withdrawal timing disabled (24×7 withdrawals allowed)"
      );
      setModalOpen(false);
      onSaved?.(res);
    } catch (e: any) {
      const msg = parseApiError(e, "Failed to save withdrawal settings");
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  const windowLabel = `${format12h(startTime)} – ${format12h(endTime)} IST`;

  const editorForm = (
    <form onSubmit={handleSave} className="space-y-4">
      {error && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {/* Enable/Disable Timing Window */}
      <div className="flex items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850/70">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              Daily Withdrawal Time Window (IST)
            </span>
            <Badge color={!enabled ? "blue" : isOpenNow ? "emerald" : "rose"}>
              {!enabled
                ? "24×7 OPEN"
                : isOpenNow
                ? "🟢 OPEN NOW"
                : "🔴 CLOSED NOW"}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {enabled
              ? `Users can request withdrawals only between ${windowLabel}${currentIstLabel ? ` (Current IST: ${currentIstLabel})` : ""}.`
              : "Timing restriction is OFF — users can submit withdrawal requests anytime (24×7)."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => setEnabled(!enabled)}
          className={cn(
            "relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
            enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
          )}
        >
          <span
            className={cn(
              "pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out",
              enabled ? "translate-x-5" : "translate-x-0"
            )}
          />
        </button>
      </div>

      {/* Start & End Time Pickers */}
      <div className={cn("grid grid-cols-1 sm:grid-cols-2 gap-4", !enabled && "opacity-60")}>
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Opening Time (Start IST)
            </label>
            <Badge color="brand">{format12h(startTime)}</Badge>
          </div>
          <Input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            required
          />
          <p className="text-[11px] text-slate-400">Default: 08:00 AM IST</p>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Closing Time (End IST)
            </label>
            <Badge color="amber">{format12h(endTime)}</Badge>
          </div>
          <Input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            required
          />
          <p className="text-[11px] text-slate-400">Default: 11:00 PM IST</p>
        </div>
      </div>

      {/* Quick Timing Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-slate-500 mr-1">Quick Presets:</span>
        {TIMING_PRESETS.map((p) => {
          const active = enabled && startTime === p.start && endTime === p.end;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setEnabled(true);
                setStartTime(p.start);
                setEndTime(p.end);
              }}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-semibold border transition-all",
                active
                  ? "bg-brand-600 text-white border-brand-600 shadow-xs"
                  : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-brand-400"
              )}
            >
              {p.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setEnabled(false)}
          className={cn(
            "px-3 py-1 rounded-full text-xs font-semibold border transition-all",
            !enabled
              ? "bg-sky-600 text-white border-sky-600 shadow-xs"
              : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400"
          )}
        >
          24×7 Always Open
        </button>
      </div>

      {/* Withdrawal Amount & Daily Frequency Rules */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Min Withdrawal (₹)
          </label>
          <Input
            type="number"
            min="1"
            value={minAmount}
            onChange={(e) => setMinAmount(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Max Daily Total (₹)
          </label>
          <Input
            type="number"
            min="1"
            value={maxPerDay}
            onChange={(e) => setMaxPerDay(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Requests / Day
          </label>
          <Input
            type="number"
            min="1"
            max="50"
            value={maxCountPerDay}
            onChange={(e) => setMaxCountPerDay(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
            Fee (%)
          </label>
          <Input
            type="number"
            min="0"
            max="50"
            step="0.5"
            value={feePercent}
            onChange={(e) => setFeePercent(e.target.value)}
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        {variant === "banner" && (
          <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={saving || !loaded}
          className="bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold shadow-sm"
        >
          {saving ? "Saving..." : "Save Withdrawal Timing & Limits"}
        </Button>
      </div>
    </form>
  );

  if (variant === "banner") {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="text-base">⏰</span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  Withdrawal Timing (IST):
                </span>
                <Badge color={!enabled ? "blue" : isOpenNow ? "emerald" : "rose"}>
                  {!enabled
                    ? "24×7 Open"
                    : isOpenNow
                    ? `🟢 OPEN (${windowLabel})`
                    : `🔴 CLOSED (${windowLabel})`}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Min ₹{minAmount} • Max ₹{Number(maxPerDay || 0).toLocaleString("en-IN")}/day • Up to {maxCountPerDay} req/day
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => setModalOpen(true)}>
            ⚙️ Change Timing & Limits
          </Button>
        </div>

        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="⏰ Withdrawal Timing & Limits (IST)"
        >
          {editorForm}
        </Modal>
      </>
    );
  }

  return (
    <Card
      title="⏰ Withdrawal Timing & Limits (IST)"
      subtitle="Control the daily IST hours when users can submit withdrawal requests (default 8:00 AM – 11:00 PM IST) along with daily withdrawal limits."
    >
      {editorForm}
    </Card>
  );
}
