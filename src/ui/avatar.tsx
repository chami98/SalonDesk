import { cn } from "@/lib/utils";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
/** First letter of each of the first two words. Whole graphemes, so Sinhala and Tamil stay intact. */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => segmenter.segment(w)[Symbol.iterator]().next().value?.segment ?? "")
    .join("")
    .toUpperCase();
}

/** Decorative: the name is always written next to it. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn("flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-semibold text-primary", className)}>
      {initials(name) || "#"}
    </span>
  );
}
