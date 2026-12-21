import { Prisma } from "../../../generated/prisma/client.ts";

import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";

// CREATE ORGANIZATION
export const createOrganization = async (data) => {
  try {
    return await prisma.organization.create({
      data: {
        name: data.name,
        slug: data.slug,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        "An organization with this slug already exists",
        409
      );
    }

    throw error;
  }
};

// GET ALL ORGANIZATIONS
export const getOrganizations = async () => {
  return prisma.organization.findMany({
    orderBy: {
      createdAt: "desc",
    },
  });
};

// GET ORGANIZATION BY ID
export const getOrganizationById = async (id) => {
  const organization = await prisma.organization.findUnique({
    where: { id },
  });

  if (!organization) {
    throw new AppError("Organization not found", 404);
  }

  return organization;
};

// UPDATE ORGANIZATION
export const updateOrganization = async (id, data) => {
  await getOrganizationById(id);

  return prisma.organization.update({
    where: { id },
    data,
  });
};

// DEACTIVATE ORGANIZATION
export const deactivateOrganization = async (id) => {
  await getOrganizationById(id);

  return prisma.organization.update({
    where: { id },
    data: {
      status: "INACTIVE",
    },
  });
};
