import * as z from 'zod';
import { emailSchema, positiveBigintIdSchema } from './common.schema';

const profileFields = {
  firstName: z.string().trim().min(1).max(100),
  // Last name is optional; an omitted or blank value is stored as ''.
  lastName: z.string().trim().max(100).default(''),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(30)
    .regex(/^[a-z0-9_]+$/, 'Use only letters, numbers, and underscores.'),
};

// Rules for choosing a new password. Login and current-password checks stay
// lenient so passwords created under earlier rules still verify.
export const newPasswordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters.')
  .max(64, 'Password must be at most 64 characters.')
  .regex(/^\P{Cc}*$/u, 'Password cannot contain control characters.');

export const registerSchema = z.object({
  body: z.strictObject({
    ...profileFields,
    email: emailSchema,
    password: newPasswordSchema,
  }),
});

export const updateProfileSchema = z.object({
  body: z.strictObject(profileFields),
});

export const loginSchema = z.object({
  body: z.strictObject({
    email: emailSchema,
    password: z.string().min(1).max(128),
  }),
});

export const logoutSchema = z.object({
  body: z.strictObject({
    email: emailSchema,
  }),
});

export const changePasswordSchema = z.object({
  body: z.strictObject({
    oldPassword: z.string().min(1).max(128),
    newPassword: newPasswordSchema,
  }),
});

export const defaultStoreSchema = z.object({
  body: z.strictObject({
    storeLocationId: positiveBigintIdSchema.nullable(),
  }),
});

export type DefaultStoreInput = z.infer<typeof defaultStoreSchema>['body'];

export type RegisterInput = z.infer<typeof registerSchema>['body'];
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>['body'];
export type LoginInput = z.infer<typeof loginSchema>['body'];
export type LogoutInput = z.infer<typeof logoutSchema>['body'];
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>['body'];
