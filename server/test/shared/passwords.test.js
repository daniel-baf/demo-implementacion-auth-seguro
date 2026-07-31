import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashSecret,
  verifySecret,
  checkPasswordPolicy,
  normalizeSecurityAnswer,
} from '../../src/shared/services/passwords.js';

describe('checkPasswordPolicy', () => {
  test('accepts a fully compliant password', () => {
    assert.deepEqual(checkPasswordPolicy('Sup3r#Secreta!'), []);
  });

  test('rejects passwords shorter than 10 chars', () => {
    const errors = checkPasswordPolicy('Ab1#xyz');
    assert.ok(errors.includes('at least 10 characters'));
  });

  test('rejects password without a letter', () => {
    const errors = checkPasswordPolicy('123456789#!');
    assert.ok(errors.includes('at least 1 letter'));
  });

  test('rejects password without a number', () => {
    const errors = checkPasswordPolicy('abcdef#ghijk');
    assert.ok(errors.includes('at least 1 number'));
  });

  test('rejects password without a special character', () => {
    const errors = checkPasswordPolicy('Abcdefgh123');
    assert.ok(errors.includes('at least 1 special character'));
  });

  test('reports ALL violations at once (good for UX)', () => {
    const errors = checkPasswordPolicy('short');
    assert.ok(errors.length >= 3);
  });

  test('handles non-string input safely', () => {
    assert.ok(checkPasswordPolicy(undefined).length > 0);
    assert.ok(checkPasswordPolicy(null).length > 0);
    assert.ok(checkPasswordPolicy(123).length > 0);
  });
});

describe('hashSecret / verifySecret (scrypt)', () => {
  test('roundtrip: verifies the original value', () => {
    const stored = hashSecret('Sup3r#Secreta!');
    assert.ok(verifySecret('Sup3r#Secreta!', stored));
  });

  test('rejects a wrong value', () => {
    const stored = hashSecret('Sup3r#Secreta!');
    assert.equal(verifySecret('Sup3r#Secreta?', stored), false);
  });

  test('same value produces different hashes (random salt)', () => {
    assert.notEqual(hashSecret('same'), hashSecret('same'));
  });

  test('rejects malformed stored hashes without crashing', () => {
    assert.equal(verifySecret('x', 'not-a-hash'), false);
    assert.equal(verifySecret('x', ''), false);
    assert.equal(verifySecret('x', null), false);
  });
});

describe('normalizeSecurityAnswer', () => {
  test('trims, lowercases and collapses whitespace', () => {
    assert.equal(normalizeSecurityAnswer('  San   JOSE '), 'san jose');
  });

  test('handles empty / non-string input', () => {
    assert.equal(normalizeSecurityAnswer(''), '');
    assert.equal(normalizeSecurityAnswer(undefined), '');
  });
});
