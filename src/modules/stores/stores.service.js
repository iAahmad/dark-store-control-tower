
import { Prisma } from "../../../generated/prisma/client.ts";
import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";

const validateOrganizationCity = async (organizationCityId) => {
  const association = await prisma.organizationCity.findUnique({
    where: { id: organizationCityId },
    include: {
      organization: true,
      city: true,
    },
  });

  if (!association) {
    throw new AppError("Organization-city association not found", 404);
  }

  if (association.organization.status !== "ACTIVE") {
    throw new AppError(
      "Cannot create or assign a store to an inactive organization",
      400
    );
  }

  return association;
};

export const createStore = async (data) => {
  await validateOrganizationCity(data.organizationCityId);

  try {
    return await prisma.store.create({
      data,
      include: {
        organizationCity: {
          include: {
            organization: true,
            city: true,
          },
        },
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError("Store code already exists", 409);
    }

    throw error;
  }
};

export const getStores = async () => {
  return prisma.store.findMany({
    include: {
      organizationCity: {
        include: {
          organization: true,
          city: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

export const getStoreById = async (id) => {
  const store = await prisma.store.findUnique({
    where: { id },
    include: {
      organizationCity: {
        include: {
          organization: true,
          city: true,
        },
      },
    },
  });

  if (!store) {
    throw new AppError("Store not found", 404);
  }

  return store;
};

export const updateStore = async (id, data) => {
  await getStoreById(id);

  if (data.organizationCityId) {
    await validateOrganizationCity(data.organizationCityId);
  }

  try {
    return await prisma.store.update({
      where: { id },
      data,
      include: {
        organizationCity: {
          include: {
            organization: true,
            city: true,
          },
        },
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError("Store code already exists", 409);
    }

    throw error;
  }
};

export const deactivateStore = async (id) => {
  const store = await getStoreById(id);

  if (store.status === "INACTIVE") {
    throw new AppError("Store is already inactive", 400);
  }

  return prisma.store.update({
    where: { id },
    data: {
      status: "INACTIVE",
    },
  });
};
