import { ZxcvbnFactory } from '@zxcvbn-ts/core';
import { adjacencyGraphs, dictionary as commonDictionary } from '@zxcvbn-ts/language-common';
import { dictionary, translations } from '@zxcvbn-ts/language-en';

const zxcvbn = new ZxcvbnFactory({
  translations,
  graphs: adjacencyGraphs,
  dictionary: {
    ...commonDictionary,
    ...dictionary,
  },
});

export function scorePassword(password, userInputs = []) {
  return zxcvbn.check(password, userInputs);
}

export function evaluatePassword(
  password,
  { email = '', name = '', minLength, maxLength, minScore },
) {
  const errors = [];
  if (typeof password !== 'string') {
    return { ok: false, score: 0, errors: ['Password is required.'] };
  }
  if (password.length < minLength) {
    errors.push(`Password must be at least ${minLength} characters.`);
  }
  if (password.length > maxLength) {
    errors.push(`Password must be at most ${maxLength} characters.`);
  }

  const localPart = email.includes('@') ? email.split('@')[0] : email;
  const inputs = [email, localPart, name].filter(Boolean);
  const result = scorePassword(password, inputs);

  if (
    localPart &&
    password.toLowerCase().includes(localPart.toLowerCase()) &&
    localPart.length >= 3
  ) {
    errors.push('Password must not contain your email name.');
  }
  if (result.score < minScore) {
    errors.push(result.feedback.warning || 'Password is too easy to guess. Add more unique words.');
  }

  return {
    ok: errors.length === 0,
    score: result.score,
    feedback: result.feedback,
    errors,
  };
}
