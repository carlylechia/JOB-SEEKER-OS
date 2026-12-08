/**
 * Runtime control for shared catalogue ingestion.
 *
 * The state lives in a singleton database row so an administrator can pause or
 * resume provider syncing from /admin/system without a deploy. A missing row
 * means "running": ingestion must never be blocked by the absence of config.
 */

import { prisma } from '@/lib/prisma';

const CONTROL_ID = 'global';

export type JobIngestionState = {
  paused: boolean;
  pausedAt: Date | null;
  pausedBy: string | null;
};

const RUNNING: JobIngestionState = { paused: false, pausedAt: null, pausedBy: null };

export async function getJobIngestionState(): Promise<JobIngestionState> {
  const row = await prisma.jobIngestionControl.findUnique({ where: { id: CONTROL_ID } });
  if (!row) return RUNNING;
  return { paused: row.paused, pausedAt: row.pausedAt, pausedBy: row.pausedBy };
}

export async function isJobIngestionPaused(): Promise<boolean> {
  const row = await prisma.jobIngestionControl.findUnique({
    where: { id: CONTROL_ID },
    select: { paused: true },
  });
  return row?.paused ?? false;
}

/**
 * Pause or resume ingestion. Resuming clears the pause metadata so a later
 * pause cannot display a stale timestamp or administrator.
 */
export async function setJobIngestionPaused(input: {
  paused: boolean;
  adminId: string;
}): Promise<JobIngestionState> {
  const data = input.paused
    ? { paused: true, pausedAt: new Date(), pausedBy: input.adminId }
    : { paused: false, pausedAt: null, pausedBy: null };

  const row = await prisma.jobIngestionControl.upsert({
    where: { id: CONTROL_ID },
    create: { id: CONTROL_ID, ...data },
    update: data,
  });

  return { paused: row.paused, pausedAt: row.pausedAt, pausedBy: row.pausedBy };
}
