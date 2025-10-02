"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import confetti from "canvas-confetti";

type Difficulty = "easy" | "medium" | "hard" | "any";
type QType = "multiple" | "boolean" | "any";
type Category = { id: number; name: string };

export default function Home() {
  const router = useRouter();

  // form state
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number>(0); // 0 = Any Category
  const [difficulty, setDifficulty] = useState<Difficulty>("any");
  const [type, setType] = useState<QType>("any"); // allow "any"
  const [amount, setAmount] = useState<number>(10);
  const [starting, setStarting] = useState(false);

  // load categories
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("https://opentdb.com/api_category.php", {
          cache: "no-store",
        });
        const data: { trivia_categories?: Category[] } = await res.json();
        setCategories(data.trivia_categories ?? []);
      } catch {
        setCategories([]);
      }
    })();
  }, []);

  const start = () => {
    if (starting) return;
    setStarting(true);
    confetti({
      particleCount: 120,
      spread: 70,
      origin: { y: 0.7 },
    });

    setTimeout(() => {
      const params = new URLSearchParams({
        difficulty,
        type,
        amount: String(amount),
      });
      if (categoryId > 0) params.set("category", String(categoryId));
      router.push(`/play?${params.toString()}`);
    }, 800); // slight delay to see confetti
  };

  return (
    <main className="relative min-h-[100dvh] px-4 py-10 overflow-hidden grid place-items-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950">
      {/* Spotlights above bg, below content */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="spotlight spotlight-1" />
        <div className="spotlight spotlight-2" />
        <div className="spotlight spotlight-3" />
        {/* subtle stage halo */}
        <div className="absolute inset-0 bg-[radial-gradient(60%_40%_at_50%_0%,rgba(255,255,255,0.10),transparent)]" />
      </div>

      {/* Content */}
      <div className="relative z-10 w-full max-w-3xl">
        <div className="glass-card">
          <div className="px-6 pt-8 pb-4">
            <h1 className="text-center text-4xl md:text-5xl font-extrabold tracking-tight">
              <span className="title-gradient title-glow title-shimmer">
                Ultimate Trivia Challenge
              </span>
            </h1>
          </div>

          <div className="border-t border-white/10" />

          <div className="px-6 py-6">
            {/* 2-column layout on md+, stacked on mobile */}
            <div className="grid gap-6 md:grid-cols-2">
              {/* Category */}
              <div className="space-y-2">
                <label className="text-white/80">Category</label>
                <Select
                  value={String(categoryId)}
                  onValueChange={(v) => setCategoryId(Number(v))}
                >
                  <SelectTrigger className="bg-black/40 border-white/15 text-white">
                    <SelectValue placeholder="Any Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Any Category</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-white/50">
                  Leave as “Any” for a mix of topics.
                </p>
              </div>

              {/* Type */}
              <div className="space-y-2">
                <label className="text-white/80">Question Type</label>
                <Select value={type} onValueChange={(v: QType) => setType(v)}>
                  <SelectTrigger className="bg-black/40 border-white/15 text-white">
                    <SelectValue placeholder="Pick type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any</SelectItem>
                    <SelectItem value="multiple">Multiple Choice</SelectItem>
                    <SelectItem value="boolean">True / False</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-white/50">
                  “Any” mixes multiple choice and true/false.
                </p>
              </div>

              {/* Difficulty */}
              <div className="space-y-2">
                <label className="text-white/80">Difficulty</label>
                <Select
                  value={difficulty}
                  onValueChange={(v: Difficulty) => setDifficulty(v)}
                >
                  <SelectTrigger className="bg-black/40 border-white/15 text-white">
                    <SelectValue placeholder="Pick difficulty" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any</SelectItem>
                    <SelectItem value="easy">Easy</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="hard">Hard</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-white/50">
                  “Any” includes varied difficulty levels.
                </p>
              </div>

              {/* Amount */}
              <div className="space-y-2">
                <label className="text-white/80">Number of Questions</label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={amount}
                  onChange={(e) =>
                    setAmount(
                      Math.max(1, Math.min(50, Number(e.target.value || 1)))
                    )
                  }
                  className="bg-black/40 border-white/15 text-white"
                />
                <p className="text-xs text-white/50">
                  Tip: 5–20 keeps the game lively.
                </p>
              </div>
            </div>
          </div>

          <div className="px-6 pb-6">
            <Button
              size="lg"
              className="btn-shine w-full h-12 text-base font-semibold bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={start}
              disabled={starting}
            >
              {starting ? "Starting…" : "Start Trivia!"}
            </Button>
          </div>
        </div>

        <p className="mt-6 text-center text-white/55 text-sm">
          Powered by OpenTDB · Next.js · Tailwind · shadcn/ui
        </p>
      </div>
    </main>
  );
}
