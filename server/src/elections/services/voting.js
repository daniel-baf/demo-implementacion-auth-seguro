import { createHmac, createHash, randomBytes } from 'node:crypto';
import { config } from '../../shared/config.js';

export function generateBlindSalt() {
  return randomBytes(32).toString('hex');
}

/** Deterministic per (voter, election): enforces one-vote without linking the ballot. */
export function computeVoterProof(userId, electionId) {
  return createHmac('sha256', config.voteSecret).update(`${userId}:${electionId}`).digest('hex');
}

export function computeBlindVoterId(userId, salt) {
  return createHash('sha256').update(`${userId}:${salt}`).digest('hex');
}
