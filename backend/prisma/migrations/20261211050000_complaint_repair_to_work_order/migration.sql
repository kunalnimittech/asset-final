-- The repair decision moves off the complaint and onto the work order.
--
-- The previous migration (work_orders) already copied every complaint that
-- was sent for repair into a work order of its own, so nothing is lost here:
-- these four columns are now the same facts in the wrong place.
--
--   repairRoute   -> work_order.route
--   handlerId     -> work_order.assigneeId
--   technicianId  -> work_order.repairContactId
--   assignedAt    -> work_order.startedAt
--
-- Safety net: refuse to run if a complaint carries a repair decision that no
-- work order holds. That can only happen if the backfill did not run, and
-- dropping the columns then would throw the data away.
DO $$
DECLARE orphans integer;
BEGIN
  SELECT COUNT(*) INTO orphans
  FROM "complaint" c
  WHERE c."repairRoute" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "work_order" w WHERE w."complaintId" = c."id");
  IF orphans > 0 THEN
    RAISE EXCEPTION 'Refusing to drop: % complaint(s) are out for repair with no work order. Run the work_orders migration first.', orphans;
  END IF;
END $$;

DROP INDEX IF EXISTS "complaint_technicianId_idx";
DROP INDEX IF EXISTS "complaint_handlerId_idx";

ALTER TABLE "complaint" DROP CONSTRAINT IF EXISTS "complaint_technicianId_fkey";
ALTER TABLE "complaint" DROP CONSTRAINT IF EXISTS "complaint_handlerId_fkey";

ALTER TABLE "complaint"
  DROP COLUMN IF EXISTS "repairRoute",
  DROP COLUMN IF EXISTS "technicianId",
  DROP COLUMN IF EXISTS "handlerId",
  DROP COLUMN IF EXISTS "assignedAt";
