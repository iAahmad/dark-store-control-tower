import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

try {
  await prisma.$connect();

  console.log("PostgreSQL connected through Prisma!");

  const result = await prisma.$queryRaw`
    SELECT PostGIS_Full_Version() AS version
  `;

  console.log("PostGIS verified:", result[0].version);
} catch (error) {
  console.error("Database connection failed:", error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
