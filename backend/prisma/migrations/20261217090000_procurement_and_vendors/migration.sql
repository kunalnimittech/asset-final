-- Procurement: how an asset gets bought, from "we don't have one" to "it's in stock".
--
-- Until now the app could only hand out what was already on the shelf. A line
-- the manager couldn't fill sat at "Awaiting stock" forever, because buying
-- happened on WhatsApp and the phone. This is that missing half:
--
--   buy list -> purchase order -> admin approves against a budget
--            -> accountant's purchase copy -> admin passes it
--            -> vendor accepts and dispatches -> asset manager receives (GRN)
--            -> stock is created -> the original request finally closes.
--
-- Three ideas carry most of the weight:
--
--  * po_demand joins a PO line to the request lines it is buying for. Ten
--    people asking for a laptop become one order for ten, and when the goods
--    land the app still knows which two were Rohit's and Neha's. Without this
--    row the stock arrives and nobody remembers who it was for.
--
--  * grn_line holds what was counted at the gate: accepted, rejected, and why.
--    A short or damaged delivery is recorded as it happened, the rejected units
--    never enter stock, and they never become payable.
--
--  * delivery.onBehalf marks a dispatch the asset manager typed in for a vendor
--    who doesn't use the portal. Most vendors won't log in; the record should
--    say who actually filled it rather than pretend the vendor did.
--
-- Vendors are kept apart from repair contacts (table "technician") because they
-- answer different questions -- payment terms and lead time against brand and
-- service kind -- but vendor.repairContactId links the two where one firm does
-- both, so an asset can show where it was bought and who services it.
--
-- Purchase bills ride on the existing "bill" table rather than a new one: it
-- already carries party GSTIN and state, taxMode, HSN lines, attachments, a
-- timeline and Draft -> Awaiting approval -> Approved -> Paid. Only "kind"
-- separates a repair bill from a purchase copy from a vendor's tax invoice.
--
-- The 'vendor' role already exists (20261127100000_add_roles); it just had
-- nothing to see. Its permissions are code, not data, so nothing to seed here.

-- AlterTable
ALTER TABLE "asset" ADD COLUMN     "grnLineId" INTEGER,
ADD COLUMN     "vendorId" INTEGER;

-- AlterTable
ALTER TABLE "bill" ADD COLUMN     "kind" VARCHAR(16) NOT NULL DEFAULT 'repair',
ADD COLUMN     "purchaseOrderId" INTEGER,
ADD COLUMN     "vendorId" INTEGER;

