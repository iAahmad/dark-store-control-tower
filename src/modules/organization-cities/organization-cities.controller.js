
import * as organizationCityService from "./organization-cities.service.js";

export const assignCity = async (req, res) => {
  const { organizationId } = req.params;
  const { cityId } = req.body;

  const result = await organizationCityService.assignCityToOrganization(
    organizationId,
    cityId
  );

  res.status(201).json({
    success: true,
    message: "City assigned to organization successfully",
    data: result,
  });
};

export const getOrganizationCities = async (req, res) => {
  const { organizationId } = req.params;

  const cities = await organizationCityService.getOrganizationCities(
    organizationId
  );

  res.status(200).json({
    success: true,
    results: cities.length,
    data: cities,
  });
};

export const removeCity = async (req, res) => {
  const { organizationId, cityId } = req.params;

  const result = await organizationCityService.removeCityFromOrganization(
    organizationId,
    cityId
  );

  res.status(200).json({
    success: true,
    message: "City removed from organization successfully",
    data: result,
  });
};
