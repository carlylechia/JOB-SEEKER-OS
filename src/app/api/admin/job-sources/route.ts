import { NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/authz';
import { listSourceHealth, recentCatalogRuns } from '@/lib/job-discovery/source-health';
import { runCatalogSync } from '@/lib/job-discovery/catalog/sync';
import {
  getJobIngestionState,
  setJobIngestionPaused,
} from '@/lib/job-discovery/ingestion-control';
import { prisma } from '@/lib/prisma';
import { jsonError, jsonOk } from '@/lib/api';
import { logImportantError, logImportantInfo } from '@/lib/observability';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return jsonError('Unauthorized', 401, undefined, request);
  const [sources, registry, runs, ingestion] = await Promise.all([
    listSourceHealth(),
    prisma.jobSource.findMany({ orderBy: [{ provider: 'asc' }, { displayName: 'asc' }] }),
    recentCatalogRuns(10),
    getJobIngestionState(),
  ]);
  return jsonOk({ sources, registry, recentRuns: runs, ingestion }, request);
}

export async function POST(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return jsonError('Unauthorized', 401, undefined, request);

  try {
    const body = await request.json().catch(() => ({}));

    // Platform-wide pause switch shown on /admin/system. Pausing stops the
    // provider sync (cron and on-demand); it never touches the existing
    // catalogue, so per-user ranking keeps working.
    if (body.action === 'pause' || body.action === 'resume') {
      const paused = body.action === 'pause';
      const ingestion = await setJobIngestionPaused({ paused, adminId: admin.id });
      await logImportantInfo({
        event: paused ? 'job_ingestion_paused' : 'job_ingestion_resumed',
        userId: admin.id,
        route: '/api/admin/job-sources',
      });
      return jsonOk({ ok: true, ingestion }, request);
    }

    if (body.action === 'sync') {
      if ((await getJobIngestionState()).paused) {
        return jsonError('Job ingestion is paused. Resume it before running a sync.', 409, undefined, request);
      }
      const syncRun = await runCatalogSync({
        trigger: 'admin',
        sourceIds: Array.isArray(body.sourceIds) ? body.sourceIds : undefined,
      });
      return jsonOk({ ok: true, syncRun }, request);
    }

    if (body.action === 'toggle' && typeof body.id === 'string' && typeof body.enabled === 'boolean') {
      const updated = await prisma.jobSource.update({
        where: { id: body.id },
        data: { enabled: body.enabled },
      });
      return jsonOk({ ok: true, source: updated }, request);
    }

    return jsonError('Invalid action', 400, undefined, request);
  } catch (error) {
    await logImportantError({
      event: 'admin_job_sources_failed',
      userId: admin.id,
      route: '/api/admin/job-sources',
      error,
    });
    return jsonError('Operation failed', 500, undefined, request);
  }
}
