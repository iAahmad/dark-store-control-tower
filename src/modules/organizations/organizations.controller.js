import * as organizationService from "./organizations.service.js";

export const createOrganization = async (req, res) => {
  const organization = await organizationService.createOrganization(
    req.body
  );

  res.status(201).json({
    success: true,
    message: "Organization created successfully",
    data: organization,
  });
};

export const getOrganizations = async (req, res) => {
  const organizations = await organizationService.getOrganizations();

  res.status(200).json({
    success: true,
    results: organizations.length,
    data: organizations,
  });
};

export const getOrganizationById = async (req, res) => {
  const organization = await organizationService.getOrganizationById(
    req.params.id
  );

  res.status(200).json({
    success: true,
    data: organization,
  });
};

export const updateOrganization = async (req, res) => {
  const organization = await organizationService.updateOrganization(
    req.params.id,
    req.body
  );

  res.status(200).json({
    success: true,
    message: "Organization updated successfully",
    data: organization,
  });
};

export const deactivateOrganization = async (req, res) => {
  const organization = await organizationService.deactivateOrganization(
    req.params.id
  );

  res.status(200).json({
    success: true,
    message: "Organization deactivated successfully",
    data: organization,
  });
};