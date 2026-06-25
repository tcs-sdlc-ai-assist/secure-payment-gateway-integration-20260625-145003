import crypto from 'crypto';

// AES-256-GCM encryption for PCI DSS compliance
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || ''; // 32 bytes (256 bits)
const IV_LENGTH = 12; // 96 bits for GCM

if (!ENCRYPTION_KEY || ENCRYPTION_KEY.length !== 32) {
  // Fail fast if key is not set correctly
  throw new Error('ENCRYPTION_KEY must be set to a 32-byte string in environment variables.');
}

/**
 * Encrypts plaintext using AES-256-GCM.
 * @param plaintext - Data to encrypt (string or object)
 * @returns base64-encoded ciphertext with IV and auth tag
 */
export function encrypt(plaintext: string | object): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(ENCRYPTION_KEY), iv);

  const data = typeof plaintext === 'string' ? plaintext : JSON.stringify(plaintext);
  const encrypted = Buffer.concat([cipher.update(data, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Format: iv:ciphertext:authTag (all base64)
  return [
    iv.toString('base64'),
    encrypted.toString('base64'),
    authTag.toString('base64'),
  ].join(':');
}

/**
 * Decrypts ciphertext using AES-256-GCM.
 * @param ciphertext - base64-encoded string from encrypt()
 * @returns decrypted string
 */
export function decrypt(ciphertext: string): string {
  if (!ciphertext) return '';
  const [ivB64, encryptedB64, authTagB64] = ciphertext.split(':');
  if (!ivB64 || !encryptedB64 || !authTagB64) throw new Error('Invalid encrypted data format.');

  const iv = Buffer.from(ivB64, 'base64');
  const encrypted = Buffer.from(encryptedB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(ENCRYPTION_KEY), iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}