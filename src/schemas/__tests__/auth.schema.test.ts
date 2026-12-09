import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  loginSchema,
  logoutSchema,
  registerSchema,
  updateProfileSchema,
} from '../auth.schema';

const email = 'alice@example.com';
const password = '  My Unchanged Password  ';
const profile = { firstName: 'Alice', lastName: 'Smith', username: 'alice_s' };

describe.each([
  {
    name: 'registerSchema',
    schema: registerSchema,
    extra: profile,
    maxPassword: 64,
  },
  { name: 'loginSchema', schema: loginSchema, extra: {}, maxPassword: 128 },
])('$name', ({ schema, extra, maxPassword }) => {
  it('normalizes email before validation and preserves the exact password', () => {
    expect(
      schema.parse({
        body: { ...extra, email: ' \tAlice@Example.COM\n', password },
      }),
    ).toEqual({ body: { ...extra, email, password } });
  });

  it.each(['not-an-email', 'alice@', '@example.com', 'alice @example.com', ''])(
    'rejects invalid email %j',
    (invalidEmail) => {
      expect(
        schema.safeParse({ body: { ...extra, email: invalidEmail, password } })
          .success,
      ).toBe(false);
    },
  );

  it('accepts a 254-character email and rejects a longer address', () => {
    const longestEmail = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(57)}.com`;
    expect(longestEmail).toHaveLength(254);
    expect(
      schema.safeParse({ body: { ...extra, email: longestEmail, password } })
        .success,
    ).toBe(true);
    expect(
      schema.safeParse({
        body: { ...extra, email: `${longestEmail}a`, password },
      }).success,
    ).toBe(false);
  });

  it.each(['email', 'password'] as const)(
    'requires %s to be a string',
    (field) => {
      for (const value of [undefined, null, 42, true, [], {}]) {
        expect(
          schema.safeParse({
            body: { ...extra, email, password, [field]: value },
          }).success,
        ).toBe(false);
      }
    },
  );

  it.each(['userId', 'passwordHash', 'role'])(
    'rejects client-supplied %s',
    (field) => {
      expect(
        schema.safeParse({
          body: { ...extra, email, password, [field]: 'forged' },
        }).success,
      ).toBe(false);
    },
  );

  it.each([undefined, null, [], 'credentials', {}])(
    'rejects invalid body %j',
    (body) => {
      expect(schema.safeParse({ body }).success).toBe(false);
    },
  );

  it('accepts the maximum password length and rejects one character more', () => {
    expect(
      schema.safeParse({
        body: { ...extra, email, password: 'a'.repeat(maxPassword) },
      }).success,
    ).toBe(true);
    expect(
      schema.safeParse({
        body: { ...extra, email, password: 'a'.repeat(maxPassword + 1) },
      }).success,
    ).toBe(false);
  });
});

describe.each([
  {
    name: 'registerSchema',
    parse: (password: unknown) =>
      registerSchema.safeParse({ body: { ...profile, email, password } }),
  },
  {
    name: 'changePasswordSchema',
    parse: (newPassword: unknown) =>
      changePasswordSchema.safeParse({
        body: { oldPassword: 'any old password', newPassword },
      }),
  },
])('$name new password policy', ({ parse }) => {
  it('requires 12 to 64 characters', () => {
    expect(parse('a'.repeat(11)).success).toBe(false);
    expect(parse('a'.repeat(12)).success).toBe(true);
    expect(parse('a'.repeat(64)).success).toBe(true);
    expect(parse('a'.repeat(65)).success).toBe(false);
  });

  it.each([
    ' !"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~',
    'correct horse battery staple',
    'pässwörd mit ümlauten',
    'пароль-пароль-пароль',
    '密码密码密码密码密码密码',
    '🔑🔑🔑🔑🔑🔑🔑🔑🔑🔑🔑🔑',
  ])(
    'allows printable characters including spaces and Unicode: %j',
    (value) => {
      expect(parse(value).success).toBe(true);
    },
  );

  it.each(['\t', '\n', '\r', '\u0000', '\u0007', '\u001b', '\u007f', '\u0085'])(
    'rejects the control character %j',
    (control) => {
      expect(parse(`long enough pass${control}word`).success).toBe(false);
    },
  );
});

describe('changePasswordSchema current password', () => {
  it('still accepts current passwords created under earlier rules', () => {
    for (const oldPassword of ['short', 'a'.repeat(128)]) {
      expect(
        changePasswordSchema.safeParse({
          body: { oldPassword, newPassword: 'a'.repeat(12) },
        }).success,
      ).toBe(true);
    }
  });
});

describe('login password policy', () => {
  it('accepts short passwords for verification without applying the registration minimum', () => {
    expect(
      loginSchema.parse({ body: { email, password: 'a' } }).body.password,
    ).toBe('a');
    expect(
      loginSchema.safeParse({ body: { email, password: '' } }).success,
    ).toBe(false);
  });
});

describe('logoutSchema', () => {
  it('normalizes an email when this optional request schema is used', () => {
    expect(
      logoutSchema.parse({ body: { email: ' Alice@Example.COM ' } }),
    ).toEqual({ body: { email } });
  });

  it('rejects invalid email and additional body fields', () => {
    expect(logoutSchema.safeParse({ body: { email: 'invalid' } }).success).toBe(
      false,
    );
    expect(
      logoutSchema.safeParse({ body: { email, userId: '123' } }).success,
    ).toBe(false);
  });
});

describe.each([
  {
    name: 'registerSchema',
    schema: registerSchema,
    extra: { email, password },
  },
  { name: 'updateProfileSchema', schema: updateProfileSchema, extra: {} },
])('$name profile fields', ({ schema, extra }) => {
  const parse = (fields: Record<string, unknown>) =>
    schema.safeParse({ body: { ...extra, ...profile, ...fields } });

  it('trims names and trims and lowercases the username', () => {
    const result = parse({
      firstName: '  Alice ',
      lastName: '\tSmith\n',
      username: '  Alice_Smith_1 ',
    });
    expect(result.success).toBe(true);
    expect(result.data?.body).toMatchObject({
      firstName: 'Alice',
      lastName: 'Smith',
      username: 'alice_smith_1',
    });
  });

  it.each(['firstName', 'username'] as const)(
    'requires %s to be a non-blank string',
    (field) => {
      for (const value of [undefined, null, 42, [], '', '   ']) {
        expect(parse({ [field]: value }).success).toBe(false);
      }
    },
  );

  it('treats lastName as optional, storing a missing or blank value as empty', () => {
    for (const value of [undefined, '', '   ']) {
      const result = parse({ lastName: value });
      expect(result.success).toBe(true);
      expect(result.data?.body.lastName).toBe('');
    }
    for (const value of [null, 42, []]) {
      expect(parse({ lastName: value }).success).toBe(false);
    }
  });

  it.each(['firstName', 'lastName'] as const)(
    'accepts a 100-character %s and rejects a longer one',
    (field) => {
      expect(parse({ [field]: 'a'.repeat(100) }).success).toBe(true);
      expect(parse({ [field]: 'a'.repeat(101) }).success).toBe(false);
    },
  );

  it('accepts usernames of 3 to 30 characters only', () => {
    expect(parse({ username: 'abc' }).success).toBe(true);
    expect(parse({ username: 'a'.repeat(30) }).success).toBe(true);
    expect(parse({ username: 'ab' }).success).toBe(false);
    expect(parse({ username: 'a'.repeat(31) }).success).toBe(false);
    // Surrounding whitespace is trimmed before the length check.
    expect(parse({ username: ` ${'a'.repeat(30)} ` }).success).toBe(true);
  });

  it.each(['alice smith', 'alice-smith', 'alice.smith', 'alice@home', 'ålice'])(
    'rejects username %j with characters other than letters, digits and underscores',
    (username) => {
      expect(parse({ username }).success).toBe(false);
    },
  );
});

describe('updateProfileSchema', () => {
  it.each(['email', 'password', 'userId', 'passwordHash'])(
    'rejects client-supplied %s',
    (field) => {
      expect(
        updateProfileSchema.safeParse({
          body: { ...profile, [field]: 'forged' },
        }).success,
      ).toBe(false);
    },
  );
});
