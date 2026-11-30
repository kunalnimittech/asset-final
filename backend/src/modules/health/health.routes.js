import { Router } from "express";
import { cacheStatus } from "../../lib/cache.js";

const router = Router();

// GET /api/health — also reports Redis: { enabled, driver, ok }.
router.get("/", async (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime(), time: new Date().toISOString(), cache: await cacheStatus() });
});

export default router;
