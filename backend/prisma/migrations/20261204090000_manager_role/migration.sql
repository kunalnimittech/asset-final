-- Manager becomes its own role: the person employees report to, who reviews
-- their requests. Employees no longer act as managers.
INSERT INTO "role" ("key", "name", "description", "dashboard", "isSystem", "status", "updatedAt")
VALUES ('manager', 'Manager', 'Reviews requests from the people who report to them: assigns from stock or asks the asset manager.', 'manager', true, 'Active', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- Employees who were already acting as someone's manager (people report to
-- them, or an open request is with them) become Managers, so nothing loses
-- its reviewer.
UPDATE "user" SET "role" = 'manager'
WHERE "role" = 'employee'
  AND (
    "id" IN (SELECT "reportingToId" FROM "user" WHERE "reportingToId" IS NOT NULL)
    OR "id" IN (SELECT "reportingToId" FROM "asset_request" WHERE "reportingToId" IS NOT NULL AND "status" IN ('In review', 'Awaiting stock'))
  );
