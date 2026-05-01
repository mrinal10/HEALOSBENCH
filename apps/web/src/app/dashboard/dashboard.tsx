"use client";

import Link from "next/link";

export default function Dashboard() {
  return (
    <main className="mx-auto mt-4 w-full max-w-5xl p-2">
      <div className="grid gap-3 md:grid-cols-3">
        <Link className="rounded-md border p-4 hover:bg-muted/40" href="/runs">
          <p className="text-sm font-medium">Runs</p>
          <p className="text-xs text-muted-foreground">View all eval runs and metrics</p>
        </Link>
        <Link className="rounded-md border p-4 hover:bg-muted/40" href="/compare">
          <p className="text-sm font-medium">Compare</p>
          <p className="text-xs text-muted-foreground">Compare two runs field-by-field</p>
        </Link>
        <Link className="rounded-md border p-4 hover:bg-muted/40" href="/">
          <p className="text-sm font-medium">Home</p>
          <p className="text-xs text-muted-foreground">Back to main landing page</p>
        </Link>
      </div>
    </main>
  );
}
