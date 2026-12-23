-- CreateEnum
CREATE TYPE "store_status" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "stores" (
    "id" UUID NOT NULL,
    "organization_city_id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "address" VARCHAR(255) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "status" "store_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stores_code_key" ON "stores"("code");

-- CreateIndex
CREATE INDEX "stores_organization_city_id_idx" ON "stores"("organization_city_id");

-- CreateIndex
CREATE INDEX "stores_status_idx" ON "stores"("status");

-- AddForeignKey
ALTER TABLE "stores" ADD CONSTRAINT "stores_organization_city_id_fkey" FOREIGN KEY ("organization_city_id") REFERENCES "organization_cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
