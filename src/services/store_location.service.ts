import { storeLocationRepository } from '../repositories/store_location.repo';
import { StoreLocation } from '../entities/StoreLocation';
import {
  CreateStoreLocationInput,
  UpdateStoreLocationInput,
} from '../schemas/store_location.schema';
import { HttpError } from '../middleware/errorHandling/error';

const notFound = () => new HttpError(404, 'Store location does not exist.');

// Store locations are private: every lookup is scoped to the owning user, and
// another user's store is reported as missing.
export const getStoreLocationsService = async (
  userId: string,
): Promise<StoreLocation[]> => {
  return storeLocationRepository.find({
    where: { userId },
    relations: { retailer: true },
    order: { retailerId: 'ASC' },
  });
};

export const getStoreLocationByIdService = async (
  userId: string,
  storeLocationId: string,
): Promise<StoreLocation> => {
  const location = await storeLocationRepository.findOne({
    where: { storeLocationId, userId },
    relations: { retailer: true },
  });

  if (!location) {
    throw notFound();
  }

  return location;
};

export const createStoreLocationService = async (
  userId: string,
  input: CreateStoreLocationInput,
): Promise<StoreLocation> => {
  const storeLocation = storeLocationRepository.create({
    userId,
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
    where: { storeLocationId: savedLocation.storeLocationId, userId },
    relations: { retailer: true },
  });

  if (!locationWithRetailer) {
    throw new HttpError(500, 'Unable to load the created store location.');
  }

  return locationWithRetailer;
};

export const updateStoreLocationService = async (
  userId: string,
  storeLocationId: string,
  input: UpdateStoreLocationInput,
): Promise<StoreLocation> => {
  const location = await storeLocationRepository.findOneBy({
    storeLocationId,
    userId,
  });
  if (!location) throw notFound();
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
    where: { storeLocationId: saved.storeLocationId, userId },
    relations: { retailer: true },
  });
  if (!hydrated) {
    throw new HttpError(500, 'Unable to load the updated store location.');
  }
  return hydrated;
};

export const deleteStoreLocationService = async (
  userId: string,
  storeLocationId: string,
): Promise<void> => {
  const location = await storeLocationRepository.findOneBy({
    storeLocationId,
    userId,
  });
  if (!location) throw notFound();
  const { productPriceRepository } =
    await import('../repositories/product_price.repo.js');
  const priceCount = await productPriceRepository.count({
    where: { storeLocationId },
  });
  if (priceCount > 0) {
    throw new HttpError(
      409,
      `This store has ${priceCount} recorded ${priceCount === 1 ? 'price' : 'prices'} and cannot be deleted.`,
    );
  }
  await storeLocationRepository.delete({ storeLocationId, userId });
};
