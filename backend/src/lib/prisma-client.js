import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client.js";
import { env } from "../config/env.js";

// Tuned for serverless (Vercel): every warm function instance keeps its own pool,
// so keep it small, drop idle sockets before the instance freezes, and fail fast
// instead of hanging when the database proxy can't hand out a connection.
const adapter = new PrismaPg({
  connectionString: env.databaseUrl,
  max: 3,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
});

export const prisma = new PrismaClient({ adapter });
