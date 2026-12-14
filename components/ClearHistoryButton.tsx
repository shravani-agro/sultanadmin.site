"use client";

import React, { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { toast } from "@/components/Toast";
import { parseApiError } from "@/lib/error-parser";

export type ClearHistoryResult = {
  status?: string;
  deleted_rounds?: number;
  deleted_bets?: number;
};

interface ClearHistoryButtonProps {
  clearType: "rounds" | "bets";
  label: string;
  confirmTitle: string;
  confirmDescription: string;
  onClear: () => Promise<ClearHistoryResult>;
  onCleared?: () => Promise<unknown> | void;
  disabled?: boolean;
  className?: string;
}

export function ClearHistoryButton({
  clearType,
  label,
  confirmTitle,
  confirmDescription,
  onClear,
  onCleared,
  disabled = false,
  className = "",
}: ClearHistoryButtonProps) {
  const [open, setOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const handleConfirm = async () => {
    setClearing(true);
    try {
      const res = await onClear();
      const deletedRounds = Number(res?.deleted_rounds ?? 0);
      const deletedBets = Number(res?.deleted_bets ?? 0);
      const summary =
        clearType === "rounds"
          ? deletedRounds === 0 && deletedBets === 0
            ? "No settled rounds to clear"
            : `Cleared ${deletedRounds} settled round(s)${deletedBets > 0 ? ` and ${deletedBets} bet(s)` : ""}`
          : deletedBets === 0
            ? "No settled bets to clear"
            : `Cleared ${deletedBets} settled bet(s)`;
      toast.success(summary);
      setOpen(false);
      await onCleared?.();
    } catch (err: any) {
      toast.error(parseApiError(err));
    } finally {
      setClearing(false);
    }
  };

  return (
    <>
      <Button
        variant="danger"
        size="sm"
        disabled={disabled || clearing}
        onClick={() => setOpen(true)}
        className={`flex items-center gap-1.5 ${className}`}
      >
        <Trash2 className="w-3.5 h-3.5" />
        {label}
      </Button>

      <Modal
        open={open}
        onClose={() => {
          if (!clearing) setOpen(false);
        }}
        title={confirmTitle}
        description={confirmDescription}
        size="sm"
      >
        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
            This action cannot be undone. Currently open or live rounds and pending bets are automatically preserved.
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={clearing}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={clearing}
              onClick={handleConfirm}
            >
              Confirm Clear
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
