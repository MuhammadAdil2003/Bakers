process.env.CNIC_ENCRYPTION_KEY = 'a'.repeat(64);

const { decryptCnic, encryptCnic, getCnicLast4 } = await import('../src/utils/cnic-encryption.js');

describe('CNIC encryption', () => {
  it('encrypts CNIC values and returns only a masked suffix', () => {
    const encrypted = encryptCnic('1234512345671');

    expect(encrypted).not.toContain('1234512345671');
    expect(decryptCnic(encrypted)).toBe('1234512345671');
    expect(getCnicLast4(encrypted)).toBe('5671');
  });
});
