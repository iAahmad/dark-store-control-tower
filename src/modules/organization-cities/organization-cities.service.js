
import { Prisma } from "../../../generated/prisma/client.ts";
import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";

// 1. Assign a city to an organization
export const assignCityToOrganization = async (
  organizationId,
  cityId
) => {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
  });

  if (!organization) {
    throw new AppError("Organization not found", 404);
  }

  if (organization.status !== "ACTIVE") {
    throw new AppError(
      "Cannot assign a city to an inactive organization",
      400
    );
  }

  const city = await prisma.city.findUnique({
    where: { id: cityId },
  });

  if (!city) {
    throw new AppError("City not found", 404);
  }

  try {
    return await prisma.organizationCity.create({
      data: {
        organizationId,
        cityId,
      },
      include: {
        city: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            status: true,
          },
        },
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        "This city is already assigned to this organization",
        409
      );
    }

    throw error;
  }
};

// 2. Get all cities assigned to an organization
export const getOrganizationCities = async (organizationId) => {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
  });

  if (!organization) {
    throw new AppError("Organization not found", 404);
  }

  return prisma.organizationCity.findMany({
    where: { organizationId },
    include: {
      city: true,
    },
    orderBy: {
      city: {
        name: "asc",
      },
    },
  });
};

// 3. Remove a city assignment from an organization
export const removeCityFromOrganization = async (
  organizationId,
  cityId
) => {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
  });

  if (!organization) {
    throw new AppError("Organization not found", 404);
  }

  const result = await prisma.organizationCity.deleteMany({
    where: {
      organizationId,
      cityId,
    },
  });

  if (result.count === 0) {
    throw new AppError(
      "City assignment not found for this organization",
      404
    );
  }

  return {
    organizationId,
    cityId,
  };
};
