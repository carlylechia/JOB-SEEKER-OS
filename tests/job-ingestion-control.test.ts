/**
 * Catalogue ingestion pause switch.
 *
 * The properties that matter operationally: a missing control row must mean
 * "running" (never block ingestion on absent config), resuming must clear the
 * pause metadata, and a paused sync must make no provider requests at all.
 */

import { describe, it, expect, beforeEach, afterEach } from './harness';
import { prisma } from '@/lib/prisma';
import {
  getJobIngestionState,
  setJobIngestionPaused,
} from '@/lib/job-discovery/ingestion-control';
import { runCatalogSync } from '@/lib/job-discovery/catalog/sync';

const CONTROL_ID = 'global';
const ADMIN_ID = 'test-admin';
const createdRunIds: string[] = [];

beforeEach(async () => {
  await prisma.jobIngestionControl.deleteMany({ where: { id: CONTROL_ID } });
});

afterEach(async () => {
  await prisma.jobIngestionControl.deleteMany({ where: { id: CONTROL_ID } });
  if (createdRunIds.length > 0) {
    await prisma.jobCatalogSyncRun.deleteMany({ where: { id: { in: createdRunIds.splice(0) } } });
  }
});

describe('job ingestion control', () => {
  it('treats a missing control row as running', async () => {
    const state = await getJobIngestionState();
    expect(state.paused).toBe(false);
    expect(state.pausedAt).toBeNull();
  });

  it('pauses with metadata and clears it again on resume', async () => {
    const paused = await setJobIngestionPaused({ paused: true, adminId: ADMIN_ID });
    expect(paused.paused).toBe(true);
    expect(paused.pausedAt).not.toBeNull();
    expect(paused.pausedBy).toBe(ADMIN_ID);
    expect((await getJobIngestionState()).paused).toBe(true);

    const resumed = await setJobIngestionPaused({ paused: false, adminId: ADMIN_ID });
    expect(resumed.paused).toBe(false);
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.pausedBy).toBeNull();
  });

  it('records a PAUSED run and performs no provider work while paused', async () => {
    await setJobIngestionPaused({ paused: true, adminId: ADMIN_ID });

    const run = await runCatalogSync({ trigger: 'admin', timeBudgetMs: 5_000 });
    createdRunIds.push(run.id);

    expect(run.status).toBe('PAUSED');
    expect(run.completedAt).not.toBeNull();
    expect(run.providersAttempted).toBe(0);
    expect(run.jobsRetrieved).toBe(0);
    expect(run.jobsCreated).toBe(0);
  });
});
