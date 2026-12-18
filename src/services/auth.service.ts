import * as argon2 from 'argon2';
import { userRepository } from '../repositories/user.repo';
import type { User } from '../entities/User';
import type {
  ChangePasswordInput,
  RegisterInput,
  LoginInput,
  UpdateProfileInput,
} from '../schemas/auth.schema';
import { HttpError } from '../middleware/errorHandling/error';

const toPublicUser = (user: User) => ({
  userId: user.userId,
  email: user.email,
  firstName: user.firstName,
  lastName: user.lastName,
  username: user.username,
  defaultStoreLocationId: user.defaultStoreLocationId ?? null,
});

export const registerService = async (input: RegisterInput) => {
  const user = userRepository.create({
    firstName: input.firstName,
    lastName: input.lastName,
    username: input.username,
    email: input.email,
    passwordHash: await argon2.hash(input.password),
  });

  const savedUser = await userRepository.save(user);

  return toPublicUser(savedUser);
};

export const loginService = async (input: LoginInput) => {
  const user = await userRepository
    .createQueryBuilder('user')
    .addSelect('user.passwordHash')
    .where('user.email = :email', { email: input.email })
    .getOne();

  if (!user) {
    throw new HttpError(401, 'Invalid email or password.');
  }

  const passwordMatches = await argon2.verify(
    user.passwordHash,
    input.password,
  );

  if (!passwordMatches) {
    throw new HttpError(401, 'Invalid email or password.');
  }

  return toPublicUser(user);
};

export const getUserService = async (userId: string) => {
  const user = await userRepository.findOneBy({
    userId,
  });

  if (!user) {
    throw new HttpError(404, 'User not found.');
  }

  return toPublicUser(user);
};

export const updateProfileService = async (
  userId: string,
  input: UpdateProfileInput,
) => {
  const user = await userRepository.findOneBy({ userId });
  if (!user) throw new HttpError(404, 'User not found.');

  user.firstName = input.firstName;
  user.lastName = input.lastName;
  user.username = input.username;

  return toPublicUser(await userRepository.save(user));
};

export const updateDefaultStoreService = async (
  userId: string,
  storeLocationId: string | null,
) => {
  if (storeLocationId !== null) {
    const { storeLocationRepository } =
      await import('../repositories/store_location.repo.js');
    const store = await storeLocationRepository.findOneBy({
      storeLocationId,
      userId,
    });
    if (!store) throw new HttpError(404, 'Store location does not exist.');
  }

  const user = await userRepository.findOneBy({ userId });
  if (!user) throw new HttpError(404, 'User not found.');
  user.defaultStoreLocationId = storeLocationId;
  const saved = await userRepository.save(user);
  return toPublicUser(saved);
};

export const changePasswordService = async (
  userId: string,
  input: ChangePasswordInput,
) => {
  const user = await userRepository
    .createQueryBuilder('user')
    .addSelect('user.passwordHash')
    .where('user.userId = :userId', { userId })
    .getOne();

  if (!user) {
    throw new HttpError(404, 'User not found.');
  }

  const passwordMatches = await argon2.verify(
    user.passwordHash,
    input.oldPassword,
  );

  if (!passwordMatches) {
    throw new HttpError(401, 'Current password is incorrect.');
  }

  user.passwordHash = await argon2.hash(input.newPassword);
  await userRepository.save(user);
};
