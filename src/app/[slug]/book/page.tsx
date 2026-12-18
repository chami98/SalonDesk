import { notFound } from "next/navigation";
import { findPublicSalon } from "@/domain/public";
import { BookingFlow } from "@/ui/public/booking-flow";

export default async function BookPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ b?: string }> }) {
  const salon = await findPublicSalon((await params).slug);
  if (!salon) notFound();
  return <BookingFlow salon={salon} initialBranch={(await searchParams).b} />;
}
