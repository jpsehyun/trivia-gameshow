// src/lib/trivia.ts

// ---------- Types ----------
export type TriviaItem = {
  category: string;
  difficulty: "easy" | "medium" | "hard";
  type: "multiple" | "boolean";
  question: string;
  correct_answer: string;
  incorrect_answers: string[];
};

export type TriviaResult = {
  question: string;
  answers: string[];
  correct: string;
  category: string;
  difficulty: TriviaItem["difficulty"];
  type: TriviaItem["type"];
};

// ---------- Helpers ----------
export function decodeEntities(html: string): string {
  if (typeof window === "undefined") return html;
  const txt = document.createElement("textarea");
  txt.innerHTML = html;
  return txt.value;
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function uniqueOrder<T>(list: T[], keyer?: (v: T) => string): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const v of list) {
    const k = keyer ? keyer(v) : (typeof v === "string" ? v : JSON.stringify(v));
    if (!seen.has(k)) {
      seen.add(k);
      out.push(v);
    }
  }
  return out;
}

// ---- Normalizers (important to avoid “0 results” from casing/format) ----
function normalizeDifficulty(d?: string | null): "easy" | "medium" | "hard" | "any" {
  const v = (d ?? "any").toLowerCase();
  return v === "easy" || v === "medium" || v === "hard" ? v : "any";
}
function normalizeType(t?: string | null): "multiple" | "boolean" | "any" {
  const v = (t ?? "any").toLowerCase();
  return v === "multiple" || v === "boolean" ? v : "any";
}
function normalizeCategoryId(c?: number | string | null): number | 0 {
  const n = typeof c === "string" ? Number(c) : (c ?? 0);
  return Number.isFinite(n) && (n as number) > 0 ? (n as number) : 0;
}

type FetchOpts = {
  amount: number;
  difficulty: "easy" | "medium" | "hard" | "any";
  type: "multiple" | "boolean" | "any";
  categoryId?: number; // 0/undefined => Any
};

function mapItems(items: TriviaItem[]): TriviaResult[] {
  return items.map((q) => {
    const correct = decodeEntities(q.correct_answer);
    const incorrect = q.incorrect_answers.map(decodeEntities);
    const answers = shuffle(uniqueOrder([correct, ...incorrect]));
    return {
      question: decodeEntities(q.question),
      answers,
      correct,
      category: q.category,
      difficulty: q.difficulty,
      type: q.type,
    };
  });
}

