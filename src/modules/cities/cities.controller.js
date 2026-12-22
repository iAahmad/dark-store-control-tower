
import * as cityService from "./cities.service.js";

// CREATE CITY
export const createCity = async (req, res) => {
  const city = await cityService.createCity(req.body);

  res.status(201).json({
    success: true,
    message: "City created successfully",
    data: city,
  });
};

// GET ALL CITIES
export const getCities = async (req, res) => {
  const cities = await cityService.getCities();

  res.status(200).json({
    success: true,
    results: cities.length,
    data: cities,
  });
};

// GET CITY BY ID
export const getCityById = async (req, res) => {
  const city = await cityService.getCityById(req.params.id);

  res.status(200).json({
    success: true,
    data: city,
  });
};

// UPDATE CITY
export const updateCity = async (req, res) => {
  const city = await cityService.updateCity(
    req.params.id,
    req.body
  );

  res.status(200).json({
    success: true,
    message: "City updated successfully",
    data: city,
  });
};
