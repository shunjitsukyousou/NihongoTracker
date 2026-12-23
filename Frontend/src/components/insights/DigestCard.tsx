import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BellRing } from "lucide-react";
import { updateInsightsDigestFn } from "../../api/insightsApi";
import type { IInsightsDigestSettings, IInsightsResponse } from "../../types";

/** Turns the weekly and monthly summary on or off. */
export default function DigestCard({ digest: saved }: { digest: IInsightsDigestSettings }) {
  const queryClient = useQueryClient();
  const update = useMutation({
    mutationFn: updateInsightsDigestFn,
    onSuccess: (digest) => {
      queryClient.setQueriesData<IInsightsResponse>(
        { queryKey: ["insights", "overview"] },
        (previous) => (previous ? { ...previous, digest } : previous),
      );
    },
  });
  const options = [
    {
      key: "weekly",
      label: "Weekly summary",
      description: "Sent at the start of each week, after 9:00 in your time zone.",
    },
    {
      key: "monthly",
      label: "Monthly summary",
      description: "Sent on the first day of each month, after 9:00 in your time zone.",
    },
  ] as const;

  return (
    <section className="card surface">
      <div className="card-body gap-4">
        <h2 className="card-title">
          <BellRing className="h-5 w-5" />
          Summary notifications
        </h2>
        <p className="text-sm text-base-content/70">
          Get a summary of your languages and STEM study as a notification.
        </p>
        <ul className="flex flex-col gap-3">
          {options.map((option) => (
            <li key={option.key}>
              <label className="flex cursor-pointer items-start justify-between gap-4">
                <span>
                  <span className="block font-medium">{option.label}</span>
                  <span className="block text-sm text-base-content/70">
                    {option.description}
                  </span>
                </span>
                <input
                  type="checkbox"
                  className="toggle toggle-primary"
                  checked={saved[option.key]}
                  disabled={update.isPending}
                  onChange={(event) =>
                    update.mutate({ [option.key]: event.target.checked })
                  }
                />
              </label>
            </li>
          ))}
        </ul>
        {update.isError && (
          <p className="text-sm text-error">Your summary settings could not be saved.</p>
        )}
      </div>
    </section>
  );
}