async function callOpenTDB(opts: FetchOpts): Promise<{ results: TriviaItem[] }> {
  const url = new URL("https://opentdb.com/api.php");
  url.searchParams.set("amount", String(opts.amount));
  if (opts.difficulty !== "any") url.searchParams.set("difficulty", opts.difficulty);
  if (opts.type !== "any") url.searchParams.set("type", opts.type);
  if (opts.categoryId && opts.categoryId > 0) url.searchParams.set("category", String(opts.categoryId));

  try {
    const res = await fetch(url.toString(), { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { results?: TriviaItem[] };
    return { results: Array.isArray(data.results) ? data.results : [] };
  } catch {
    return { results: [] };
  }
}

async function getCategories(): Promise<Array<{ id: number; name: string }>> {
  try {
    const res = await fetch("https://opentdb.com/api_category.php", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { trivia_categories?: Array<{ id: number; name: string }> };
    return data.trivia_categories ?? [];
  } catch {
    return [];
  }
}

// ---------- Pooling / Top-up across the allowed search space ----------
type Space = {
  cats: Array<{ id: number; name?: string }>;
  diffs: Array<"easy" | "medium" | "hard">;
  types: Array<"multiple" | "boolean">;
};

/**
 * Try to gather up to `target` items by iterating the allowed space (only varying fields set to "any").
 * We dedupe by raw question text. We cap total requests to avoid runaway loops.
 */
async function gatherAcrossSpace(
  base: FetchOpts,
  space: Space,
  target: number,
  firstBatch?: TriviaItem[],
  maxTotalRequests = 30
): Promise<TriviaItem[]> {
  const key = (it: TriviaItem) => it.question;
  let pool = uniqueOrder(firstBatch ?? [], key);

  // quick exit
  if (pool.length >= target) return pool.slice(0, target);

  // Build a round-robin queue of combinations.
  const combos: Array<{ id: number; diff: "easy" | "medium" | "hard"; ty: "multiple" | "boolean" }> = [];
  for (const c of space.cats) for (const d of space.diffs) for (const t of space.types) {
    combos.push({ id: c.id, diff: d, ty: t });
  }

  // Shuffle to avoid same ordering every time when "any".
  for (let i = combos.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [combos[i], combos[j]] = [combos[j], combos[i]];
  }

  let reqs = 0;
  let idx = 0;

  while (pool.length < target && reqs < maxTotalRequests && combos.length > 0) {
    const { id, diff, ty } = combos[idx % combos.length];
    const need = Math.min(50, target - pool.length);

    const attempt: FetchOpts = {
      amount: need,
      categoryId: id,
      difficulty: base.difficulty === "any" ? diff : base.difficulty,
      type: base.type === "any" ? ty : base.type,
    };

    // If user fixed category, keep it; otherwise vary.
    if (base.categoryId && base.categoryId > 0) attempt.categoryId = base.categoryId;

    const { results } = await callOpenTDB(attempt);
    pool = uniqueOrder(pool.concat(results), key);

    reqs++;
    idx++;

    // If we got nothing from this combo, drop it to avoid spinning on dead combos.
    if (results.length === 0) {
      combos.splice((idx - 1) % Math.max(1, combos.length), 1);
      if (combos.length === 0) break;
      // don't increment idx further here; continue with new list
    }
  }

  return pool.slice(0, target);
}

/**
 * Try to fulfill the target amount under the user's constraints.
 * If we can’t reach the target at the current amount, reduce amount step-by-step (N→…→1),
 * each time pooling across the allowed search space.
 */
async function fulfillWithPoolAndReduce(
  base: FetchOpts,
  space: Space
): Promise<{ items: TriviaItem[]; finalAmount: number }> {
  // First attempt at the requested amount
  const first = await callOpenTDB(base);
  let pooled = await gatherAcrossSpace(base, space, base.amount, first.results);

  if (pooled.length > 0 && pooled.length >= base.amount) {
    return { items: pooled.slice(0, base.amount), finalAmount: base.amount };
  }
  if (pooled.length > 0) {
    // We got some but not enough — return what we have (note will explain)
    return { items: pooled, finalAmount: pooled.length };
  }

  // Nothing yet → step amount down and try again each time
  for (let current = base.amount - 1; current >= 1; current--) {
    const tryBase = { ...base, amount: current };
    const batch = await callOpenTDB(tryBase);
    pooled = await gatherAcrossSpace(tryBase, space, current, batch.results);
    if (pooled.length > 0) {
      return { items: pooled, finalAmount: pooled.length };
    }
  }

  // Truly nothing found
  return { items: [], finalAmount: 0 };
}

// ---------- Public API ----------
export async function fetchTriviaResilient(
  amount: number,
  difficulty: "easy" | "medium" | "hard" | "any",
  type: "multiple" | "boolean" | "any",
  categoryId?: number
): Promise<{ data: TriviaResult[]; relaxedNote: string | null }> {
  // Normalize inputs
  const base: FetchOpts = {
    amount: Math.max(1, amount),
    difficulty: normalizeDifficulty(difficulty),
    type: normalizeType(type),
    categoryId: normalizeCategoryId(categoryId),
  };

  const userLockedCategory = !!(base.categoryId && base.categoryId > 0);
  const userLockedDiff = base.difficulty !== "any";
  const userLockedType = base.type !== "any";

  // Build allowed space respecting locks:
  // - If user locked a field, we keep only that choice.
  // - If it's "any", we can explore the full set for that dimension.
  const cats = userLockedCategory
    ? [{ id: base.categoryId as number }]
    : (await getCategories()).map(c => ({ id: c.id, name: c.name }));

  const diffs: Array<"easy" | "medium" | "hard"> =
    userLockedDiff ? [base.difficulty as "easy" | "medium" | "hard"] : ["easy", "medium", "hard"];

  const types: Array<"multiple" | "boolean"> =
    userLockedType ? [base.type as "multiple" | "boolean"] : ["multiple", "boolean"];

  // Cap how many categories to explore if it's Any (avoid huge loops)
  const space: Space = {
    cats: userLockedCategory ? cats : shuffle(cats).slice(0, 20),
    diffs,
    types,
  };

  // Fulfill target with pooling, then reduce if necessary
  const { items, finalAmount } = await fulfillWithPoolAndReduce(base, space);

  // Friendly note
  let note: string | null = null;
  if (finalAmount === 0) {
    note = "No questions matched your current settings.";
  } else if (finalAmount < base.amount) {
    const bits: string[] = [`We could only load ${finalAmount} question${finalAmount === 1 ? "" : "s"} for your chosen settings`];
    if (!userLockedCategory) bits.push("mixed categories");
    if (!userLockedType) bits.push("both types");
    if (!userLockedDiff) bits.push("multiple difficulty levels");
    note = bits.join("; ") + ".";
  }

  return { data: mapItems(items), relaxedNote: note };
}

/** Convenience wrapper (ignores relaxedNote) */
export async function fetchTrivia(
  amount: number,
  difficulty: "easy" | "medium" | "hard" | "any",
  type: "multiple" | "boolean" | "any",
  categoryId?: number
): Promise<TriviaResult[]> {
  const { data } = await fetchTriviaResilient(amount, difficulty, type, categoryId);
  return data;
}
