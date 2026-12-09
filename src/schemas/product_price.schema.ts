import * as z from 'zod';
import {
  currencyCodeSchema,
  positiveBigintIdSchema,
  nonnegativeDecimal12_2Schema,
} from './common.schema';

const requireRetailerOrStore = {
  message: 'A retailer is required.',
  path: ['retailerId'],
};

// The store location is optional; when it is given, the retailer may be
// omitted and is taken from the store.
const createProductPriceBodySchema = z
  .strictObject({
    productId: positiveBigintIdSchema,
    retailerId: positiveBigintIdSchema.optional(),
    storeLocationId: positiveBigintIdSchema.nullable().optional(),
    price: nonnegativeDecimal12_2Schema,
    currencyCode: currencyCodeSchema,
    source: z.enum(['manual', 'kroger']).optional(),
    recordedAt: z.string().datetime().optional(),
  })
  .refine(
    (body) => body.retailerId !== undefined || Boolean(body.storeLocationId),
    requireRetailerOrStore,
  );

const updateProductPriceBodySchema = z
  .strictObject({
    retailerId: positiveBigintIdSchema.optional(),
    storeLocationId: positiveBigintIdSchema.nullable().optional(),
    price: nonnegativeDecimal12_2Schema,
    currencyCode: currencyCodeSchema,
  })
  .refine(
    (body) => body.retailerId !== undefined || Boolean(body.storeLocationId),
    requireRetailerOrStore,
  );

export const createProductPriceSchema = z.object({
  body: createProductPriceBodySchema,
});

export const productPriceParamsSchema = z.object({
  params: z.object({
    priceId: positiveBigintIdSchema,
  }),
});

export const updateProductPriceSchema = productPriceParamsSchema.extend({
  body: updateProductPriceBodySchema,
});

export type CreateProductPriceInput = z.infer<
  typeof createProductPriceBodySchema
>;
export type UpdateProductPriceInput = z.infer<
  typeof updateProductPriceBodySchema
>;
export type ProductPriceParamsSchema = z.infer<
  typeof productPriceParamsSchema
>['params'];
