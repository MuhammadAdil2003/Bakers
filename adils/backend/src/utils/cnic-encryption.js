import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { config } from '../config/env.js';
import { ApiError } from './ApiError.js';

const getKey = () => {
  const key = config.cnicEncryptionKey;
  if (!key || !/^[a-f\d]{64}$/i.test(key)) {
    throw new ApiError(503, 'CNIC encryption is not configured on the server');
  }
  return Buffer.from(key, 'hex');
};

export const encryptCnic = (cnic) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(cnic, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

export const decryptCnic = (value) => {
  const [ivHex, authTagHex, encryptedHex] = value.split(':');
  if (!ivHex || !authTagHex || !encryptedHex) {
    throw new ApiError(500, 'Stored CNIC data is invalid');
  }
  const decipher = createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final(),
  ]).toString('utf8');
};

export const getCnicLast4 = (encryptedCnic) => {
  if (!encryptedCnic) return null;
  const cnic = decryptCnic(encryptedCnic);
  return cnic.slice(-4);
};
