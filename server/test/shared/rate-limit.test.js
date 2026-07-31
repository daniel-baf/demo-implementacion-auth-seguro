import { describe, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { rateLimit, resetRateLimits } from '../../src/shared/helpers/rate-limit.js';

describe('rateLimit', () => {
  beforeEach(resetRateLimits);

  test('allows attempts up to the limit', () => {
    for (let i = 0; i < 5; i++) {
      assert.equal(rateLimit({ key: 'k', max: 5, windowMs: 1000, now: 0 }).allowed, true);
    }
  });

  test('denies the attempt after the limit', () => {
    for (let i = 0; i < 5; i++) rateLimit({ key: 'k', max: 5, windowMs: 1000, now: 0 });
    const denied = rateLimit({ key: 'k', max: 5, windowMs: 1000, now: 0 });
    assert.equal(denied.allowed, false);
    assert.equal(denied.retryAfterSec, 1);
  });

  test('counts each key separately', () => {
    for (let i = 0; i < 5; i++) rateLimit({ key: 'a', max: 5, windowMs: 1000, now: 0 });
    assert.equal(rateLimit({ key: 'b', max: 5, windowMs: 1000, now: 0 }).allowed, true);
  });

  test('opens a fresh window once the old one expires', () => {
    for (let i = 0; i < 5; i++) rateLimit({ key: 'k', max: 5, windowMs: 1000, now: 0 });
    assert.equal(rateLimit({ key: 'k', max: 5, windowMs: 1000, now: 999 }).allowed, false);
    assert.equal(rateLimit({ key: 'k', max: 5, windowMs: 1000, now: 1000 }).allowed, true);
  });

  test('rounds retryAfterSec up so the caller never retries too early', () => {
    for (let i = 0; i < 5; i++) rateLimit({ key: 'k', max: 5, windowMs: 1000, now: 0 });
    const denied = rateLimit({ key: 'k', max: 5, windowMs: 1000, now: 500 });
    assert.equal(denied.retryAfterSec, 1);
  });
});
