import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../../middleware/errorHandling/error';
import {
  createStoreLocationService,
  deleteStoreLocationService,
  getStoreLocationByIdService,
  getStoreLocationsService,
  updateStoreLocationService,
} from '../store_location.service';

const repository = vi.hoisted(() => ({
  create: vi.fn(),
  save: vi.fn(),
  find: vi.fn(),
  findOne: vi.fn(),
  findOneBy: vi.fn(),
  merge: vi.fn(),
  delete: vi.fn(),
}));
vi.mock('../../repositories/store_location.repo', () => ({
  storeLocationRepository: repository,
}));

const userId = '9007199254740991';
const storeLocationId = '9007199254740993';
const retailerId = '9007199254740995';
const retailer = { retailerId, name: 'Market' };
const location = {
  storeLocationId,
  retailerId,
  storeNumber: null,
  addressLine1: '123 Main St',
  addressLine2: null,
  city: 'Madison',
  stateCode: 'WI',
  postalCode: '53703',
  countryCode: 'US',
  retailer,
};
const input = {
  retailerId,
  streetName: '123 Main St',
  city: 'Madison',
  stateCode: 'WI',
  postalCode: '53703',
  countryCode: 'US',
};

beforeEach(() => {
  vi.resetAllMocks();
  repository.create.mockImplementation((value) => ({ ...value }));
  repository.save.mockResolvedValue({ storeLocationId });
  repository.find.mockResolvedValue([location]);
  repository.findOne.mockResolvedValue(location);
});

describe('store location reads', () => {
  it('lists locations with retailer names and stable retailer ordering', async () => {
    await expect(getStoreLocationsService(userId)).resolves.toEqual([location]);
    expect(repository.find).toHaveBeenCalledExactlyOnceWith({
      where: { userId },
      relations: { retailer: true },
      order: { retailerId: 'ASC' },
    });
  });

  it('loads a location and retailer by exact bigint ID', async () => {
    await expect(
      getStoreLocationByIdService(userId, storeLocationId),
    ).resolves.toBe(location);
    expect(repository.findOne).toHaveBeenCalledExactlyOnceWith({
      where: { storeLocationId, userId },
      relations: { retailer: true },
    });
  });

  it('returns 404 when a location does not exist or belongs to another user', async () => {
    repository.findOne.mockResolvedValue(null);
    await expect(
      getStoreLocationByIdService(userId, storeLocationId),
    ).rejects.toEqual(new HttpError(404, 'Store location does not exist.'));
  });
});

describe('store location creation', () => {
  it('maps form fields, defaults optional values, then returns the hydrated retailer', async () => {
    await expect(createStoreLocationService(userId, input)).resolves.toBe(
      location,
    );

    expect(repository.create).toHaveBeenCalledExactlyOnceWith({
      userId,
      retailerId,
      storeNumber: null,
      addressLine1: '123 Main St',
      addressLine2: null,
      city: 'Madison',
      stateCode: 'WI',
      postalCode: '53703',
      countryCode: 'US',
      krogerLocationId: null,
    });
    expect(repository.save).toHaveBeenCalledOnce();
    expect(repository.findOne).toHaveBeenCalledExactlyOnceWith({
      where: { storeLocationId, userId },
      relations: { retailer: true },
    });
  });

  it('preserves explicitly supplied nullable fields', async () => {
    const completeInput = {
      ...input,
      storeNumber: ' 004 ',
      addressLine2: ' Suite 3 ',
      stateCode: null,
      postalCode: null,
    };
    await createStoreLocationService(userId, completeInput);
    expect(repository.create).toHaveBeenCalledExactlyOnceWith({
      userId,
      retailerId,
      storeNumber: ' 004 ',
      addressLine1: '123 Main St',
      addressLine2: ' Suite 3 ',
      city: 'Madison',
      stateCode: null,
      postalCode: null,
      countryCode: 'US',
      krogerLocationId: null,
    });
  });

  it('reports a server error if the saved location cannot be reloaded', async () => {
    repository.findOne.mockResolvedValue(null);
    await expect(createStoreLocationService(userId, input)).rejects.toEqual(
      new HttpError(500, 'Unable to load the created store location.'),
    );
  });

  it('propagates database errors from the insert', async () => {
    const error = new Error('database unavailable');
    repository.save.mockRejectedValue(error);
    await expect(createStoreLocationService(userId, input)).rejects.toBe(error);
    expect(repository.findOne).not.toHaveBeenCalled();
  });
});

describe('store location ownership', () => {
  it("does not update another user's store", async () => {
    repository.findOneBy.mockResolvedValue(null);
    await expect(
      updateStoreLocationService(userId, storeLocationId, {
        city: 'Elsewhere',
      }),
    ).rejects.toEqual(new HttpError(404, 'Store location does not exist.'));
    expect(repository.findOneBy).toHaveBeenCalledExactlyOnceWith({
      storeLocationId,
      userId,
    });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it("does not delete another user's store", async () => {
    repository.findOneBy.mockResolvedValue(null);
    await expect(
      deleteStoreLocationService(userId, storeLocationId),
    ).rejects.toEqual(new HttpError(404, 'Store location does not exist.'));
    expect(repository.delete).not.toHaveBeenCalled();
  });
});
