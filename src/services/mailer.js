export function createMailer(config) {
  const outbox = [];

  return {
    outbox,
    async sendPasswordReset({ email, resetUrl, token }) {
      const message = { email, resetUrl, token, sentAt: Date.now() };
      outbox.push(message);
      if (!config.isTest) {
        console.log(`[mail] Password reset for ${email}: ${resetUrl}`);
      }
      return message;
    },
    lastReset() {
      return outbox.at(-1) ?? null;
    },
  };
}
