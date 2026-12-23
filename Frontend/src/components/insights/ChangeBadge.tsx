import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";

export default function ChangeBadge({
  value,
  unit = "%",
}: {
  value: number | null;
  unit?: string;
}) {
  if (value === null) {
    return <span className="badge badge-ghost badge-sm">-</span>;
  }
  const rounded = Math.round(value * 10) / 10;
  const className =
    rounded > 0
      ? "badge badge-success badge-soft badge-sm"
      : rounded < 0
        ? "badge badge-error badge-soft badge-sm"
        : "badge badge-ghost badge-sm";
  const Icon =
    rounded > 0 ? ArrowUpRight : rounded < 0 ? ArrowDownRight : ArrowRight;
  return (
    <span className={`${className} gap-1 tabular-nums`}>
      <Icon className="h-3 w-3" />
      {rounded > 0 ? "+" : ""}
      {rounded}
      {unit}
    </span>
  );
}
