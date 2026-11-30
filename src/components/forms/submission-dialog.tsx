"use client";

import { CircleAlert } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface SubmissionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  summary: Array<{ label: string; value: string }>;
  warning?: string;
  onConfirm: () => void;
}

/**
 * Final review step before a visitor submits a report or claim. The submit
 * button is intentionally separate from the native form action so that the
 * visitor can reread the summary first.
 */
export function SubmissionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  summary,
  warning,
  onConfirm,
}: SubmissionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <dl className="grid gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
          {summary.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-xs text-muted-foreground">
                {row.label}
              </dt>
              <dd className="min-w-0 text-right text-xs font-medium break-words">
                {row.value || "—"}
              </dd>
            </div>
          ))}
        </dl>

        {warning && (
          <p className="flex items-start gap-2 rounded-lg bg-[#fff6e5] px-3 py-2.5 text-xs leading-relaxed text-[#8a5a00]">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {warning}
          </p>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Periksa lagi
          </Button>
          <Button type="button" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
