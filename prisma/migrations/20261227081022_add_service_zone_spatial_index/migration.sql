-- Spatial index for service-zone polygon queries
CREATE INDEX "service_zones_boundary_gist_idx"
ON "service_zones"
USING GIST ("boundary");
