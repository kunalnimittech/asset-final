-- CreateTable
CREATE TABLE "work_order" (
    "id" SERIAL NOT NULL,
    "workOrderNo" TEXT,
    "complaintId" INTEGER,
    "assetId" INTEGER,
    "licenseSeatId" INTEGER,
    "itemLabel" TEXT NOT NULL,
    "kind" VARCHAR(12) NOT NULL DEFAULT 'repair',
    "title" TEXT NOT NULL,
    "details" TEXT,
    "priority" VARCHAR(8) NOT NULL DEFAULT 'Medium',
    "status" VARCHAR(16) NOT NULL DEFAULT 'Open',
    "route" VARCHAR(12) NOT NULL,
    "assigneeId" TEXT,
    "repairContactId" INTEGER,
    "dueOn" TIMESTAMP(3),
    "workNote" TEXT,
    "cost" DECIMAL(12,2),
    "openedById" TEXT,
    "startedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_order_timeline" (
    "id" SERIAL NOT NULL,
    "workOrderId" INTEGER NOT NULL,
    "event" TEXT NOT NULL,
    "eventById" TEXT,
    "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "work_order_timeline_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "work_order_workOrderNo_key" ON "work_order"("workOrderNo");

-- CreateIndex
CREATE INDEX "work_order_complaintId_idx" ON "work_order"("complaintId");

-- CreateIndex
CREATE INDEX "work_order_assigneeId_status_idx" ON "work_order"("assigneeId", "status");

-- CreateIndex
CREATE INDEX "work_order_status_idx" ON "work_order"("status");

-- CreateIndex
CREATE INDEX "work_order_repairContactId_idx" ON "work_order"("repairContactId");

-- CreateIndex
CREATE INDEX "work_order_assetId_idx" ON "work_order"("assetId");

-- CreateIndex
CREATE INDEX "work_order_timeline_workOrderId_idx" ON "work_order_timeline"("workOrderId");

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "complaint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_licenseSeatId_fkey" FOREIGN KEY ("licenseSeatId") REFERENCES "license_seat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_repairContactId_fkey" FOREIGN KEY ("repairContactId") REFERENCES "technician"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order" ADD CONSTRAINT "work_order_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_timeline" ADD CONSTRAINT "work_order_timeline_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_order_timeline" ADD CONSTRAINT "work_order_timeline_eventById_fkey" FOREIGN KEY ("eventById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Bring the repairs that are already running across.
--
-- Before work orders existed, "who fixes it" lived on the complaint itself
-- (repairRoute / handlerId / technicianId / assignedAt). Every complaint that
-- was already sent for repair gets one work order holding the same decision,
-- so nothing that was in flight is lost and the list reads complete from day
-- one. Complaints never sent for repair get nothing.
INSERT INTO "work_order" (
  "complaintId", "assetId", "licenseSeatId", "itemLabel", "kind", "title", "details",
  "priority", "status", "route", "assigneeId", "repairContactId", "workNote",
  "openedById", "startedAt", "closedAt", "createdAt", "updatedAt"
)
SELECT
  c."id",
  c."assetId",
  c."licenseSeatId",
  c."itemLabel",
  'repair',
  c."title",
  c."description",
  c."priority",
  CASE WHEN c."status" IN ('Resolved', 'Closed') THEN 'Done' ELSE 'In progress' END,
  c."repairRoute",
  c."handlerId",
  c."technicianId",
  CASE WHEN c."status" IN ('Resolved', 'Closed') THEN c."resolutionNote" END,
  NULL,
  COALESCE(c."assignedAt", c."createdAt"),
  CASE WHEN c."status" IN ('Resolved', 'Closed') THEN COALESCE(c."resolvedAt", c."updatedAt") END,
  COALESCE(c."assignedAt", c."createdAt"),
  NOW()
FROM "complaint" c
WHERE c."repairRoute" IS NOT NULL;

-- WO-00001, WO-00002, ... the same shape as CMP- and AST- numbers.
UPDATE "work_order" SET "workOrderNo" = 'WO-' || LPAD("id"::text, 5, '0') WHERE "workOrderNo" IS NULL;

-- One line of history each, so it is obvious these were not raised by hand.
INSERT INTO "work_order_timeline" ("workOrderId", "event", "eventById", "eventTime")
SELECT w."id", 'Brought over from the complaint''s own repair details', NULL, w."createdAt"
FROM "work_order" w;
