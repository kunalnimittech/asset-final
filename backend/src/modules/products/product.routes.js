import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, bump, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";
import { can, requirePermission } from "../../lib/permissions.js";
import { ApiError } from "../../utils/ApiError.js";
import * as catalog from "./product.service.js";




const router = Router();

router.get("/", requireAuth, async (req, res) => {
  const products = await cached("catalog:products", 3600, () =>
    prisma.product.findMany({
      where: { status: "Active" },
      orderBy: [{ categoryId: "asc" }, { subcategoryId: "asc" }, { brand: "asc" }, { productName: "asc" }],
      select: {
        id: true,
        brand: true,
        productName: true,
        model: true,
        unitPrice: true,
        
        hsnCode: true,
        gstRate: true,
        
        reorderLevel: true,
        reorderQty: true,
        pmMonths: true,
        pmIntervalMonths: true,
        specifications: true,
        imageUrl: true,
        subcategory: { select: { id: true, name: true } },
        category: { select: { id: true, name: true, kind: true } },
      },
    }),
    { tags: [TAG.CATALOG] },
  );
  
  res.json(can(req.user, "prices.view") ? products : products.map(({ unitPrice: _price, ...p }) => p));
});






const keeps = requirePermission("catalog.manage");

// Categories and their types, so one call fills a product form's two selects.
router.get("/categories", requireAuth, async (_req, res) => res.json(await catalog.categories()));

router.post("/categories", requireAuth, keeps, async (req, res) => res.status(201).json(await catalog.addCategory(req.body ?? {})));

router.post("/subcategories", requireAuth, keeps, async (req, res) => res.status(201).json(await catalog.addSubcategory(req.body ?? {})));

router.post("/", requireAuth, keeps, async (req, res) => res.status(201).json(await catalog.create(req.body ?? {})));

router.patch("/:id", requireAuth, keeps, async (req, res) => res.json(await catalog.update(req.params.id, req.body ?? {})));

router.patch("/:id/reorder", requireAuth, requirePermission("inventory.reorder"), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw ApiError.notFound("Product not found");

  const product = await prisma.product.findUnique({ where: { id }, select: { id: true, brand: true, productName: true } });
  if (!product) throw ApiError.notFound("Product not found");

  const data = {};
  for (const [field, label] of [
    ["reorderLevel", "The reorder level"],
    ["reorderQty", "The reorder quantity"],
  ]) {
    if (req.body?.[field] === undefined) continue;
    const n = Number(req.body[field]);
    if (!Number.isInteger(n) || n < 0 || n > 9999) throw ApiError.badRequest(`${label} has to be a whole number up to 9999`);
    data[field] = n;
  }
  if (!Object.keys(data).length) throw ApiError.badRequest("Nothing to change");

  const saved = await prisma.product.update({ where: { id }, data, select: { id: true, reorderLevel: true, reorderQty: true } });
  
  await bump(TAG.CATALOG, TAG.INVENTORY, TAG.ORDERS);
  res.json(saved);
});

export default router;
