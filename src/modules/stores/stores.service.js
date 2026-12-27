
import { Prisma } from "../../../generated/prisma/client.ts";
import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";
import {
  getCache,
  setCache,
  deleteCache,
} from "../../utils/cache.js";

const STORE_LIST_CACHE_KEY = "stores:list:v1";
const STORE_CACHE_PREFIX = "stores:detail:v1";
const STORE_CACHE_TTL = 60;

const getStoreCacheKey = (id) => `${STORE_CACHE_PREFIX}:${id}`;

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
    const store = await prisma.store.create({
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

    await deleteCache(STORE_LIST_CACHE_KEY);

    return store;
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
  const cachedStores = await getCache(STORE_LIST_CACHE_KEY);

  if (cachedStores !== null) {
    return cachedStores;
  }

  const stores = await prisma.store.findMany({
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

  await setCache(STORE_LIST_CACHE_KEY, stores, STORE_CACHE_TTL);

  return stores;
};

export const getStoreById = async (id) => {
  const cacheKey = getStoreCacheKey(id);
  const cachedStore = await getCache(cacheKey);

  if (cachedStore !== null) {
    return cachedStore;
  }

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

  await setCache(cacheKey, store, STORE_CACHE_TTL);

  return store;
};

export const updateStore = async (id, data) => {
  await getStoreById(id);

  if (data.organizationCityId) {
    await validateOrganizationCity(data.organizationCityId);
  }

  try {
    const store = await prisma.store.update({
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

    await deleteCache(
      STORE_LIST_CACHE_KEY,
      getStoreCacheKey(id)
    );

    return store;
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

  const updatedStore = await prisma.store.update({
    where: { id },
    data: {
      status: "INACTIVE",
    },
  });

  await deleteCache(
    STORE_LIST_CACHE_KEY,
    getStoreCacheKey(id)
  );

  return updatedStore;
};