-- AlterTable
ALTER TABLE "product" ADD COLUMN     "reorderLevel" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reorderQty" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "vendor" (
    "id" SERIAL NOT NULL,
    "vendorNo" TEXT,
    "name" TEXT NOT NULL,
    "company" TEXT,
    "phone" VARCHAR(20) NOT NULL,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "gstin" VARCHAR(15),
    "pan" VARCHAR(10),
    "supplies" VARCHAR(10) NOT NULL DEFAULT 'both',
    "paymentTerms" VARCHAR(20) NOT NULL DEFAULT 'On delivery',
    "leadTimeDays" INTEGER NOT NULL DEFAULT 7,
    "warrantyMonths" INTEGER NOT NULL DEFAULT 12,
    "portalEnabled" BOOLEAN NOT NULL DEFAULT false,
    "userId" TEXT,
    "repairContactId" INTEGER,
    "notes" TEXT,
    "status" VARCHAR(10) NOT NULL DEFAULT 'Active',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "fyLabel" VARCHAR(9) NOT NULL,
    "periodFrom" TIMESTAMP(3) NOT NULL,
    "periodTo" TIMESTAMP(3) NOT NULL,
    "categoryId" INTEGER,
    "allocated" DECIMAL(14,2) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'Active',
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order" (
    "id" SERIAL NOT NULL,
    "poNo" TEXT,
    "vendorId" INTEGER NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'Draft',
    "budgetId" INTEGER,
    "taxMode" VARCHAR(8) NOT NULL,
    "subTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "cgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "expectedDate" TIMESTAMP(3),
    "deliverTo" TEXT,
    "notes" TEXT,
    "vendorNote" TEXT,
    "proposedDate" TIMESTAMP(3),
    "raisedById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "overBudgetReason" TEXT,
    "sentToVendorAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "po_line" (
    "id" SERIAL NOT NULL,
    "poId" INTEGER NOT NULL,
    "productId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "rate" DECIMAL(12,2) NOT NULL,
    "gstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "hsnSac" VARCHAR(10),
    "amount" DECIMAL(14,2) NOT NULL,
    "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "qtyReceived" INTEGER NOT NULL DEFAULT 0,
    "qtyRejected" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "po_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "po_demand" (
    "id" SERIAL NOT NULL,
    "poLineId" INTEGER NOT NULL,
    "requestItemId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "po_demand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery" (
    "id" SERIAL NOT NULL,
    "poId" INTEGER NOT NULL,
    "challanNo" TEXT,
    "invoiceNo" TEXT,
    "invoiceDate" TIMESTAMP(3),
    "transporter" TEXT,
    "vehicleNo" VARCHAR(20),
    "lrNo" TEXT,
    "boxes" INTEGER,
    "dispatchedOn" TIMESTAMP(3),
    "expectedOn" TIMESTAMP(3),
    "contactPerson" TEXT,
    "contactPhone" VARCHAR(20),
    "notes" TEXT,
    "status" VARCHAR(16) NOT NULL DEFAULT 'Dispatched',
    "filledById" TEXT,
    "onBehalf" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_line" (
    "id" SERIAL NOT NULL,
    "deliveryId" INTEGER NOT NULL,
    "poLineId" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "delivery_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_attachment" (
    "id" SERIAL NOT NULL,
    "deliveryId" INTEGER NOT NULL,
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

    CONSTRAINT "delivery_attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grn" (
    "id" SERIAL NOT NULL,
    "grnNo" TEXT,
    "poId" INTEGER NOT NULL,
    "deliveryId" INTEGER,
    "receivedById" TEXT,
    "receivedOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "remarks" TEXT,
    "status" VARCHAR(10) NOT NULL DEFAULT 'Posted',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "grn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grn_line" (
    "id" SERIAL NOT NULL,
    "grnId" INTEGER NOT NULL,
    "poLineId" INTEGER NOT NULL,
    "qtyAccepted" INTEGER NOT NULL DEFAULT 0,
    "qtyRejected" INTEGER NOT NULL DEFAULT 0,
    "rejectReason" TEXT,
    "licenseKey" TEXT,

    CONSTRAINT "grn_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "po_timeline" (
    "id" SERIAL NOT NULL,
    "poId" INTEGER NOT NULL,
    "event" TEXT NOT NULL,
    "eventById" TEXT,
    "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "po_timeline_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vendor_vendorNo_key" ON "vendor"("vendorNo");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_userId_key" ON "vendor"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_repairContactId_key" ON "vendor"("repairContactId");

-- CreateIndex
CREATE INDEX "vendor_status_idx" ON "vendor"("status");

-- CreateIndex
CREATE INDEX "budget_status_idx" ON "budget"("status");

-- CreateIndex
CREATE INDEX "budget_categoryId_idx" ON "budget"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_order_poNo_key" ON "purchase_order"("poNo");

-- CreateIndex
CREATE INDEX "purchase_order_status_idx" ON "purchase_order"("status");

-- CreateIndex
CREATE INDEX "purchase_order_vendorId_idx" ON "purchase_order"("vendorId");

-- CreateIndex
CREATE INDEX "purchase_order_budgetId_idx" ON "purchase_order"("budgetId");

-- CreateIndex
CREATE INDEX "po_line_poId_idx" ON "po_line"("poId");

-- CreateIndex
CREATE INDEX "po_line_productId_idx" ON "po_line"("productId");

-- CreateIndex
CREATE INDEX "po_demand_requestItemId_idx" ON "po_demand"("requestItemId");

-- CreateIndex
CREATE UNIQUE INDEX "po_demand_poLineId_requestItemId_key" ON "po_demand"("poLineId", "requestItemId");

-- CreateIndex
CREATE INDEX "delivery_poId_idx" ON "delivery"("poId");

-- CreateIndex
CREATE INDEX "delivery_status_idx" ON "delivery"("status");

-- CreateIndex
CREATE INDEX "delivery_line_poLineId_idx" ON "delivery_line"("poLineId");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_line_deliveryId_poLineId_key" ON "delivery_line"("deliveryId", "poLineId");

-- CreateIndex
CREATE INDEX "delivery_attachment_deliveryId_idx" ON "delivery_attachment"("deliveryId");

-- CreateIndex
CREATE UNIQUE INDEX "grn_grnNo_key" ON "grn"("grnNo");

-- CreateIndex
CREATE INDEX "grn_poId_idx" ON "grn"("poId");

-- CreateIndex
CREATE INDEX "grn_deliveryId_idx" ON "grn"("deliveryId");

-- CreateIndex
CREATE INDEX "grn_line_grnId_idx" ON "grn_line"("grnId");

-- CreateIndex
CREATE INDEX "grn_line_poLineId_idx" ON "grn_line"("poLineId");

-- CreateIndex
CREATE INDEX "po_timeline_poId_idx" ON "po_timeline"("poId");

-- CreateIndex
CREATE INDEX "asset_vendorId_idx" ON "asset"("vendorId");

-- CreateIndex
CREATE INDEX "asset_grnLineId_idx" ON "asset"("grnLineId");

-- CreateIndex
CREATE INDEX "bill_purchaseOrderId_idx" ON "bill"("purchaseOrderId");

-- CreateIndex
CREATE INDEX "bill_vendorId_idx" ON "bill"("vendorId");

-- CreateIndex
CREATE INDEX "bill_kind_status_idx" ON "bill"("kind", "status");

-- AddForeignKey
ALTER TABLE "asset" ADD CONSTRAINT "asset_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset" ADD CONSTRAINT "asset_grnLineId_fkey" FOREIGN KEY ("grnLineId") REFERENCES "grn_line"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill" ADD CONSTRAINT "bill_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bill" ADD CONSTRAINT "bill_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor" ADD CONSTRAINT "vendor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor" ADD CONSTRAINT "vendor_repairContactId_fkey" FOREIGN KEY ("repairContactId") REFERENCES "technician"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor" ADD CONSTRAINT "vendor_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget" ADD CONSTRAINT "budget_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget" ADD CONSTRAINT "budget_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_raisedById_fkey" FOREIGN KEY ("raisedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order" ADD CONSTRAINT "purchase_order_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "po_line" ADD CONSTRAINT "po_line_poId_fkey" FOREIGN KEY ("poId") REFERENCES "purchase_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "po_line" ADD CONSTRAINT "po_line_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "po_demand" ADD CONSTRAINT "po_demand_poLineId_fkey" FOREIGN KEY ("poLineId") REFERENCES "po_line"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "po_demand" ADD CONSTRAINT "po_demand_requestItemId_fkey" FOREIGN KEY ("requestItemId") REFERENCES "request_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_poId_fkey" FOREIGN KEY ("poId") REFERENCES "purchase_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery" ADD CONSTRAINT "delivery_filledById_fkey" FOREIGN KEY ("filledById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_line" ADD CONSTRAINT "delivery_line_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "delivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_line" ADD CONSTRAINT "delivery_line_poLineId_fkey" FOREIGN KEY ("poLineId") REFERENCES "po_line"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_attachment" ADD CONSTRAINT "delivery_attachment_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "delivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_attachment" ADD CONSTRAINT "delivery_attachment_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grn" ADD CONSTRAINT "grn_poId_fkey" FOREIGN KEY ("poId") REFERENCES "purchase_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grn" ADD CONSTRAINT "grn_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "delivery"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grn" ADD CONSTRAINT "grn_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grn_line" ADD CONSTRAINT "grn_line_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "grn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grn_line" ADD CONSTRAINT "grn_line_poLineId_fkey" FOREIGN KEY ("poLineId") REFERENCES "po_line"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "po_timeline" ADD CONSTRAINT "po_timeline_poId_fkey" FOREIGN KEY ("poId") REFERENCES "purchase_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "po_timeline" ADD CONSTRAINT "po_timeline_eventById_fkey" FOREIGN KEY ("eventById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
