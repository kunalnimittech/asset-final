-- A licence seat is the record of who held what, kept after it is revoked.
-- The holder relation cascaded, so deleting the person deleted their seats
-- outright and the record went with them. Restrict instead: the database now
-- refuses, and users.remove() refuses first with a message that sends the
-- admin to switch the person off, which puts their seats back properly.
ALTER TABLE "license_seat" DROP CONSTRAINT "license_seat_userId_fkey";

ALTER TABLE "license_seat" ADD CONSTRAINT "license_seat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
