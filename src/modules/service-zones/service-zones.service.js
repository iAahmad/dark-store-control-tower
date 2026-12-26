
import { randomUUID } from "node:crypto";

import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";

const validateStore = async (storeId) => {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
  });

  if (!store) {
    throw new AppError("Store not found", 404);
  }

  if (store.status !== "ACTIVE") {
    throw new AppError(
      "Cannot create a service zone for an inactive store",
      400
    );
  }

  return store;
};

// Create a new service zone
export const createServiceZone = async (data) => {
  await validateStore(data.storeId);

  const geometryJson = JSON.stringify(data.boundary);

  const geometryCheck = await prisma.$queryRaw`
    SELECT
      ST_IsValid(geometry) AS "isValid",
      ST_IsValidReason(geometry) AS reason
    FROM (
      SELECT ST_SetSRID(
        ST_GeomFromGeoJSON(${geometryJson}),
        4326
      ) AS geometry
    ) AS polygon
  `;

  if (!geometryCheck[0].isValid) {
    throw new AppError(
      `Invalid service zone polygon: ${geometryCheck[0].reason}`,
      400
    );
  }

  const id = randomUUID();

  const result = await prisma.$queryRaw`
    INSERT INTO service_zones (
      id,
      store_id,
      name,
      status,
      boundary,
      created_at,
      updated_at
    )
    VALUES (
      ${id}::uuid,
      ${data.storeId}::uuid,
      ${data.name},
      'ACTIVE'::service_zone_status,
      ST_SetSRID(
        ST_GeomFromGeoJSON(${geometryJson}),
        4326
      ),
      NOW(),
      NOW()
    )
    RETURNING
      id,
      store_id AS "storeId",
      name,
      status,
      ST_AsGeoJSON(boundary)::json AS boundary,
      created_at AS "createdAt",
      updated_at AS "updatedAt"
  `;

  return result[0];
};

// Get all service zones
export const getServiceZones = async () => {
  return prisma.$queryRaw`
    SELECT
      id,
      store_id AS "storeId",
      name,
      status,
      ST_AsGeoJSON(boundary)::json AS boundary,
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM service_zones
    ORDER BY created_at DESC
  `;
};

// Get service zone by ID
export const getServiceZoneById = async (id) => {
  const result = await prisma.$queryRaw`
    SELECT
      id,
      store_id AS "storeId",
      name,
      status,
      ST_AsGeoJSON(boundary)::json AS boundary,
      created_at AS "createdAt",
      updated_at AS "updatedAt"
    FROM service_zones
    WHERE id = ${id}::uuid
  `;

  if (result.length === 0) {
    throw new AppError("Service zone not found", 404);
  }

  return result[0];
};

// Check whether customer location is serviceable
export const checkServiceability = async (latitude, longitude) => {
  const matchingStores = await prisma.$queryRaw`
    SELECT DISTINCT ON (s.id)
      s.id AS "storeId",
      s.name AS "storeName",
      s.code AS "storeCode",
      s.address AS "storeAddress",
      s.latitude,
      s.longitude,
      z.id AS "serviceZoneId",
      z.name AS "serviceZoneName"

    FROM service_zones z

    INNER JOIN stores s
      ON s.id = z.store_id

    WHERE
      s.status = 'ACTIVE'::store_status
      AND z.status = 'ACTIVE'::service_zone_status
      AND z.boundary IS NOT NULL

      AND ST_Covers(
        z.boundary,
        ST_SetSRID(
          ST_MakePoint(${longitude}, ${latitude}),
          4326
        )
      )

    ORDER BY s.id, z.created_at DESC
  `;

  return {
    serviceable: matchingStores.length > 0,
    totalStores: matchingStores.length,
    stores: matchingStores,
  };
};
