-- Request workflow: employee -> admin picks a manager -> manager assigns from
-- stock or asks the asset manager -> asset manager restocks and assigns.

-- AlterTable
ALTER TABLE "asset_request" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "rejectReason" TEXT,
ADD COLUMN     "routedAt" TIMESTAMP(3),
ALTER COLUMN "status" SET DEFAULT 'Submitted',
ALTER COLUMN "stage" SET DEFAULT 'With admin';

-- AlterTable
ALTER TABLE "request_item" ADD COLUMN     "forwardNote" TEXT,
ADD COLUMN     "forwardedAt" TIMESTAMP(3),
ADD COLUMN     "forwardedById" TEXT,
ALTER COLUMN "itemStatus" SET DEFAULT 'Pending';

-- AlterTable
ALTER TABLE "asset" ADD COLUMN     "requestItemId" INTEGER;

-- AlterTable
ALTER TABLE "license_seat" ADD COLUMN     "requestItemId" INTEGER;

-- AddForeignKey
ALTER TABLE "request_item" ADD CONSTRAINT "request_item_forwardedById_fkey" FOREIGN KEY ("forwardedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset" ADD CONSTRAINT "asset_requestItemId_fkey" FOREIGN KEY ("requestItemId") REFERENCES "request_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_seat" ADD CONSTRAINT "license_seat_requestItemId_fkey" FOREIGN KEY ("requestItemId") REFERENCES "request_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Existing requests move into the new workflow: anything still "Requested"
-- waits for the admin to pick a manager (the old automatic approver is cleared).
UPDATE "asset_request"
SET "status" = 'Submitted', "stage" = 'With admin', "reportingToId" = NULL
WHERE "status" = 'Requested';

UPDATE "request_item" SET "itemStatus" = 'Pending' WHERE "itemStatus" = 'Requested';

-- Stock lookups: "how many of product X are in stock?"
CREATE INDEX "asset_productId_status_idx" ON "asset"("productId", "status");
