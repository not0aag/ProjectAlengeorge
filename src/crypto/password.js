import argon2 from 'argon2';

export function createPasswordService(config) {
  const options = {
    type: argon2.argon2id,
    memoryCost: config.passwords.memoryCost,
    timeCost: config.passwords.timeCost,
    parallelism: config.passwords.parallelism,
  };

  let dummyHash = null;

  return {
    async init() {
      dummyHash = await argon2.hash('dummy-password-for-timing-equalization', options);
    },
    async hash(password) {
      return argon2.hash(password, options);
    },
    async verify(hash, password) {
      try {
        return await argon2.verify(hash, password);
      } catch {
        return false;
      }
    },
    async verifyDummy(password) {
      if (!dummyHash) {
        await this.init();
      }
      try {
        await argon2.verify(dummyHash, password);
      } catch {
        // Ignore dummy verification failures; this exists only to reduce timing leaks.
      }
      return false;
    },
    algorithm: 'argon2id',
  };
}
