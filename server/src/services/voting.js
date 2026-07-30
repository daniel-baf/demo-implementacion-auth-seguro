import { createHmac, createHash, randomBytes } from 'node:crypto';
import { config } from '../config.js';

export function generateBlindSalt() {
  return randomBytes(32).toString('hex');
}

export function computeVoterProof(userId, electionId) {
  return createHmac('sha256', config.voteSecret)
    .update(`${userId}:${electionId}`)
    .digest('hex');
}

export function computeBlindVoterId(userId, salt) {
  return createHash('sha256')
    .update(`${userId}:${salt}`)
    .digest('hex');
}
