import * as z from 'zod';
import { emailSchema } from './common.schema';

export const registerSchema = z.object({
  body: z.strictObject({
    email: emailSchema,
    password: z.string().min(8).max(128),
  }),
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
    newPassword: z.string().min(8).max(128),
  }),
});

export type RegisterInput = z.infer<typeof registerSchema>['body'];
export type LoginInput = z.infer<typeof loginSchema>['body'];
export type LogoutInput = z.infer<typeof logoutSchema>['body'];
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>['body'];
