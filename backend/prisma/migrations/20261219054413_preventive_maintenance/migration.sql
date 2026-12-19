-- AlterTable
ALTER TABLE "asset" ADD COLUMN     "labelPrintedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "product" ADD COLUMN     "pmIntervalMonths" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pmMonths" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "maintenance_plan" (
    "id" SERIAL NOT NULL,
    "planNo" TEXT,
    "assetId" INTEGER NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "startsOn" TIMESTAMP(3) NOT NULL,
    "endsOn" TIMESTAMP(3) NOT NULL,
    "intervalMonths" INTEGER NOT NULL,
    "vendorId" INTEGER,
    "purchaseOrderId" INTEGER,
    "grnId" INTEGER,
    "source" VARCHAR(10) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'Active',
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maintenance_visit" (
    "id" SERIAL NOT NULL,
    "planId" INTEGER NOT NULL,
    "assetId" INTEGER NOT NULL,
    "dueOn" TIMESTAMP(3) NOT NULL,
    "doneOn" TIMESTAMP(3),
    "status" VARCHAR(10) NOT NULL DEFAULT 'Due',
    "workOrderId" INTEGER,
    "note" TEXT,
    "cost" DECIMAL(12,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "maintenance_visit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_plan_planNo_key" ON "maintenance_plan"("planNo");

-- CreateIndex
CREATE INDEX "maintenance_plan_assetId_status_idx" ON "maintenance_plan"("assetId", "status");

-- CreateIndex
CREATE INDEX "maintenance_plan_status_endsOn_idx" ON "maintenance_plan"("status", "endsOn");

-- CreateIndex
CREATE INDEX "maintenance_plan_vendorId_idx" ON "maintenance_plan"("vendorId");

-- CreateIndex
CREATE INDEX "maintenance_plan_purchaseOrderId_idx" ON "maintenance_plan"("purchaseOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_visit_workOrderId_key" ON "maintenance_visit"("workOrderId");

-- CreateIndex
CREATE INDEX "maintenance_visit_status_dueOn_idx" ON "maintenance_visit"("status", "dueOn");

-- CreateIndex
CREATE INDEX "maintenance_visit_assetId_idx" ON "maintenance_visit"("assetId");

-- CreateIndex
CREATE INDEX "maintenance_visit_dueOn_idx" ON "maintenance_visit"("dueOn");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_visit_planId_dueOn_key" ON "maintenance_visit"("planId", "dueOn");

-- AddForeignKey
ALTER TABLE "maintenance_plan" ADD CONSTRAINT "maintenance_plan_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plan" ADD CONSTRAINT "maintenance_plan_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plan" ADD CONSTRAINT "maintenance_plan_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plan" ADD CONSTRAINT "maintenance_plan_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "grn"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_plan" ADD CONSTRAINT "maintenance_plan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_visit" ADD CONSTRAINT "maintenance_visit_planId_fkey" FOREIGN KEY ("planId") REFERENCES "maintenance_plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_visit" ADD CONSTRAINT "maintenance_visit_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_visit" ADD CONSTRAINT "maintenance_visit_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
