import { brand } from "@/config/brand";

export function AuthFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-6 px-4 py-10">
      <p className="text-center text-xl font-bold text-primary">{brand.name}</p>
      <h1 className="text-center text-2xl font-semibold">{title}</h1>
      {children}
    </main>
  );
}
