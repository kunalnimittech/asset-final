-- Who received each handout, so a manager can list the assets they gave out
-- ("Given by me") even after an asset comes back to stock.

-- AlterTable
ALTER TABLE "asset_history" ADD COLUMN "toUserId" TEXT;

-- CreateIndex
CREATE INDEX "asset_history_eventById_idx" ON "asset_history"("eventById");

-- CreateIndex
CREATE INDEX "asset_history_toUserId_idx" ON "asset_history"("toUserId");

-- AddForeignKey
ALTER TABLE "asset_history" ADD CONSTRAINT "asset_history_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill past handouts from the event text: "Assigned to <name>" or
-- "Moved from <a> to <name>". Only names that belong to exactly one person,
-- so nothing is pinned on the wrong person.
WITH unique_names AS (
  SELECT "name", min("id") AS "id" FROM "user" GROUP BY "name" HAVING count(*) = 1
)
UPDATE "asset_history" h
SET "toUserId" = u."id"
FROM unique_names u
WHERE h."toUserId" IS NULL
  AND (h."event" = 'Assigned to ' || u."name" OR (h."event" LIKE 'Moved from %' AND h."event" LIKE '% to ' || u."name"));
