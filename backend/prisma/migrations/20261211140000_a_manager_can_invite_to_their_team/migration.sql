-- A manager asking somebody to join their team, which the person themselves
-- accepts. An admin setting USER.reportingTo in Setup → Users still works and
-- is untouched; this is the other direction.
CREATE TABLE "team_invite" (
    "id" SERIAL NOT NULL,
    "managerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'Pending',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "team_invite_pkey" PRIMARY KEY ("id")
);

-- "What is waiting on me?" and "what have I sent?", which is every read there is.
CREATE INDEX "team_invite_userId_status_idx" ON "team_invite"("userId", "status");
CREATE INDEX "team_invite_managerId_status_idx" ON "team_invite"("managerId", "status");

-- One live invite per manager per person: a second Send is refused by the
-- database, not only by the service, so two tabs cannot both get through.
-- Answered invites are history and may repeat, hence the partial index.
CREATE UNIQUE INDEX "team_invite_one_pending_per_pair" ON "team_invite"("managerId", "userId") WHERE "status" = 'Pending';

-- An invite from or to a deleted account means nothing, so both cascade. The
-- record worth keeping is USER.reportingTo itself, which the accept writes.
ALTER TABLE "team_invite" ADD CONSTRAINT "team_invite_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "team_invite" ADD CONSTRAINT "team_invite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
