-- Employee flow, iteration 1: user status + manager, the electronics catalog,
-- and asset requests with their items and timeline.

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "reportingToId" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'Active';

-- CreateTable
CREATE TABLE "category" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subcategory" (
    "id" SERIAL NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "subcategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product" (
    "id" SERIAL NOT NULL,
    "brand" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "model" TEXT,
    "categoryId" INTEGER NOT NULL,
    "subcategoryId" INTEGER NOT NULL,
    "imageUrl" TEXT,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "specifications" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_request" (
    "id" SERIAL NOT NULL,
    "requestNo" TEXT,
    "requestedById" TEXT NOT NULL,
    "reportingToId" TEXT,
    "requestedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedDate" TIMESTAMP(3),
    "remarks" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Requested',
    "stage" TEXT NOT NULL DEFAULT 'Waiting for Approval',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_request_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_item" (
    "id" SERIAL NOT NULL,
    "requestId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "itemStatus" TEXT NOT NULL DEFAULT 'Requested',

    CONSTRAINT "request_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_timeline" (
    "id" SERIAL NOT NULL,
    "requestId" INTEGER NOT NULL,
    "event" TEXT NOT NULL,
    "eventById" TEXT,
    "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_timeline_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "category_name_key" ON "category"("name");

-- CreateIndex
CREATE UNIQUE INDEX "subcategory_categoryId_name_key" ON "subcategory"("categoryId", "name");

-- CreateIndex
CREATE INDEX "product_subcategoryId_idx" ON "product"("subcategoryId");

-- CreateIndex
CREATE UNIQUE INDEX "asset_request_requestNo_key" ON "asset_request"("requestNo");

-- CreateIndex
CREATE INDEX "asset_request_requestedById_idx" ON "asset_request"("requestedById");

-- CreateIndex
CREATE INDEX "asset_request_reportingToId_idx" ON "asset_request"("reportingToId");

-- CreateIndex
CREATE INDEX "request_item_requestId_idx" ON "request_item"("requestId");

-- CreateIndex
CREATE INDEX "request_timeline_requestId_idx" ON "request_timeline"("requestId");

-- CreateIndex
CREATE INDEX "user_reportingToId_idx" ON "user"("reportingToId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_reportingToId_fkey" FOREIGN KEY ("reportingToId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subcategory" ADD CONSTRAINT "subcategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_subcategoryId_fkey" FOREIGN KEY ("subcategoryId") REFERENCES "subcategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_request" ADD CONSTRAINT "asset_request_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_request" ADD CONSTRAINT "asset_request_reportingToId_fkey" FOREIGN KEY ("reportingToId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_item" ADD CONSTRAINT "request_item_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "asset_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_item" ADD CONSTRAINT "request_item_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_timeline" ADD CONSTRAINT "request_timeline_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "asset_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "request_timeline" ADD CONSTRAINT "request_timeline_eventById_fkey" FOREIGN KEY ("eventById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Seed: electronics only for now. Prices are sample INR list prices; the
-- admin edits them once the real catalog is loaded.
INSERT INTO "category" ("name") VALUES ('Electronics');

INSERT INTO "subcategory" ("categoryId", "name")
SELECT c."id", s.name FROM "category" c,
  (VALUES ('Laptops'), ('Monitors'), ('Mobile phones'), ('Keyboards & mice'), ('Headsets')) AS s(name)
WHERE c."name" = 'Electronics';

INSERT INTO "product" ("brand", "productName", "model", "categoryId", "subcategoryId", "unitPrice", "specifications", "updatedAt")
SELECT p.brand, p.product_name, p.model, c."id", s."id", p.price, p.specs, CURRENT_TIMESTAMP
FROM (VALUES
  ('Laptops',          'Dell',     'Latitude 5440',          'i5-1335U',   72000.00, '14" FHD, Intel Core i5, 16 GB RAM, 512 GB SSD'),
  ('Laptops',          'HP',       'EliteBook 840 G10',      'i7-1355U',   98000.00, '14" WUXGA, Intel Core i7, 16 GB RAM, 512 GB SSD'),
  ('Laptops',          'Lenovo',   'ThinkPad E14 Gen 5',     'i5-1335U',   65000.00, '14" WUXGA, Intel Core i5, 16 GB RAM, 512 GB SSD'),
  ('Laptops',          'Apple',    'MacBook Air 13',         'M3',        114900.00, '13.6" Liquid Retina, Apple M3, 16 GB, 256 GB SSD'),
  ('Monitors',         'Dell',     'P2422H',                 '24"',        16500.00, '24" FHD IPS, HDMI, DisplayPort, height adjustable'),
  ('Monitors',         'LG',       '27UL500',                '27"',        24000.00, '27" 4K UHD IPS, HDR10, HDMI'),
  ('Mobile phones',    'Samsung',  'Galaxy A55 5G',          '8/128 GB',   39999.00, '6.6" AMOLED, 8 GB RAM, 128 GB'),
  ('Mobile phones',    'Apple',    'iPhone 15',              '128 GB',     69900.00, '6.1" Super Retina XDR, 128 GB'),
  ('Keyboards & mice', 'Logitech', 'MK270 wireless combo',   'MK270',       1995.00, 'Wireless keyboard and mouse, USB receiver'),
  ('Keyboards & mice', 'Logitech', 'MX Master 3S',           'MX Master',   9995.00, 'Wireless mouse, Bluetooth and USB receiver'),
  ('Headsets',         'Jabra',    'Evolve2 30',             'USB-C',       6500.00, 'Wired stereo headset, noise-cancelling mic'),
  ('Headsets',         'Poly',     'Voyager 4320',           'UC',         11500.00, 'Wireless stereo headset, Bluetooth and USB dongle')
) AS p(sub, brand, product_name, model, price, specs)
JOIN "category" c ON c."name" = 'Electronics'
JOIN "subcategory" s ON s."categoryId" = c."id" AND s."name" = p.sub;
