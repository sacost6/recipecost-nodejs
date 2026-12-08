import { storeLocationRepository } from '../repositories/store_location.repo';
import { StoreLocation } from '../entities/StoreLocation';
import {
  CreateStoreLocationInput,
  UpdateStoreLocationInput,
} from '../schemas/store_location.schema';
import { HttpError } from '../middleware/errorHandling/error';

export const getStoreLocationsService = async (): Promise<StoreLocation[]> => {
  return storeLocationRepository.find({
    relations: { retailer: true },
    order: { retailerId: 'ASC' },
  });
};

export const getStoreLocationByIdService = async (
  storeLocationId: string,
): Promise<StoreLocation> => {
  const location = await storeLocationRepository.findOne({
    where: { storeLocationId },
    relations: { retailer: true },
  });

  if (!location) {
    throw new HttpError(404, 'Store location does not exist.');
  }

  return location;
};

export const createStoreLocationService = async (
  input: CreateStoreLocationInput,
): Promise<StoreLocation> => {
  const storeLocation = storeLocationRepository.create({
    retailerId: input.retailerId,
    storeNumber: input.storeNumber ?? null,
    addressLine1: input.streetName,
    addressLine2: input.addressLine2 ?? null,
    city: input.city,
    stateCode: input.stateCode ?? null,
    postalCode: input.postalCode ?? null,
    countryCode: input.countryCode,
    krogerLocationId: input.krogerLocationId ?? null,
  });

  const savedLocation = await storeLocationRepository.save(storeLocation);
  const locationWithRetailer = await storeLocationRepository.findOne({
    where: { storeLocationId: savedLocation.storeLocationId },
    relations: { retailer: true },
  });

  if (!locationWithRetailer) {
    throw new HttpError(500, 'Unable to load the created store location.');
  }

  return locationWithRetailer;
};

export const updateStoreLocationService = async (
  storeLocationId: string,
  input: UpdateStoreLocationInput,
): Promise<StoreLocation> => {
  const location = await storeLocationRepository.findOneBy({ storeLocationId });
  if (!location) throw new HttpError(404, 'Store location does not exist.');
  const changes: Partial<StoreLocation> = {};
  if (input.retailerId !== undefined) changes.retailerId = input.retailerId;
  if (input.storeNumber !== undefined) changes.storeNumber = input.storeNumber;
  if (input.streetName !== undefined) changes.addressLine1 = input.streetName;
  if (input.addressLine2 !== undefined)
    changes.addressLine2 = input.addressLine2;
  if (input.stateCode !== undefined) changes.stateCode = input.stateCode;
  if (input.city !== undefined) changes.city = input.city;
  if (input.postalCode !== undefined) changes.postalCode = input.postalCode;
  if (input.countryCode !== undefined) changes.countryCode = input.countryCode;
  if (input.krogerLocationId !== undefined) {
    changes.krogerLocationId = input.krogerLocationId;
  }
  storeLocationRepository.merge(location, changes);
  const saved = await storeLocationRepository.save(location);
  const hydrated = await storeLocationRepository.findOne({
    where: { storeLocationId: saved.storeLocationId },
    relations: { retailer: true },
  });
  if (!hydrated) {
    throw new HttpError(500, 'Unable to load the updated store location.');
  }
  return hydrated;
};

export const deleteStoreLocationService = async (
  storeLocationId: string,
): Promise<void> => {
  const location = await storeLocationRepository.findOneBy({ storeLocationId });
  if (!location) throw new HttpError(404, 'Store location does not exist.');
  const { productPriceRepository } =
    await import('../repositories/product_price.repo');
  const priceCount = await productPriceRepository.count({
    where: { storeLocationId },
  });
  if (priceCount > 0) {
    throw new HttpError(
      409,
      `This store has ${priceCount} recorded ${priceCount === 1 ? 'price' : 'prices'} and cannot be deleted.`,
    );
  }
  await storeLocationRepository.delete({ storeLocationId });
};
