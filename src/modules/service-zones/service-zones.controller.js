
import {
  createServiceZone,
  getServiceZones,
  getServiceZoneById,
  checkServiceability,
} from "./service-zones.service.js";

// Create service zone
export const createServiceZoneController = async (req, res) => {
  const serviceZone = await createServiceZone(req.body);

  res.status(201).json({
    success: true,
    message: "Service zone created successfully",
    data: serviceZone,
  });
};

// Get all service zones
export const getServiceZonesController = async (req, res) => {
  const serviceZones = await getServiceZones();

  res.status(200).json({
    success: true,
    total: serviceZones.length,
    data: serviceZones,
  });
};

// Get service zone by ID
export const getServiceZoneByIdController = async (req, res) => {
  const serviceZone = await getServiceZoneById(req.params.id);

  res.status(200).json({
    success: true,
    data: serviceZone,
  });
};

// Check customer location serviceability
export const checkServiceabilityController = async (req, res) => {
  const { latitude, longitude } = req.validatedQuery;

  const result = await checkServiceability(latitude, longitude);

  res.status(200).json({
    success: true,
    message: result.serviceable
      ? "Customer location is serviceable"
      : "Customer location is not serviceable",
    data: result,
  });
};
