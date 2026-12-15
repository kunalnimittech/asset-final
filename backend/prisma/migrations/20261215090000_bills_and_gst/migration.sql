-- Bills: what the people who fix things charged us, and what we paid them.
--
-- An outside repair contact issues their own invoice; the accountant records it
-- here, attaches the copy, an admin approves it, and the accountant pays it.
-- An `internal` work order never gets a bill — in-house staff are on salary.
--
-- GST moves by notification (monitors and software both moved on 22 Sep 2025),
-- so the rate lives on the product as data, not in application code, and is
-- copied onto each bill line so an old bill's total can never shift.

-- The accountant: raises bills, cannot approve them. Admins approve.
INSERT INTO "role" ("key", "name", "description", "dashboard", "isSystem", "status", "updatedAt")
VALUES ('accountant', 'Accountant', 'Records what repairs cost, attaches the invoice and pays the bill once an admin approves it.', 'accountant', true, 'Active', CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- AlterTable: what a product is, for tax
ALTER TABLE "product" ADD COLUMN "hsnCode" VARCHAR(10);
ALTER TABLE "product" ADD COLUMN "gstRate" DECIMAL(5,2);

-- Everything this catalogue holds sits at 18% today. The HSN comes off the
-- subcategory; anything unmatched is left null for somebody to fill in.
UPDATE "product" p SET "gstRate" = 18.00;
UPDATE "product" p SET "hsnCode" = CASE lower(s."name")
    WHEN 'laptops'          THEN '8471'
    WHEN 'monitors'         THEN '8528'
    WHEN 'mobile phones'    THEN '8517'
    WHEN 'keyboards & mice' THEN '8473'
    WHEN 'headsets'         THEN '8518'
    ELSE NULL
  END
  FROM "subcategory" s
  JOIN "category" c ON c."id" = s."categoryId"
  WHERE s."id" = p."subcategoryId" AND c."kind" = 'HARDWARE';

UPDATE "product" p SET "hsnCode" = '997331'
  FROM "subcategory" s
  JOIN "category" c ON c."id" = s."categoryId"
  WHERE s."id" = p."subcategoryId" AND c."kind" = 'SOFTWARE';

-- AlterTable: a bill can't choose CGST+SGST over IGST without their state
ALTER TABLE "technician" ADD COLUMN "state" TEXT;
ALTER TABLE "technician" ADD COLUMN "gstin" VARCHAR(15);

-- AlterTable: when the admin handed the job to accounts
ALTER TABLE "work_order" ADD COLUMN "sentToAccountsAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "bill" (
    "id" SERIAL NOT NULL,
    "billNo" TEXT,
    "workOrderId" INTEGER,
    "assetId" INTEGER,
    "repairContactId" INTEGER,
    "partyName" TEXT NOT NULL,
    "partyKind" VARCHAR(12) NOT NULL,
    "partyGstin" VARCHAR(15),
    "partyState" TEXT,
    "partyAddress" TEXT,
    "partyPhone" VARCHAR(20),
    "vendorInvoiceNo" TEXT,
    "vendorInvoiceDate" TIMESTAMP(3),
    "route" VARCHAR(12) NOT NULL,
    "taxMode" VARCHAR(8) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'Draft',
    "subTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "raisedById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "paidOn" TIMESTAMP(3),
    "paymentMode" VARCHAR(16),
    "paymentRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_line" (
    "id" SERIAL NOT NULL,
    "billId" INTEGER NOT NULL,
    "kind" VARCHAR(12) NOT NULL,
    "description" TEXT NOT NULL,
    "hsnSac" VARCHAR(10),
    "quantity" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "rate" DECIMAL(12,2) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "gstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "bill_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_attachment" (
    "id" SERIAL NOT NULL,
    "billId" INTEGER NOT NULL,
    "url" TEXT NOT NULL,
    "thumbnailUrl" TEXT,
    "fileId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bill_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bill_timeline" (
    "id" SERIAL NOT NULL,
    "billId" INTEGER NOT NULL,
    "event" TEXT NOT NULL,
    "eventById" TEXT,
    "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bill_timeline_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bill_billNo_key" ON "bill"("billNo");
CREATE INDEX "bill_status_idx" ON "bill"("status");
CREATE INDEX "bill_assetId_idx" ON "bill"("assetId");
CREATE INDEX "bill_workOrderId_idx" ON "bill"("workOrderId");
CREATE INDEX "bill_repairContactId_idx" ON "bill"("repairContactId");
CREATE INDEX "bill_line_billId_idx" ON "bill_line"("billId");
CREATE INDEX "bill_attachment_billId_idx" ON "bill_attachment"("billId");
CREATE INDEX "bill_timeline_billId_idx" ON "bill_timeline"("billId");

-- AddForeignKey: the job, the asset and the party may go; the bill stays.
ALTER TABLE "bill" ADD CONSTRAINT "bill_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "work_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bill" ADD CONSTRAINT "bill_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bill" ADD CONSTRAINT "bill_repairContactId_fkey" FOREIGN KEY ("repairContactId") REFERENCES "technician"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bill" ADD CONSTRAINT "bill_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bill" ADD CONSTRAINT "bill_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Lines, the invoice copy and the timeline belong to the bill and go with it.
ALTER TABLE "bill_line" ADD CONSTRAINT "bill_line_billId_fkey" FOREIGN KEY ("billId") REFERENCES "bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bill_attachment" ADD CONSTRAINT "bill_attachment_billId_fkey" FOREIGN KEY ("billId") REFERENCES "bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bill_attachment" ADD CONSTRAINT "bill_attachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bill_timeline" ADD CONSTRAINT "bill_timeline_billId_fkey" FOREIGN KEY ("billId") REFERENCES "bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bill_timeline" ADD CONSTRAINT "bill_timeline_eventById_fkey" FOREIGN KEY ("eventById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
