-- Platform-wide switch for catalogue ingestion. A single row (`id = 'global'`)
-- is edited by the admin switch on /admin/system. When the row is missing the
-- code treats ingestion as running, so this table is safe to clear.
CREATE TABLE "JobIngestionControl" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "pausedAt" TIMESTAMP(3),
    "pausedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobIngestionControl_pkey" PRIMARY KEY ("id")
);

-- Ingestion starts paused on rollout: this switch was added to pause it.
-- Resume from /admin/system whenever ingestion should run again.
INSERT INTO "JobIngestionControl" ("id", "paused", "pausedAt", "updatedAt")
VALUES ('global', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
