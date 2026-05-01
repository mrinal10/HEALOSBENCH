"use client";

import { useRouter } from "next/navigation";
import NewRunButton from "./new-run-button";

export default function RunsHeader() {
  const router = useRouter();

  const handleRunCreated = () => {
    router.refresh();
  };

  return (
    <div className="flex items-center justify-between">
      <div>
        <h1 className="text-xl font-semibold">Runs</h1>
        <p className="mt-1 text-sm text-muted-foreground">Live progress updates stream in while runs are active.</p>
      </div>
      <NewRunButton onRunCreated={handleRunCreated} />
    </div>
  );
}