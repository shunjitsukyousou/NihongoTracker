import { useMemo } from "react";
import { getLocale } from "../utils/timezone";

/** The names of months such as `2026-12`. */
export function useMonthLabels(months: string[]) {
  return useMemo(() => {
    const formatter = new Intl.DateTimeFormat(getLocale(), {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
    return months.map((key) => {
      const [year, month] = key.split("-").map(Number);
      return formatter.format(new Date(Date.UTC(year, month - 1, 1)));
    });
  }, [months]);
}
