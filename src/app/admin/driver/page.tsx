import { Suspense } from "react";
import DriverContent from "./DriverContent";

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-sm text-slate-500">
          Loading driver…
        </div>
      }
    >
      <DriverContent />
    </Suspense>
  );
}