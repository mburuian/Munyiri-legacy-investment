// src/app/dashboards/admin/expenses/page.tsx
import { Suspense } from "react";
import ExpensesContent from "./expenses-content";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-sm text-slate-500">
          Loading expenses…
        </div>
      }
    >
      <ExpensesContent />
    </Suspense>
  );
}