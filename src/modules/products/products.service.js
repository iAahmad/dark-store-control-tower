
import { Prisma } from "../../../generated/prisma/client.ts";
import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";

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

// Create product
export const createProduct = async (data) => {
  await validateOrganization(data.organizationId);

  validateProductPricing(data.price, data.mrp);

  try {
    return await prisma.product.create({
      data,
      include: {
        organization: true,
      },
    });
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
  return prisma.product.findMany({
    include: {
      organization: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

// Get product by ID
export const getProductById = async (id) => {
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      organization: true,
    },
  });

  if (!product) {
    throw new AppError("Product not found", 404);
  }

  return product;
};

// Update product
export const updateProduct = async (id, data) => {
  const existingProduct = await getProductById(id);

  const updatedPrice = data.price ?? existingProduct.price;
  const updatedMrp = data.mrp ?? existingProduct.mrp;

  validateProductPricing(updatedPrice, updatedMrp);

  try {
    return await prisma.product.update({
      where: { id },
      data,
      include: {
        organization: true,
      },
    });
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

  return prisma.product.update({
    where: { id },
    data: {
      status: "INACTIVE",
    },
  });
};
