import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFaceThreshold,
  FACE_THRESHOLD_DEFAULT,
  FACE_THRESHOLD_MIN,
  FACE_THRESHOLD_MAX,
} from '../../src/shared/config.js';

describe('parseFaceThreshold', () => {
  test('falls back to the face-api validated default when unset', () => {
    assert.equal(parseFaceThreshold(undefined), FACE_THRESHOLD_DEFAULT);
    assert.equal(parseFaceThreshold(''), FACE_THRESHOLD_DEFAULT);
    assert.equal(FACE_THRESHOLD_DEFAULT, 0.6);
  });

  test('accepts a value inside the sane range', () => {
    assert.equal(parseFaceThreshold('0.4'), 0.4);
    assert.equal(parseFaceThreshold('0.6'), 0.6);
    assert.equal(parseFaceThreshold(FACE_THRESHOLD_MIN), FACE_THRESHOLD_MIN);
    assert.equal(parseFaceThreshold(FACE_THRESHOLD_MAX), FACE_THRESHOLD_MAX);
  });

  // This is the guard that matters: 4.0 shipped once and accepted every face,
  // because two different people rarely land further apart than ~1.2.
  test('refuses a value that would accept every face', () => {
    assert.throws(() => parseFaceThreshold('4.0'), /FACE_MATCH_THRESHOLD/);
    assert.throws(() => parseFaceThreshold('1.3'), /FACE_MATCH_THRESHOLD/);
  });

  test('refuses a value so strict nobody could ever log in', () => {
    assert.throws(() => parseFaceThreshold('0'), /FACE_MATCH_THRESHOLD/);
    assert.throws(() => parseFaceThreshold('0.05'), /FACE_MATCH_THRESHOLD/);
    assert.throws(() => parseFaceThreshold('-1'), /FACE_MATCH_THRESHOLD/);
  });

  test('refuses anything that is not a number', () => {
    assert.throws(() => parseFaceThreshold('strict'), /FACE_MATCH_THRESHOLD/);
    assert.throws(() => parseFaceThreshold('0.4abc'), /FACE_MATCH_THRESHOLD/);
    assert.throws(() => parseFaceThreshold('NaN'), /FACE_MATCH_THRESHOLD/);
    assert.throws(() => parseFaceThreshold('Infinity'), /FACE_MATCH_THRESHOLD/);
  });

  test('the error names the variable and the offending value', () => {
    assert.throws(() => parseFaceThreshold('4.0'), (err) => {
      assert.match(err.message, /FACE_MATCH_THRESHOLD/);
      assert.match(err.message, /4\.0/);
      return true;
    });
  });
});
