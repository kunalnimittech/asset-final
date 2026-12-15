import { Router } from "express";
import { prisma } from "../../lib/prisma-client.js";
import { TAG, cached } from "../../lib/cache.js";
import { requireAuth } from "../../middleware/auth.js";
import { can } from "../../lib/permissions.js";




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
        specifications: true,
        imageUrl: true,
        subcategory: { select: { id: true, name: true } },
        category: { select: { name: true, kind: true } },
      },
    }),
    { tags: [TAG.CATALOG] },
  );
  
  res.json(can(req.user, "prices.view") ? products : products.map(({ unitPrice: _price, ...p }) => p));
});

export default router;
