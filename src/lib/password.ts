import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

const HASH_PREFIX = 'scrypt';
const SALT_BYTES = 16;
const KEY_LENGTH = 64;

// Precomputed dummy hash used to keep login verification constant-time when a username is not found.
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_HASH =
  '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES).toString('hex');
  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `${HASH_PREFIX}$${salt}$${derivedKey.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 3) {
    return false;
  }

  const [prefix, salt, expectedHex] = parts;
  if (prefix !== HASH_PREFIX || !salt || !expectedHex) {
    return false;
  }

  let expectedBuffer: Buffer;
  try {
    expectedBuffer = Buffer.from(expectedHex, 'hex');
  } catch {
    return false;
  }

  if (expectedBuffer.length !== KEY_LENGTH) {
    return false;
  }

  const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  if (derivedKey.length !== expectedBuffer.length) {
    return false;
  }

  return timingSafeEqual(derivedKey, expectedBuffer);
}

export async function verifyDummyPassword(password: string): Promise<void> {
  await verifyPassword(password, `${HASH_PREFIX}$${DUMMY_SALT}$${DUMMY_HASH}`);
}
