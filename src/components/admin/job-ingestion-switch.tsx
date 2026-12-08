'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export type JobIngestionSwitchState = {
  paused: boolean;
  pausedAt: string | null;
};

type ApiPayload = {
  ingestion?: { paused?: boolean; pausedAt?: string | null };
  error?: string | { message?: string };
};

function apiErrorMessage(payload: ApiPayload | null): string | null {
  if (!payload) return null;
  if (typeof payload.error === 'string') return payload.error;
  if (payload.error && typeof payload.error.message === 'string') return payload.error.message;
  return null;
}

/**
 * Admin pause switch for shared catalogue ingestion.
 *
 * The switch is ON while ingestion runs. Turning it off pauses provider syncs
 * (cron and on-demand); the existing catalogue and per-user recommendations
 * are untouched, so the platform keeps serving already-ingested jobs.
 */
export function JobIngestionSwitch({ initial }: { initial: JobIngestionSwitchState }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const running = !state.paused;

  async function toggle() {
    if (pending) return;
    setPending(true);
    setError(null);

    try {
      const response = await fetch('/api/admin/job-sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: state.paused ? 'resume' : 'pause' }),
      });
      const payload = (await response.json().catch(() => null)) as ApiPayload | null;

      if (!response.ok) {
        setError(apiErrorMessage(payload) ?? 'Could not update job ingestion. Please try again.');
        return;
      }

      setState({
        paused: Boolean(payload?.ingestion?.paused),
        pausedAt: payload?.ingestion?.pausedAt ?? null,
      });
      router.refresh();
    } catch {
      setError('We could not reach the server. Check your connection and try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p id="job-ingestion-switch-label" className="text-sm font-medium text-ink">
            Catalog ingestion
          </p>
          <p className="mt-0.5 max-w-xl text-xs text-muted">
            Pulls new and updated jobs from the configured providers. Pausing stops provider
            syncs only: existing jobs and daily recommendations keep working.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <span
            aria-live="polite"
            className={`text-xs font-semibold ${running ? 'text-success-text' : 'text-warn-text'}`}
          >
            {running ? 'Running' : 'Paused'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={running}
            aria-labelledby="job-ingestion-switch-label"
            aria-busy={pending}
            disabled={pending}
            onClick={toggle}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60 ${
              running ? 'border-accent bg-accent' : 'border-line-strong bg-surface-sunken'
            }`}
          >
            <span
              aria-hidden
              className={`mx-0.5 inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                running ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {state.paused && state.pausedAt ? (
        <p className="mt-2 text-xs text-muted">
          Paused since {new Date(state.pausedAt).toLocaleString()}. Resume to restart provider
          syncs.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2 text-xs text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
