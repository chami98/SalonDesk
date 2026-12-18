import type { Checkout } from "@/providers/payhere";
import { Button } from "./button";

/** A plain form post to PayHere; the signed fields come from the server. */
export function PayHereForm({ form, label }: { form: Checkout; label: string }) {
  return (
    <form method="post" action={form.action}>
      {Object.entries(form.fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <Button type="submit" size="lg" className="w-full">{label}</Button>
    </form>
  );
}
