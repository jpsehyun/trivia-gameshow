// src/app/play/page.tsx
import { Suspense } from "react";
import PlayClient from "./PlayClient";

export default function Page() {
  return (
    <Suspense fallback={<main className="min-h-[100dvh] grid place-items-center text-white">Loading…</main>}>
      <PlayClient />
    </Suspense>
  );
}