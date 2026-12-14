"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  Card,
  Button,
  Input,
  Select,
  Badge,
  Modal,
  Spinner,
  ErrorMsg,
  PageHeader,
  TimePicker,
} from "@/components/ui";
import { toast } from "@/components/Toast";
import { parseApiError } from "@/lib/error-parser";
import {
  listMarkets,
  softDeleteMarket,
  createMarket,
  updateMarket,
  reorderMarkets,
} from "@/lib/admin";

function subtractMinutes(timeStr: string, mins: number = 5): string {
  if (!timeStr) return "";
  const parts = timeStr.split(":");
  if (parts.length < 2) return timeStr;
  let h = parseInt(parts[0], 10);
  let m = parseInt(parts[1], 10);
  if (isNaN(h) || isNaN(m)) return timeStr;
  m -= mins;
  if (m < 0) {
    m += 60;
    h -= 1;
    if (h < 0) h += 24;
  }
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export default function MarketsPage() {
  const [markets, setMarkets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState<any>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [orderChanged, setOrderChanged] = useState(false);

  const dragItem = useRef<number | null>(null);
  const dragOverItem = useRef<number | null>(null);

  const [formData, setFormData] = useState({
    name: "",
    market_type: "regular",
    game_days: "Mon-Sat",
    open_time: "",
    close_time: "",
    open_bid_time: "",
    close_bid_time: "",
    auto_fetch: true,
    auto_calc_bid_times: true,
    sequence_number: 0,
    holiday_status: false,
    holiday_status_dpsara: false,
    holiday_status_mahadev: false,
    schedules: [] as { result_time: string; session_label: string }[],
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listMarkets({});
      const list = Array.isArray(data) ? data : [];
      setMarkets(
        list
          .filter(
            (m: any) =>
              m.is_active !== false &&
              m.is_active !== 0 &&
              m.market_type !== "starline" &&
              m.market_type !== "jackpot" &&
              !m.is_starline &&
              !m.is_jackpot
          )
          .sort((a: any, b: any) => (a.sequence_number || 0) - (b.sequence_number || 0))
      );
      setOrderChanged(false);
    } catch (e: any) {
      setError(parseApiError(e, "Failed to load markets"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setFormData({
      name: "",
      market_type: "regular",
      game_days: "Mon-Sat",
      open_time: "",
      close_time: "",
      open_bid_time: "",
      close_bid_time: "",
      auto_fetch: true,
      auto_calc_bid_times: true,
      sequence_number: markets.length + 1,
      holiday_status: false,
      holiday_status_dpsara: false,
      holiday_status_mahadev: false,
      schedules: [],
    });
    setEdit({ isNew: true });
  }

  function openEdit(m: any) {
    const oTime = (m.open_time || "").substring(0, 5);
    const cTime = (m.close_time || "").substring(0, 5);
    const oBid = m.open_bid_time ? (m.open_bid_time || "").substring(0, 5) : subtractMinutes(oTime, 5);
    const cBid = m.close_bid_time ? (m.close_bid_time || "").substring(0, 5) : subtractMinutes(cTime, 5);
    setFormData({
      name: m.name || "",
      market_type: m.market_type || "regular",
      game_days: m.game_days || "Mon-Sat",
      open_time: oTime,
      close_time: cTime,
      open_bid_time: oBid,
      close_bid_time: cBid,
      auto_fetch: m.auto_fetch !== false,
      auto_calc_bid_times: false,
      sequence_number: m.sequence_number || 0,
      holiday_status: m.holiday_status || false,
      holiday_status_dpsara: m.holiday_status_dpsara ?? m.holiday_status ?? false,
      holiday_status_mahadev: m.holiday_status_mahadev ?? m.holiday_status ?? false,
      schedules: m.schedules || [],
    });
    setEdit(m);
  }

  async function saveMarket(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload: any = {
        name: formData.name,
        market_type: formData.market_type,
        game_days: formData.game_days,
        open_time: formData.open_time || null,
        close_time: formData.close_time || null,
        open_bid_time: formData.open_bid_time || (formData.open_time ? subtractMinutes(formData.open_time, 5) : null),
        close_bid_time: formData.close_bid_time || (formData.close_time ? subtractMinutes(formData.close_time, 5) : null),
        auto_fetch: formData.auto_fetch,
        sequence_number: Number(formData.sequence_number),
        holiday_status: formData.holiday_status_dpsara && formData.holiday_status_mahadev,
        holiday_status_dpsara: formData.holiday_status_dpsara,
        holiday_status_mahadev: formData.holiday_status_mahadev,
      };

      if (formData.market_type === "starline") {
        payload.schedules = formData.schedules;
      }

      if (edit?.isNew) {
        await createMarket(payload);
        toast.success("Market created successfully");
      } else {
        await updateMarket(edit.id, payload);
        toast.success("Market updated successfully");
      }
      setEdit(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Error saving market");
    }
  }

  async function confirmRemove() {
    if (!confirmDelete) return;
    try {
      await softDeleteMarket(confirmDelete.id);
      toast.success("Market deleted successfully from database");
      setConfirmDelete(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Error removing market");
    }
  }

  function addSchedule() {
    setFormData({
      ...formData,
      schedules: [...formData.schedules, { result_time: "", session_label: "" }],
    });
  }

  function removeSchedule(idx: number) {
    const newSchedules = [...formData.schedules];
    newSchedules.splice(idx, 1);
    setFormData({ ...formData, schedules: newSchedules });
  }

  function updateSchedule(idx: number, field: string, val: string) {
    const newSchedules = [...formData.schedules];
    (newSchedules[idx] as any)[field] = val;
    setFormData({ ...formData, schedules: newSchedules });
  }

  const handleDragStart = (e: React.DragEvent, index: number) => {
    dragItem.current = index;
  };

  const handleDragEnter = (e: React.DragEvent, index: number) => {
    dragOverItem.current = index;
  };

  const handleDragEnd = () => {
    if (
      dragItem.current !== null &&
      dragOverItem.current !== null &&
      dragItem.current !== dragOverItem.current
    ) {
      const _markets = [...markets];
      const draggedItemContent = _markets.splice(dragItem.current, 1)[0];
      _markets.splice(dragOverItem.current, 0, draggedItemContent);
      setMarkets(_markets);
      setOrderChanged(true);
    }
    dragItem.current = null;
    dragOverItem.current = null;
  };

  const saveOrder = async () => {
    setIsReordering(true);
    try {
      const payload = markets.map((m, idx) => ({ id: m.id, sequence_number: idx + 1 }));
      await reorderMarkets(payload);
      toast.success("Markets reordered successfully");
      setOrderChanged(false);
      load();
    } catch (err: any) {
      toast.error("Failed to save reordered markets.");
    } finally {
      setIsReordering(false);
    }
  };

  const toggleBrandHoliday = async (market: any, brand: "dpsara" | "mahadev") => {
    try {
      const currentDp = market.holiday_status_dpsara ?? market.holiday_status ?? false;
      const currentMh = market.holiday_status_mahadev ?? market.holiday_status ?? false;
      const nextDp = brand === "dpsara" ? !currentDp : currentDp;
      const nextMh = brand === "mahadev" ? !currentMh : currentMh;
      const payload =
        brand === "dpsara"
          ? { holiday_status_dpsara: nextDp }
          : { holiday_status_mahadev: nextMh };
      await updateMarket(market.id, payload);
      setMarkets(
        markets.map((m) =>
          m.id === market.id
            ? {
                ...m,
                holiday_status_dpsara: nextDp,
                holiday_status_mahadev: nextMh,
                holiday_status: nextDp && nextMh,
              }
            : m
        )
      );
      toast.success(
        `${brand === "mahadev" ? "Mahadev777" : "DPSara777"} holiday ${
          (brand === "dpsara" ? nextDp : nextMh) ? "enabled" : "disabled"
        } for ${market.name}`
      );
    } catch (err: any) {
      toast.error("Failed to update holiday status");
    }
  };

  const toggleAutoFetch = async (market: any) => {
    try {
      const newStatus = market.auto_fetch === false;
      await updateMarket(market.id, { auto_fetch: newStatus });
      setMarkets(markets.map((m) => (m.id === market.id ? { ...m, auto_fetch: newStatus } : m)));
      toast.success(`${market.name}: Auto result fetching is now ${newStatus ? "ON" : "OFF (Manual Market)"}`);
    } catch (err: any) {
      toast.error("Failed to update auto-fetch setting");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Markets"
        description="Manage market schedules, bid closing times, and auto/manual result fetching"
        actions={
          <Button onClick={openCreate} className="gap-2">
            <span>+</span> Create Market
          </Button>
        }
      />
      <ErrorMsg msg={error} />

      <Card
        title={`${markets.length} active markets`}
        bodyClassName="p-0"
        actions={
          orderChanged ? (
            <Button size="sm" onClick={saveOrder} disabled={isReordering}>
              {isReordering ? "Saving..." : "Save Order"}
            </Button>
          ) : null
        }
      >
        {loading ? (
          <div className="p-8 text-center">
            <Spinner />
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="table-wrap hidden md:block">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-400 border-b border-slate-100 dark:border-slate-800">
                    <th className="py-3 w-8 pl-3"></th>
                    <th className="py-3">ID</th>
                    <th className="py-3">Name</th>
                    <th className="py-3">Type</th>
                    <th className="py-3">Result Fetch</th>
                    <th className="py-3">DPSara Holiday</th>
                    <th className="py-3">Mahadev Holiday</th>
                    <th className="py-3">Open / Close (Bid Times)</th>
                    <th className="py-3 text-right pr-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {markets.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        No active markets found. Click "+ Create Market" to add one.
                      </td>
                    </tr>
                  ) : (
                    markets.map((m, idx) => (
                      <tr
                        key={m.id}
                        className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-move transition-colors"
                        draggable
                        onDragStart={(e) => handleDragStart(e, idx)}
                        onDragEnter={(e) => handleDragEnter(e, idx)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => e.preventDefault()}
                      >
                        <td className="py-3 text-slate-400 pl-3">
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <circle cx="9" cy="12" r="1" />
                            <circle cx="9" cy="5" r="1" />
                            <circle cx="9" cy="19" r="1" />
                            <circle cx="15" cy="12" r="1" />
                            <circle cx="15" cy="5" r="1" />
                            <circle cx="15" cy="19" r="1" />
                          </svg>
                        </td>
                        <td className="py-3 text-slate-400 font-mono text-xs">#{m.id}</td>
                        <td className="py-3 font-semibold text-slate-900 dark:text-slate-100">
                          {m.name}{" "}
                          {(m.holiday_status_dpsara ?? m.holiday_status) && (
                            <Badge color="brand" className="ml-1.5">
                              DP Holiday
                            </Badge>
                          )}
                          {(m.holiday_status_mahadev ?? m.holiday_status) && (
                            <Badge color="amber" className="ml-1.5">
                              MH Holiday
                            </Badge>
                          )}
                        </td>
                        <td className="py-3">
                          <Badge color={m.market_type === "starline" ? "violet" : "slate"}>
                            {m.market_type}
                          </Badge>
                        </td>
                        <td className="py-3">
                          <button
                            type="button"
                            onClick={() => toggleAutoFetch(m)}
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer border ${
                              m.auto_fetch !== false
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20"
                                : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/20"
                            }`}
                            title={`Click to switch between Auto & Manual mode`}
                          >
                            <span
                              className={`inline-block w-2 h-2 rounded-full mr-1.5 ${
                                m.auto_fetch !== false ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                            {m.auto_fetch !== false ? "Auto" : "Manual"}
                          </button>
                        </td>
                        <td className="py-3">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-medium text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              className="w-4 h-4 text-brand-600 bg-gray-100 border-gray-300 rounded focus:ring-brand-500 cursor-pointer"
                              checked={!!(m.holiday_status_dpsara ?? m.holiday_status)}
                              onChange={() => toggleBrandHoliday(m, "dpsara")}
                            />
                            <span>DPSara</span>
                          </label>
                        </td>
                        <td className="py-3">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-medium text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              className="w-4 h-4 text-amber-500 bg-gray-100 border-gray-300 rounded focus:ring-amber-500 cursor-pointer"
                              checked={!!(m.holiday_status_mahadev ?? m.holiday_status)}
                              onChange={() => toggleBrandHoliday(m, "mahadev")}
                            />
                            <span>Mahadev</span>
                          </label>
                        </td>
                        <td className="py-3">
                          <div className="text-xs font-mono text-slate-900 dark:text-slate-100 font-semibold">
                            {m.open_time || "—"} - {m.close_time || "—"}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            Bid: {m.open_bid_time ? m.open_bid_time.substring(0, 5) : subtractMinutes(m.open_time || "", 5)} - {m.close_bid_time ? m.close_bid_time.substring(0, 5) : subtractMinutes(m.close_time || "", 5)}
                          </div>
                        </td>
                        <td className="py-3 text-right pr-3">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => openEdit(m)}>
                              Edit
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => setConfirmDelete(m)}>
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Responsive Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {markets.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No active markets found.
                </div>
              ) : (
                markets.map((m) => (
                  <div key={m.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-400">#{m.id}</span>
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{m.name}</span>
                      </div>
                      <Badge color={m.market_type === "starline" ? "violet" : "slate"}>
                        {m.market_type}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-850 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
                      <div>
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">Open / Close</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {m.open_time || "—"} - {m.close_time || "—"}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-slate-400 uppercase font-semibold">Bid Cutoff</div>
                        <div className="font-mono text-xs text-slate-600 dark:text-slate-300">
                          {m.open_bid_time ? m.open_bid_time.substring(0, 5) : subtractMinutes(m.open_time || "", 5)} - {m.close_bid_time ? m.close_bid_time.substring(0, 5) : subtractMinutes(m.close_time || "", 5)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleAutoFetch(m)}
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            m.auto_fetch !== false
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30"
                          }`}
                        >
                          {m.auto_fetch !== false ? "🟢 Auto ON" : "🟡 Manual"}
                        </button>

                        <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                          <input
                            type="checkbox"
                            className="rounded accent-brand-600"
                            checked={!!(m.holiday_status_dpsara ?? m.holiday_status)}
                            onChange={() => toggleBrandHoliday(m, "dpsara")}
                          />
                          <span>DP Holiday</span>
                        </label>
                        <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                          <input
                            type="checkbox"
                            className="rounded accent-amber-500"
                            checked={!!(m.holiday_status_mahadev ?? m.holiday_status)}
                            onChange={() => toggleBrandHoliday(m, "mahadev")}
                          />
                          <span>MH Holiday</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button size="sm" variant="outline" className="h-7 px-2.5 text-xs" onClick={() => openEdit(m)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="danger" className="h-7 px-2 text-xs" onClick={() => setConfirmDelete(m)}>
                          Delete
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </Card>

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.isNew ? "Create Market" : `Edit Market: ${edit?.name || ""}`}
      >
        {edit && (
          <div className="space-y-5 max-h-[80vh] overflow-y-auto pr-2">
            <form onSubmit={saveMarket} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Game Name</label>
                  <Input
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Market Name"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Game Days</label>
                  <Select
                    value={formData.game_days}
                    onChange={(e) => setFormData({ ...formData, game_days: e.target.value })}
                  >
                    <option value="Mon-Sun">Mon-Sun</option>
                    <option value="Mon-Sat">Mon-Sat</option>
                    <option value="Mon-Fri">Mon-Fri</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Type</label>
                <Select
                  value={formData.market_type}
                  onChange={(e) => setFormData({ ...formData, market_type: e.target.value })}
                >
                  <option value="regular">Regular</option>
                </Select>
              </div>

              {formData.market_type === "regular" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Open Time</label>
                      <TimePicker
                        value={formData.open_time}
                        onChange={(val) => {
                          const updates: any = { open_time: val };
                          if (formData.auto_calc_bid_times) {
                            updates.open_bid_time = subtractMinutes(val, 5);
                          }
                          setFormData({ ...formData, ...updates });
                        }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Close Time</label>
                      <TimePicker
                        value={formData.close_time}
                        onChange={(val) => {
                          const updates: any = { close_time: val };
                          if (formData.auto_calc_bid_times) {
                            updates.close_bid_time = subtractMinutes(val, 5);
                          }
                          setFormData({ ...formData, ...updates });
                        }}
                      />
                    </div>
                  </div>

                  {/* Auto calculate checkbox (by default checked) */}
                  <div className="flex items-center gap-2 pt-1 pb-1">
                    <input
                      type="checkbox"
                      id="auto_calc_bid_times"
                      className="w-4 h-4 text-brand-600 bg-gray-100 border-gray-300 rounded focus:ring-brand-500 cursor-pointer"
                      checked={formData.auto_calc_bid_times}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        const updates: any = { auto_calc_bid_times: checked };
                        if (checked) {
                          if (formData.open_time) updates.open_bid_time = subtractMinutes(formData.open_time, 5);
                          if (formData.close_time) updates.close_bid_time = subtractMinutes(formData.close_time, 5);
                        }
                        setFormData({ ...formData, ...updates });
                      }}
                    />
                    <label htmlFor="auto_calc_bid_times" className="text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer">
                      Auto calculate Bid Times (5 min before Open & Close time)
                    </label>
                  </div>

                  {/* Open Bid Time and Close Bid Time inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 bg-slate-50 dark:bg-slate-850 rounded-xl border border-slate-200 dark:border-slate-800">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Open Bid Time</label>
                        <span className="text-[10px] text-slate-400 font-mono">-5 min</span>
                      </div>
                      <TimePicker
                        value={formData.open_bid_time}
                        onChange={(val) => setFormData({ ...formData, open_bid_time: val, auto_calc_bid_times: false })}
                      />
                      <p className="mt-1 text-[11px] text-slate-500">Results and notifications are respected only after this time</p>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Close Bid Time</label>
                        <span className="text-[10px] text-slate-400 font-mono">-5 min</span>
                      </div>
                      <TimePicker
                        value={formData.close_bid_time}
                        onChange={(val) => setFormData({ ...formData, close_bid_time: val, auto_calc_bid_times: false })}
                      />
                      <p className="mt-1 text-[11px] text-slate-500">Close result and notifications are respected only after this time</p>
                    </div>
                  </div>

                  {/* Auto Fetch / Manual Mode Toggle */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 p-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Result Mode (Auto / Manual Fetching)</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formData.auto_fetch
                            ? "Auto Fetch ON: Results are scraped and declared automatically by the system."
                            : "Manual Market (Auto Fetch OFF): Scraper will NEVER declare results. Admin must declare results manually."}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={formData.auto_fetch ? "primary" : "outline"}
                        onClick={() => setFormData({ ...formData, auto_fetch: !formData.auto_fetch })}
                        className="ml-3 shrink-0"
                      >
                        {formData.auto_fetch ? "Auto Result (ON)" : "Manual Result (OFF)"}
                      </Button>
                    </div>
                  </div>
                </>
              )}

              {formData.market_type === "starline" && (
                <div className="space-y-3 rounded-lg border border-violet-500/20 bg-violet-500/5 p-4">
                  <div className="text-sm font-medium text-violet-300">
                    Multi-result markets don't have Open/Close times like regular markets. Instead, they
                    have multiple Time Slots where results are declared.
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <div className="text-sm font-semibold text-slate-700">Time Slots</div>
                    <Button size="sm" type="button" onClick={addSchedule}>
                      + Add Slot
                    </Button>
                  </div>
                  {formData.schedules.length === 0 && (
                    <div className="text-xs text-slate-400 italic">
                      No time slots added. You can add them now or later.
                    </div>
                  )}
                  {formData.schedules.map((sch, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input
                        value={sch.session_label}
                        onChange={(e) => updateSchedule(i, "session_label", e.target.value)}
                        placeholder="Label (e.g. 10 AM)"
                        className="flex-1"
                      />
                      <TimePicker
                        value={sch.result_time}
                        onChange={(val) => updateSchedule(i, "result_time", val)}
                        className="w-32"
                      />
                      <Button variant="danger" type="button" size="sm" onClick={() => removeSchedule(i)}>
                        Delete
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Sequence Number</label>
                  <Input
                    type="number"
                    value={formData.sequence_number}
                    onChange={(e) =>
                      setFormData({ ...formData, sequence_number: parseInt(e.target.value) || 0 })
                    }
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Per-Brand Holidays</label>
                  <div className="space-y-2">
                    <div className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3">
                      <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 font-medium">
                        👑 DPSara777: {formData.holiday_status_dpsara ? "Holiday" : "Normal"}
                      </span>
                      <div className="ml-auto">
                        <Button
                          type="button"
                          size="sm"
                          variant={formData.holiday_status_dpsara ? "danger" : "outline"}
                          onClick={() =>
                            setFormData({
                              ...formData,
                              holiday_status_dpsara: !formData.holiday_status_dpsara,
                            })
                          }
                        >
                          {formData.holiday_status_dpsara ? "Turn Off" : "Turn On"}
                        </Button>
                      </div>
                    </div>
                    <div className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-3">
                      <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 font-medium">
                        🔱 Mahadev777: {formData.holiday_status_mahadev ? "Holiday" : "Normal"}
                      </span>
                      <div className="ml-auto">
                        <Button
                          type="button"
                          size="sm"
                          variant={formData.holiday_status_mahadev ? "danger" : "outline"}
                          onClick={() =>
                            setFormData({
                              ...formData,
                              holiday_status_mahadev: !formData.holiday_status_mahadev,
                            })
                          }
                        >
                          {formData.holiday_status_mahadev ? "Turn Off" : "Turn On"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Button type="submit" className="w-full">
                  Save Market
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>

      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="Delete Market"
        description={confirmDelete?.name}
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          This will permanently delete the market and all associated data from the database. Are you sure
          you want to continue?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirmRemove}>
            Permanently Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}