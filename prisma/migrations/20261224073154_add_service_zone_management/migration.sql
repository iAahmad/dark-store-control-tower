
-- Enable PostGIS extension
CREATE EXTENSION IF NOT EXISTS postgis;

-- CreateEnum
CREATE TYPE "service_zone_status" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "service_zones" (
    "id" UUID NOT NULL,
    "store_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "status" "service_zone_status" NOT NULL DEFAULT 'ACTIVE',
    "boundary" geometry(Polygon, 4326),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "service_zones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "service_zones_store_id_idx" ON "service_zones"("store_id");

-- CreateIndex
CREATE INDEX "service_zones_status_idx" ON "service_zones"("status");

-- AddForeignKey
ALTER TABLE "service_zones" ADD CONSTRAINT "service_zones_store_id_fkey" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
