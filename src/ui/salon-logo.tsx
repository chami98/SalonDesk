import { cn } from "@/lib/utils";

/** The salon's uploaded logo. The name is written beside it, so it needs no alt text. */
export function SalonLogo({ id, className }: { id: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- served by /media, already resized
  return <img src={`/media/${id}`} alt="" className={cn("size-10 shrink-0 rounded-lg border bg-white object-contain", className)} />;
}
