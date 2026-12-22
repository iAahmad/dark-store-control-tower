import { Prisma } from "../../../generated/prisma/client.ts";
import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";

export const createCity = async (data) => {
  try {
    return await prisma.city.create({
      data: {
        name: data.name,
        state: data.state,
        country: data.country,
      },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        "This city already exists in this state and country",
        409
      );
    }

    throw error;
  }
};

export const getCities = async () => {
  return prisma.city.findMany({
    orderBy: { name: "asc" },
  });
};

export const getCityById = async (id) => {
  const city = await prisma.city.findUnique({
    where: { id },
  });

  if (!city) {
    throw new AppError("City not found", 404);
  }

  return city;
};

export const updateCity = async (id, data) => {
  await getCityById(id);

  try {
    return await prisma.city.update({
      where: { id },
      data,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new AppError(
        "This city already exists in this state and country",
        409
      );
    }

    throw error;
  }
};