import { getTranslations } from "next-intl/server";
import { DEFAULT_CLOSE, DEFAULT_OPEN, WEEKDAYS } from "@/domain/schedule";
import { fromMinutes } from "@/lib/time";
import { Input, Select } from "@/ui/input";

export type Day = { weekday: number; from: number; to: number; branchId?: string };

/** Seven rows of from/to times, used for branch hours and staff working days. */
export async function WeekFields({ days, branches }: { days: Day[]; branches?: { id: string; name: string }[] }) {
  const t = await getTranslations("week");
  return (
    <ul className="flex flex-col divide-y">
      {WEEKDAYS.map((w) => {
        const day = days.find((d) => d.weekday === w);
        const name = t(`d${w}`);
        return (
          <li key={w} className="flex flex-col gap-2 py-2">
            <label className="flex min-h-12 items-center gap-3 font-medium">
              <input type="checkbox" name={`on-${w}`} defaultChecked={Boolean(day)} className="size-6 accent-primary" />
              {name}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Input type="time" name={`from-${w}`} aria-label={`${name}: ${t("from")}`} defaultValue={fromMinutes(day?.from ?? DEFAULT_OPEN)} />
              <Input type="time" name={`to-${w}`} aria-label={`${name}: ${t("to")}`} defaultValue={fromMinutes(day?.to ?? DEFAULT_CLOSE)} />
            </div>
            {branches &&
              (branches.length > 1 ? (
                <Select name={`branch-${w}`} aria-label={`${name}: ${t("branch")}`} defaultValue={day?.branchId ?? branches[0]?.id}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              ) : (
                <input type="hidden" name={`branch-${w}`} value={branches[0]?.id ?? ""} />
              ))}
          </li>
        );
      })}
    </ul>
  );
}
