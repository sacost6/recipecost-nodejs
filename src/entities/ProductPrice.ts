import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
  Check,
} from 'typeorm';

import { IngredientProduct } from './IngredientProduct';
import { StoreLocation } from './StoreLocation';
import { Retailer } from './Retailer';

@Entity('product_prices')
@Unique('uq_product_price_observation', [
  'productId',
  'storeLocationId',
  'recordedAt',
])
@Check('chk_product_price_nonnegative', `"price" >= 0`)
@Index('idx_product_prices_product_id', ['productId'])
@Index('idx_product_prices_store_location_id', ['storeLocationId'])
@Index('idx_product_prices_retailer_id', ['retailerId'])
@Index(
  'uq_product_price_retailer_observation',
  ['productId', 'retailerId', 'recordedAt'],
  { unique: true, where: '"store_location_id" IS NULL' },
)
export class ProductPrice {
  @PrimaryGeneratedColumn('identity', {
    name: 'price_id',
    type: 'bigint',
  })
  priceId!: string;

  @Column({
    name: 'product_id',
    type: 'bigint',
  })
  productId!: string;

  @Column({
    name: 'retailer_id',
    type: 'bigint',
  })
  retailerId!: string;

  @Column({
    name: 'store_location_id',
    type: 'bigint',
    nullable: true,
  })
  storeLocationId!: string | null;

  @Column({
    type: 'numeric',
    precision: 12,
    scale: 2,
  })
  price!: string;

  @Column({ type: 'varchar', length: 20, default: 'manual' })
  source!: 'manual' | 'kroger';

  @Column({
    name: 'currency_code',
    type: 'char',
    length: 3,
    default: 'USD',
  })
  currencyCode!: string;

  @Column({
    name: 'recorded_at',
    type: 'timestamptz',
    default: () => 'CURRENT_TIMESTAMP',
  })
  recordedAt!: Date;

  @ManyToOne(() => IngredientProduct, (product) => product.prices, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'product_id',
  })
  product!: IngredientProduct;

  @ManyToOne(() => Retailer, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'retailer_id',
  })
  retailer!: Retailer;

  @ManyToOne(() => StoreLocation, (location) => location.prices, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'store_location_id',
  })
  storeLocation!: StoreLocation | null;
}
