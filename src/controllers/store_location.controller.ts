import type { Request, Response } from 'express';
import {
  getStoreLocationsService,
  getStoreLocationByIdService,
  createStoreLocationService,
  updateStoreLocationService,
  deleteStoreLocationService,
} from '../services/store_location.service';
import {
  StoreLocationParamsSchema,
  CreateStoreLocationInput,
  UpdateStoreLocationInput,
} from '../schemas/store_location.schema';
import { requireUserId } from './utils/auth';

export const getStoreLocations = async (req: Request, res: Response) => {
  const locations = await getStoreLocationsService(requireUserId(req));

  res.status(200).json({
    status: 'success',
    data: locations,
  });
};

export const getStoreLocationById = async (
  req: Request<StoreLocationParamsSchema>,
  res: Response,
) => {
  const { storeLocationId } = req.params;

  const location = await getStoreLocationByIdService(
    requireUserId(req),
    storeLocationId,
  );

  res.status(200).json({
    status: 'success',
    data: location,
  });
};

export const createStoreLocation = async (
  req: Request<Record<string, never>, unknown, CreateStoreLocationInput>,
  res: Response,
) => {
  const location = await createStoreLocationService(
    requireUserId(req),
    req.body,
  );

  res.status(201).json({
    status: 'success',
    data: location,
  });
};

export const updateStoreLocation = async (
  req: Request<StoreLocationParamsSchema, unknown, UpdateStoreLocationInput>,
  res: Response,
) => {
  const location = await updateStoreLocationService(
    requireUserId(req),
    req.params.storeLocationId,
    req.body,
  );
  res.status(200).json({ status: 'success', data: location });
};

export const deleteStoreLocation = async (
  req: Request<StoreLocationParamsSchema>,
  res: Response,
) => {
  await deleteStoreLocationService(
    requireUserId(req),
    req.params.storeLocationId,
  );
  res.status(204).send();
};
