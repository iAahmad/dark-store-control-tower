import * as serviceZoneService from "./service-zones.service.js";

// CREATE SERVICE ZONE
export const createServiceZone = async (req, res) => {
  const serviceZone = await serviceZoneService.createServiceZone(
    req.body
  );

  res.status(201).json({
    success: true,
    message: "Service zone created successfully",
    data: serviceZone,
  });
};

// GET ALL SERVICE ZONES
export const getServiceZones = async (req, res) => {
  const serviceZones = await serviceZoneService.getServiceZones();

  res.status(200).json({
    success: true,
    results: serviceZones.length,
    data: serviceZones,
  });
};

// GET SERVICE ZONE BY ID
export const getServiceZoneById = async (req, res) => {
  const serviceZone = await serviceZoneService.getServiceZoneById(
    req.params.id
  );

  res.status(200).json({
    success: true,
    data: serviceZone,
  });
};