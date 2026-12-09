import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import { StoreLocation } from './StoreLocation';

@Entity('users')
@Unique('uq_users_email', ['email'])
@Unique('uq_users_username', ['username'])
export class User {
  @PrimaryGeneratedColumn('identity', {
    name: 'user_id',
    type: 'bigint',
  })
  userId!: string;

  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ name: 'first_name', type: 'varchar', length: 100 })
  firstName!: string;

  @Column({ name: 'last_name', type: 'varchar', length: 100 })
  lastName!: string;

  @Column({ type: 'varchar', length: 30 })
  username!: string;

  @Column({ name: 'default_store_location_id', type: 'bigint', nullable: true })
  defaultStoreLocationId!: string | null;

  @ManyToOne(() => StoreLocation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'default_store_location_id' })
  defaultStoreLocation!: StoreLocation | null;

  @Column({
    name: 'password_hash',
    type: 'text',
    select: false,
  })
  passwordHash!: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamptz',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    type: 'timestamptz',
  })
  updatedAt!: Date;
}
