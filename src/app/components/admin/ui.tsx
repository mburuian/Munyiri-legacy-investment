// src/components/admin/ui.tsx
"use client";

import { memo } from "react";
import { Loader2 } from "lucide-react";

export const Card = memo(function Card({
  children, className = "",
}: { children: React.ReactNode; className?: string }) {
  return <div className={`admin-card p-5 ${className}`}>{children}</div>;
});

export const PageHeader = memo(function PageHeader({
  title, subtitle, actions,
}: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
});

export const KpiCard = memo(function KpiCard({
  label, value, icon: Icon, delta, deltaLabel, tone = "neutral",
}: {
  label: string;
  value: string;
  icon: React.ElementType;
  delta?: number;
  deltaLabel?: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "accent";
}) {
  const toneMap = {
    neutral: "text-slate-600 bg-slate-100",
    success: "text-emerald-600 bg-emerald-50",
    warning: "text-amber-600 bg-amber-50",
    danger:  "text-rose-600 bg-rose-50",
    accent:  "text-blue-600 bg-blue-50",
  }[tone];

  return (
    <div className="admin-card p-5">
      <div className="flex items-start justify-between mb-3">
        <span className="text-sm font-medium text-slate-500">{label}</span>
        <div className={`p-2 rounded-lg ${toneMap}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <p className="text-2xl font-semibold text-slate-900">{value}</p>
      {delta !== undefined && (
        <p className={`text-xs mt-2 flex items-center gap-1 ${
          delta >= 0 ? "text-emerald-600" : "text-rose-600"
        }`}>
          {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}%
          {deltaLabel && <span className="text-slate-400 ml-1">{deltaLabel}</span>}
        </p>
      )}
    </div>
  );
});

export const StatusBadge = memo(function StatusBadge({ status }: { status: string }) {
  const s = (status || "").toUpperCase();
  const map: Record<string, string> = {
    AVAILABLE:     "bg-emerald-50 text-emerald-700 border-emerald-200",
    ASSIGNED:      "bg-blue-50 text-blue-700 border-blue-200",
    ON_TRIP:       "bg-cyan-50 text-cyan-700 border-cyan-200",
    MAINTENANCE:   "bg-amber-50 text-amber-700 border-amber-200",
    OUT_OF_SERVICE:"bg-rose-50 text-rose-700 border-rose-200",
    RETIRED:       "bg-slate-100 text-slate-600 border-slate-200",
    ACTIVE:        "bg-emerald-50 text-emerald-700 border-emerald-200",
    INACTIVE:      "bg-slate-100 text-slate-600 border-slate-200",
    PENDING:       "bg-amber-50 text-amber-700 border-amber-200",
    APPROVED:      "bg-emerald-50 text-emerald-700 border-emerald-200",
    REJECTED:      "bg-rose-50 text-rose-700 border-rose-200",
    CONFIRMED:     "bg-emerald-50 text-emerald-700 border-emerald-200",
    PAID:          "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${
      map[s] || "bg-slate-100 text-slate-600 border-slate-200"
    }`}>
      {s.replace(/_/g, " ")}
    </span>
  );
});

export const EmptyState = memo(function EmptyState({
  icon: Icon, title, description, action,
}: {
  icon: React.ElementType; title: string; description?: string; action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
        <Icon className="w-6 h-6 text-slate-400" />
      </div>
      <p className="text-sm font-medium text-slate-700">{title}</p>
      {description && <p className="text-xs text-slate-500 mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
});

export const LoadingState = memo(function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-12 text-slate-500">
      <Loader2 className="w-5 h-5 animate-spin mr-2" />
      <span className="text-sm">{label}</span>
    </div>
  );
});

export const ErrorState = memo(function ErrorState({
  message, onRetry,
}: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="w-12 h-12 rounded-full bg-rose-50 flex items-center justify-center mb-3">
        <span className="text-rose-600 text-xl font-bold">!</span>
      </div>
      <p className="text-sm font-medium text-slate-700">Something went wrong</p>
      <p className="text-xs text-slate-500 mt-1 max-w-sm">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-4 px-3 py-1.5 text-sm bg-slate-900 text-white rounded-md hover:bg-slate-800"
        >
          Try again
        </button>
      )}
    </div>
  );
});