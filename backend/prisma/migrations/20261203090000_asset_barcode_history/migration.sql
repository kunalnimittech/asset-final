-- Every asset gets a unique barcode (printed as a QR label) and a history.

-- AlterTable
ALTER TABLE "asset" ADD COLUMN     "barcode" TEXT;

-- CreateTable
CREATE TABLE "asset_history" (
    "id" SERIAL NOT NULL,
    "assetId" INTEGER NOT NULL,
    "event" TEXT NOT NULL,
    "eventById" TEXT,
    "requestId" INTEGER,
    "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "asset_history_assetId_idx" ON "asset_history"("assetId");

-- CreateIndex
CREATE UNIQUE INDEX "asset_barcode_key" ON "asset"("barcode");

-- AddForeignKey
ALTER TABLE "asset_history" ADD CONSTRAINT "asset_history_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_history" ADD CONSTRAINT "asset_history_eventById_fkey" FOREIGN KEY ("eventById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_history" ADD CONSTRAINT "asset_history_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "asset_request"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Barcodes for assets that already exist: "NT-" + 10 random letters/digits.
-- Random (not the asset number) so a label can't be guessed; the unique index
-- above guarantees no two are the same.
UPDATE "asset"
-- (0 and 1 swapped for W and Y: no characters that look like O or I.)
SET "barcode" = 'NT-' || translate(upper(substr(md5(random()::text || "id"::text || clock_timestamp()::text), 1, 10)), '01', 'WY')
WHERE "barcode" IS NULL;

-- History for assets that already exist, from what we know about them.
INSERT INTO "asset_history" ("assetId", "event", "eventTime")
SELECT "id", 'Added to stock', COALESCE("purchasedOn", "createdAt") FROM "asset";

INSERT INTO "asset_history" ("assetId", "event", "eventTime", "requestId")
SELECT a."id", 'Assigned to ' || u."name", COALESCE(a."assignedOn", a."updatedAt"), ri."requestId"
FROM "asset" a
JOIN "user" u ON u."id" = a."assignedToId"
LEFT JOIN "request_item" ri ON ri."id" = a."requestItemId";
