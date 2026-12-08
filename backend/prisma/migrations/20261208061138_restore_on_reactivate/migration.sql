-- AlterTable
ALTER TABLE "asset" ADD COLUMN     "heldBeforeId" TEXT;

-- AlterTable
ALTER TABLE "license_seat" ADD COLUMN     "autoRevoked" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "asset_heldBeforeId_idx" ON "asset"("heldBeforeId");

-- AddForeignKey
ALTER TABLE "asset" ADD CONSTRAINT "asset_heldBeforeId_fkey" FOREIGN KEY ("heldBeforeId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
