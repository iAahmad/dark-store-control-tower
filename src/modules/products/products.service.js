
import { Prisma } from "../../../generated/prisma/client.ts";
import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";
import {
  getCache,
  setCache,
  deleteCache,
} from "../../utils/cache.js";

const PRODUCT_LIST_CACHE_KEY = "products:list:v1";
const PRODUCT_DETAIL_CACHE_PREFIX = "products:detail:v1";
const PRODUCT_CACHE_TTL = 60;

const getProductDetailCacheKey = (id) =>
  `${PRODUCT_DETAIL_CACHE_PREFIX}:${id}`;

// Validate organization
const validateOrganization = async (organizationId) => {
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
  });

  if (!organization) {
    throw new AppError("Organization not found", 404);
  }

  if (organization.status !== "ACTIVE") {
    throw new AppError(
      "Cannot create or assign products to an inactive organization",
      400
    );
  }

  return organization;
};

// Validate product price and MRP
const validateProductPricing = (price, mrp) => {
  if (Number(price) > Number(mrp)) {
    throw new AppError("Product price cannot be greater than MRP", 400);
  }
};

// Invalidate product caches
const invalidateProductCaches = async (id = null) => {
  const keys = [PRODUCT_LIST_CACHE_KEY];

  if (id) {
    keys.push(getProductDetailCacheKey(id));
  }

  await deleteCache(...keys);
};

// Create product
export const createProduct = async (data) => {
  await validateOrganization(data.organizationId);

  validateProductPricing(data.price, data.mrp);

  try {
    const product = await prisma.product.create({
      data,
      include: {
        organization: true,
      },
    });

    await invalidateProductCaches();

    return product;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        "Product SKU already exists in this organization",
        409
      );
    }

    throw error;
  }
};

// Get all products
export const getProducts = async () => {
  const cachedProducts = await getCache(PRODUCT_LIST_CACHE_KEY);

  if (cachedProducts !== null) {
    return cachedProducts;
  }

  const products = await prisma.product.findMany({
    include: {
      organization: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  await setCache(
    PRODUCT_LIST_CACHE_KEY,
    products,
    PRODUCT_CACHE_TTL
  );

  return products;
};

// Get product by ID
export const getProductById = async (id) => {
  const cacheKey = getProductDetailCacheKey(id);

  const cachedProduct = await getCache(cacheKey);

  if (cachedProduct !== null) {
    return cachedProduct;
  }

  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      organization: true,
    },
  });

  if (!product) {
    throw new AppError("Product not found", 404);
  }

  await setCache(cacheKey, product, PRODUCT_CACHE_TTL);

  return product;
};

// Update product
export const updateProduct = async (id, data) => {
  const existingProduct = await getProductById(id);

  const updatedPrice = data.price ?? existingProduct.price;
  const updatedMrp = data.mrp ?? existingProduct.mrp;

  validateProductPricing(updatedPrice, updatedMrp);

  try {
    const updatedProduct = await prisma.product.update({
      where: { id },
      data,
      include: {
        organization: true,
      },
    });

    await invalidateProductCaches(id);

    return updatedProduct;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        "Product SKU already exists in this organization",
        409
      );
    }

    throw error;
  }
};

// Deactivate product
export const deactivateProduct = async (id) => {
  const product = await getProductById(id);

  if (product.status === "INACTIVE") {
    throw new AppError("Product is already inactive", 400);
  }

  const updatedProduct = await prisma.product.update({
    where: { id },
    data: {
      status: "INACTIVE",
    },
  });

  await invalidateProductCaches(id);

  return updatedProduct;
};
