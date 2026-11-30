-- Hardware vs software: ProductKind on category, ASSET for hardware,
-- LICENSE + LICENSE_SEAT for software, and the software catalog.

-- CreateEnum
CREATE TYPE "ProductKind" AS ENUM ('HARDWARE', 'SOFTWARE');

-- CreateEnum
CREATE TYPE "LicenseType" AS ENUM ('SUBSCRIPTION', 'PERPETUAL');

-- AlterTable
ALTER TABLE "category" ADD COLUMN     "kind" "ProductKind" NOT NULL DEFAULT 'HARDWARE';

-- CreateTable
CREATE TABLE "asset" (
    "id" SERIAL NOT NULL,
    "assetNo" TEXT,
    "productId" INTEGER NOT NULL,
    "serialNumber" TEXT,
    "status" TEXT NOT NULL DEFAULT 'In stock',
    "assignedToId" TEXT,
    "assignedOn" TIMESTAMP(3),
    "purchaseCost" DECIMAL(12,2),
    "purchasedOn" TIMESTAMP(3),
    "warrantyTill" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "license" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "type" "LicenseType" NOT NULL DEFAULT 'SUBSCRIPTION',
    "totalSeats" INTEGER NOT NULL,
    "licenseKey" TEXT,
    "vendor" TEXT,
    "purchasedOn" TIMESTAMP(3),
    "expiresOn" TIMESTAMP(3),
    "costPerSeat" DECIMAL(12,2),
    "status" TEXT NOT NULL DEFAULT 'Active',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "license_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "license_seat" (
    "id" SERIAL NOT NULL,
    "licenseId" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "assignedOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignedById" TEXT,
    "revokedOn" TIMESTAMP(3),

    CONSTRAINT "license_seat_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "asset_assetNo_key" ON "asset"("assetNo");

-- CreateIndex
CREATE UNIQUE INDEX "asset_serialNumber_key" ON "asset"("serialNumber");

-- CreateIndex
CREATE INDEX "asset_productId_idx" ON "asset"("productId");

-- CreateIndex
CREATE INDEX "asset_assignedToId_idx" ON "asset"("assignedToId");

-- CreateIndex
CREATE INDEX "license_productId_idx" ON "license"("productId");

-- CreateIndex
CREATE INDEX "license_seat_licenseId_idx" ON "license_seat"("licenseId");

-- CreateIndex
CREATE INDEX "license_seat_userId_idx" ON "license_seat"("userId");

-- AddForeignKey
ALTER TABLE "asset" ADD CONSTRAINT "asset_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset" ADD CONSTRAINT "asset_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license" ADD CONSTRAINT "license_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_seat" ADD CONSTRAINT "license_seat_licenseId_fkey" FOREIGN KEY ("licenseId") REFERENCES "license"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_seat" ADD CONSTRAINT "license_seat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_seat" ADD CONSTRAINT "license_seat_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- One active seat per person per license (revoked seats stay for history).
CREATE UNIQUE INDEX "license_seat_one_active_per_user" ON "license_seat"("licenseId", "userId") WHERE "revokedOn" IS NULL;

-- Electronics is hardware (the default, said out loud).
UPDATE "category" SET "kind" = 'HARDWARE' WHERE "name" = 'Electronics';

-- Software catalog. Prices are sample INR per user per year (per user for
-- perpetual); the admin corrects them once the real price list is loaded.
INSERT INTO "category" ("name", "kind") VALUES ('Software', 'SOFTWARE');

INSERT INTO "subcategory" ("categoryId", "name")
SELECT c."id", s.name FROM "category" c,
  (VALUES ('Productivity'), ('Design'), ('Communication'), ('Development'), ('Security & OS')) AS s(name)
WHERE c."name" = 'Software';

INSERT INTO "product" ("brand", "productName", "model", "categoryId", "subcategoryId", "unitPrice", "specifications", "updatedAt")
SELECT p.brand, p.product_name, p.model, c."id", s."id", p.price, p.specs, CURRENT_TIMESTAMP
FROM (VALUES
  ('Productivity',  'Microsoft', '365 Business Standard',     'Annual',     9240.00, 'Per user · yearly · Word, Excel, Teams, Outlook, 1 TB OneDrive'),
  ('Productivity',  'Zoho',      'Workplace Standard',        'Annual',     3600.00, 'Per user · yearly · Mail, Writer, Sheet, Cliq, WorkDrive'),
  ('Productivity',  'Adobe',     'Acrobat Pro',               'Annual',    19000.00, 'Per user · yearly · edit, sign and convert PDFs'),
  ('Design',        'Adobe',     'Creative Cloud All Apps',   'Annual',    50700.00, 'Per user · yearly · Photoshop, Illustrator, Premiere Pro and more'),
  ('Design',        'Figma',     'Professional',              'Annual',    15000.00, 'Per editor · yearly · design files and prototypes'),
  ('Communication', 'Zoom',      'Workplace Pro',             'Annual',    13200.00, 'Per user · yearly · meetings up to 30 hours, 100 people'),
  ('Communication', 'Slack',     'Pro',                       'Annual',     7000.00, 'Per user · yearly · unlimited history, huddles'),
  ('Development',   'JetBrains', 'IntelliJ IDEA Ultimate',    'Annual',    50000.00, 'Per user · yearly · Java and web IDE'),
  ('Development',   'GitHub',    'Copilot Business',          'Annual',    19000.00, 'Per user · yearly · AI code completion'),
  ('Security & OS', 'Quick Heal','Total Security',            'Annual',     1500.00, 'Per device · yearly · antivirus and web protection'),
  ('Security & OS', 'Microsoft', 'Windows 11 Pro',            'Perpetual', 14000.00, 'Per device · one-time licence')
) AS p(sub, brand, product_name, model, price, specs)
JOIN "category" c ON c."name" = 'Software'
JOIN "subcategory" s ON s."categoryId" = c."id" AND s."name" = p.sub;
