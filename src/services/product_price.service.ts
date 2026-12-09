import { productPriceRepository } from '../repositories/product_price.repo';
import { ingredientProductRepository } from '../repositories/ingredient_product.repo';
import { ProductPrice } from '../entities/ProductPrice';
import { HttpError } from '../middleware/errorHandling/error';
import { getIngredientProductByIdService } from './ingredient_product.service';
import { getStoreLocationByIdService } from './store_location.service';
import { getRetailerByIdService } from './retailer.service';
import {
  CreateProductPriceInput,
  UpdateProductPriceInput,
} from '../schemas/product_price.schema';

const priceRelations = { retailer: true } as const;

/**
 * Resolves the retailer and optional store for a price. A store must belong
 * to the given retailer; without a retailer, the store's retailer is used.
 */
const resolvePriceLocation = async (
  userId: string,
  input: {
    retailerId?: string;
    storeLocationId?: string | null;
  },
): Promise<{ retailerId: string; storeLocationId: string | null }> => {
  if (input.storeLocationId) {
    const store = await getStoreLocationByIdService(
      userId,
      input.storeLocationId,
    );
    if (
      input.retailerId !== undefined &&
      input.retailerId !== store.retailerId
    ) {
      throw new HttpError(
        400,
        'The selected store does not belong to the selected retailer.',
      );
    }
    return {
      retailerId: store.retailerId,
      storeLocationId: store.storeLocationId,
    };
  }

  if (input.retailerId === undefined) {
    throw new HttpError(400, 'A retailer is required.');
  }
  await getRetailerByIdService(input.retailerId);
  return { retailerId: input.retailerId, storeLocationId: null };
};

export const getProductPricesService = async (
  userId: string,
): Promise<ProductPrice[]> => {
  return productPriceRepository.find({
    where: { product: { userId } },
    relations: priceRelations,
    order: { recordedAt: 'DESC', priceId: 'DESC' },
  });
};

export const getProductPriceByIdService = async (
  userId: string,
  priceId: string,
): Promise<ProductPrice> => {
  const productPrice = await productPriceRepository.findOne({
    where: { priceId, product: { userId } },
    relations: priceRelations,
  });

  if (!productPrice) {
    throw new HttpError(404, 'Price not found.');
  }

  return productPrice;
};

export const getProductPricesByProductIdService = async (
  userId: string,
  productId: string,
): Promise<ProductPrice[]> => {
  await getIngredientProductByIdService(userId, productId);

  return productPriceRepository.find({
    where: { productId, product: { userId } },
    relations: priceRelations,
    order: { recordedAt: 'DESC', priceId: 'DESC' },
  });
};

export const createProductPriceService = async (
  userId: string,
  input: CreateProductPriceInput,
): Promise<ProductPrice> => {
  await getIngredientProductByIdService(userId, input.productId);
  const location = await resolvePriceLocation(userId, input);

  const productPrice = productPriceRepository.create({
    productId: input.productId,
    ...location,
    price: input.price,
    currencyCode: input.currencyCode,
    source: input.source ?? 'manual',
    ...(input.recordedAt ? { recordedAt: new Date(input.recordedAt) } : {}),
  });

  const saved = await productPriceRepository.save(productPrice);
  return getProductPriceByIdService(userId, saved.priceId);
};

// Keep the ownership check in each write's SQL predicate as well as in reads.
const ownedProductIdsQuery = () =>
  ingredientProductRepository
    .createQueryBuilder('ownedProduct')
    .select('ownedProduct.productId')
    .where('ownedProduct.userId = :userId')
    .getQuery();

export const updateProductPriceService = async (
  userId: string,
  priceId: string,
  input: UpdateProductPriceInput,
): Promise<ProductPrice> => {
  const location = await resolvePriceLocation(userId, input);
  const result = await productPriceRepository
    .createQueryBuilder()
    .update()
    .set({
      ...location,
      price: input.price,
      currencyCode: input.currencyCode,
    })
    .where('"price_id" = :priceId', { priceId })
    .andWhere(`"product_id" IN (${ownedProductIdsQuery()})`, { userId })
    .execute();

  if (result.affected === 0) {
    throw new HttpError(404, 'Price not found.');
  }

  return getProductPriceByIdService(userId, priceId);
};

export const deleteProductPriceService = async (
  userId: string,
  priceId: string,
): Promise<void> => {
  const result = await productPriceRepository
    .createQueryBuilder()
    .delete()
    .where('"price_id" = :priceId', { priceId })
    .andWhere(`"product_id" IN (${ownedProductIdsQuery()})`, { userId })
    .execute();

  if (result.affected === 0) {
    throw new HttpError(404, 'Price not found.');
  }
};
