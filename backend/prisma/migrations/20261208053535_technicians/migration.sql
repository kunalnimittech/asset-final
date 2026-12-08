-- AlterTable
ALTER TABLE "complaint" ADD COLUMN     "assignedAt" TIMESTAMP(3),
ADD COLUMN     "handlerId" TEXT,
ADD COLUMN     "repairRoute" TEXT,
ADD COLUMN     "technicianId" INTEGER;

-- CreateTable
CREATE TABLE "technician" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "kind" VARCHAR(12) NOT NULL,
    "brand" TEXT,
    "company" TEXT,
    "phone" VARCHAR(20) NOT NULL,
    "email" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technician_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "technician_kind_status_idx" ON "technician"("kind", "status");

-- CreateIndex
CREATE INDEX "complaint_technicianId_idx" ON "complaint"("technicianId");

-- CreateIndex
CREATE INDEX "complaint_handlerId_idx" ON "complaint"("handlerId");

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "technician"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint" ADD CONSTRAINT "complaint_handlerId_fkey" FOREIGN KEY ("handlerId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technician" ADD CONSTRAINT "technician_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
