-- CreateTable
CREATE TABLE "cities" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "state" VARCHAR(100) NOT NULL,
    "country" VARCHAR(80) NOT NULL DEFAULT 'India',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_cities" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "city_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_cities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cities_state_idx" ON "cities"("state");

-- CreateIndex
CREATE UNIQUE INDEX "cities_name_state_country_key" ON "cities"("name", "state", "country");

-- CreateIndex
CREATE INDEX "organization_cities_city_id_idx" ON "organization_cities"("city_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_cities_organization_id_city_id_key" ON "organization_cities"("organization_id", "city_id");

-- AddForeignKey
ALTER TABLE "organization_cities" ADD CONSTRAINT "organization_cities_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_cities" ADD CONSTRAINT "organization_cities_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "cities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
