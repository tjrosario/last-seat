"use client";

import { useActionState } from "react";
import { addPerformanceAction, createShowAction, type FormState } from "@/app/staff-actions";
import { Button } from "@/components/ui/button";

const field = "mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring";

function Problem({ state }: { state: FormState }) {
  return state ? (
    <p role="alert" className="text-sm font-semibold text-destructive">
      {state.error}
    </p>
  ) : null;
}

/** Title, company, venue and a short description for a new show. */
export function CreateShowForm() {
  const [state, action, pending] = useActionState(createShowAction, null);
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      {(
        [
          ["title", "Title", "The Music Man"],
          ["company", "Company", "Westfield Middle School Drama"],
          ["venue", "Venue", "Westfield Auditorium"],
        ] as const
      ).map(([name, label, example]) => (
        <label key={name} className="text-sm font-medium">
          {label}
          <input name={name} required maxLength={80} placeholder={example} defaultValue={state?.values[name]} className={field} />
        </label>
      ))}
      <label className="text-sm font-medium sm:col-span-2">
        Description
        <textarea
          name="blurb"
          required
          maxLength={400}
          rows={3}
          placeholder="What the show is about, in a sentence or two."
          defaultValue={state?.values.blurb}
          className={field}
        />
      </label>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create show"}
        </Button>
        <Problem state={state} />
      </div>
    </form>
  );
}

/** A date and time, in venue time, for another performance of one show. */
export function AddPerformanceForm({ slug, title }: { slug: string; title: string }) {
  const [state, action, pending] = useActionState(addPerformanceAction, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="slug" value={slug} />
      <label className="text-sm font-medium">
        New performance <span className="font-normal text-muted-foreground">(Eastern time)</span>
        <input
          type="datetime-local"
          name="startsAt"
          required
          aria-label={`New performance of ${title}`}
          defaultValue={state?.values.startsAt}
          className={field}
        />
      </label>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Adding…" : "Add performance"}
      </Button>
      <Problem state={state} />
    </form>
  );
}
