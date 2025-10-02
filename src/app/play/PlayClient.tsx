"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchTriviaResilient, TriviaResult } from "@/lib/trivia";

export default function PlayClient() {
  const router = useRouter();
  const sp = useSearchParams();

  // Read settings (supporting "any")
  const difficulty = (sp.get("difficulty") || "any") as
    | "easy"
    | "medium"
    | "hard"
    | "any";
  const type = (sp.get("type") || "any") as "multiple" | "boolean" | "any";
  const amount = Math.max(1, Math.min(50, Number(sp.get("amount") || 10)));
  const categoryParam = Number(sp.get("category") || 0); // 0 = Any Category

  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState<TriviaResult[]>([]);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [relaxedNote, setRelaxedNote] = useState<string | null>(null);

  // Load questions (resilient)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data: qs, relaxedNote } = await fetchTriviaResilient(
          amount,
          difficulty,
          type,
          categoryParam
        );
        if (!cancelled) {
          setQuestions(qs);
          setIdx(0);
          setSelected(null);
          setScore(0);
          setRelaxedNote(relaxedNote);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [amount, difficulty, type, categoryParam]);

  const q = questions[idx];

  const progress = useMemo(() => {
    const total = Math.max(1, questions.length);
    const answered = Math.min(idx, total);
    return (answered / total) * 100;
  }, [idx, questions.length]);

  const choose = (ans: string) => {
    if (!q || selected) return; // lock after pick
    setSelected(ans);
    if (ans === q.correct) setScore((s) => s + 1);
  };

  const next = () => {
    if (idx < questions.length - 1) {
      setIdx((i) => i + 1);
      setSelected(null);
    } else {
      alert(`Game over! You scored ${score}/${questions.length}.`);
      router.push("/");
    }
  };

  // Loading UI
  if (loading) {
    return (
      <main className="min-h-[100dvh] grid place-items-center px-4 py-10 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950">
        <Card className="w-full max-w-3xl border border-white/20 bg-white/10 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-center text-white">
              Loading trivia…
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-24 w-full" />
            <div className="grid gap-3 md:grid-cols-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  // Empty state
  if (!q) {
    return (
      <main className="min-h-[100dvh] grid place-items-center px-4 py-10 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950">
        <Card className="w-full max-w-xs border border-white/20 bg-white/10 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-center text-white">
              No questions found
            </CardTitle>
          </CardHeader>
          <CardContent className="text-center">
            <Button onClick={() => router.push("/")}>Go back</Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const isBoolean = q.type === "boolean";

  return (
    <main className="min-h-[100dvh] px-4 py-8 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950">
      <div className="mx-auto max-w-4xl">
        {/* Header row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="bg-white/80">
              Category
            </Badge>
            <span className="text-white/90">{q.category}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge className="uppercase">
              {difficulty === "any" ? "Any Difficulty" : difficulty}
            </Badge>
            <Badge variant="outline" className="border-white/20 text-white/80">
              {type === "any"
                ? "Any Type"
                : isBoolean
                ? "True/False"
                : "Multiple"}
            </Badge>
            <Badge variant="secondary" className="bg-white/80">
              Score: {score}
            </Badge>
          </div>
        </div>

        <div className="mt-4">
          <Progress value={progress} className="h-2 bg-white/10" />
          <div className="mt-2 text-right text-xs text-white/80">
            Question {idx + 1} / {questions.length}
          </div>
          {relaxedNote && (
            <div className="mt-2 text-xs text-white/60">{relaxedNote}</div>
          )}
        </div>

        {/* Question card */}
        <Card className="mt-6 border border-white/20 bg-white/10 backdrop-blur">
          <CardHeader>
            <CardTitle className="text-xl md:text-2xl text-white">
              {q.question}
            </CardTitle>
          </CardHeader>
          <Separator className="opacity-20" />
          <CardContent className="mt-6 text-white space-y-6">
            <div
              className={`grid gap-3 ${
                isBoolean ? "md:grid-cols-2" : "md:grid-cols-2"
              }`}
            >
              {q.answers.map((ans) => {
                const isPicked = selected === ans;
                const isCorrect = Boolean(selected) && ans === q.correct;
                const isWrongPicked =
                  Boolean(selected) && isPicked && ans !== q.correct;

                return (
                  <Button
                    key={ans}
                    onClick={() => choose(ans)}
                    className={[
                      "h-auto min-h-14 justify-start text-base md:text-lg text-white border text-left whitespace-normal break-words px-4 py-3",
                      isCorrect
                        ? "bg-green-600 border-green-700"
                        : isWrongPicked
                        ? "bg-red-600 border-red-700"
                        : "bg-white/10 hover:bg-white/20 border-white/10",
                      selected ? "cursor-default" : "cursor-pointer",
                    ].join(" ")}
                    disabled={Boolean(selected)}
                  >
                    {ans}
                  </Button>
                );
              })}
            </div>

            {/* Action row */}
            <div className="mt-6 flex items-center justify-between">
              <Button variant="ghost" onClick={() => router.push("/")}>
                ← Quit
              </Button>
              <Button onClick={next} disabled={!selected}>
                {idx < questions.length - 1 ? "Next ▶" : "Finish 🎉"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
