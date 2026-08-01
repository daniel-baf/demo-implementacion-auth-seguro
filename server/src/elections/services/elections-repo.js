import { query, withTransaction } from '../../shared/db.js';
import { toElection, toAdminElection, toCandidate, toTallyEntry } from '../models/election.js';
import { generateBlindSalt } from './voting.js';

/**
 * Every elections query lives here. The tally in particular used to be
 * copy-pasted in three routes, which is exactly how two of them drift apart.
 */

const TALLY_SQL = `
  SELECT u.id, u.username, COUNT(v.id)::int as votes
  FROM users u
  LEFT JOIN votes v ON v.candidate_id = u.id AND v.election_id = $1
  WHERE u.department = $2 AND u.is_candidate = 1
  GROUP BY u.id
  ORDER BY votes DESC`;

export async function listByDepartment(department) {
  const { rows } = await query(
    `SELECT * FROM elections
     WHERE department = $1
     ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, created_at DESC`,
    [department]
  );
  return rows.map(toElection);
}

/** ABAC: an election is only reachable from inside its own department. */
export async function findInDepartment(id, department) {
  const { rows } = await query(`SELECT * FROM elections WHERE id = $1 AND department = $2`, [
    Number(id),
    department,
  ]);
  return rows[0] ? toElection(rows[0]) : null;
}

export async function countVotes(electionId) {
  const { rows } = await query(`SELECT COUNT(*)::int as c FROM votes WHERE election_id = $1`, [
    electionId,
  ]);
  return rows[0].c;
}

export async function listCandidates(department) {
  const { rows } = await query(
    `SELECT id, username, department FROM users
     WHERE department = $1 AND is_candidate = 1
     ORDER BY username`,
    [department]
  );
  return rows.map(toCandidate);
}

export async function tally(electionId, department) {
  const { rows } = await query(TALLY_SQL, [electionId, department]);
  return rows.map(toTallyEntry);
}

export async function hasVoteWithProof(voterProof) {
  const { rows } = await query(`SELECT 1 FROM votes WHERE voter_proof = $1`, [voterProof]);
  return Boolean(rows[0]);
}

export async function findCandidate(candidateId, department) {
  const { rows } = await query(
    `SELECT id FROM users WHERE id = $1 AND department = $2 AND is_candidate = 1`,
    [Number(candidateId), department]
  );
  return rows[0];
}

export async function getBlindSalt(electionId) {
  const { rows } = await query(`SELECT salt FROM election_blind_salts WHERE election_id = $1`, [
    electionId,
  ]);
  return rows[0]?.salt;
}

export async function insertVote({ electionId, voterProof, blindVoterId, candidateId }) {
  await query(
    `INSERT INTO votes (election_id, voter_proof, blind_voter_id, candidate_id)
     VALUES ($1, $2, $3, $4)`,
    [electionId, voterProof, blindVoterId, candidateId]
  );
}

export async function listAllForAdmin() {
  const { rows } = await query(
    `SELECT e.*,
            (SELECT COUNT(*)::int FROM votes v WHERE v.election_id = e.id) AS total_votes
     FROM elections e
     ORDER BY CASE e.status WHEN 'active' THEN 0 ELSE 1 END, e.created_at DESC`
  );
  return rows.map(toAdminElection);
}

export async function hasActiveElection(department) {
  const { rows } = await query(
    `SELECT id FROM elections WHERE department = $1 AND status = 'active'`,
    [department]
  );
  return Boolean(rows[0]);
}

/** Creates the election and its blind salt atomically — one without the other
 *  would leave an election nobody can vote in. */
export async function createElection({ department, title, description }) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO elections (department, title, description) VALUES ($1, $2, $3) RETURNING id`,
      [department, title, description]
    );
    const electionId = rows[0].id;
    await client.query(`INSERT INTO election_blind_salts (election_id, salt) VALUES ($1, $2)`, [
      electionId,
      generateBlindSalt(),
    ]);
    const { rows: electionRows } = await client.query(
      `SELECT * FROM elections WHERE id = $1`,
      [electionId]
    );
    return toElection(electionRows[0]);
  });
}

export async function closeElection(id) {
  const result = await query(
    `UPDATE elections SET status = 'closed' WHERE id = $1 AND status = 'active'`,
    [Number(id)]
  );
  return result.rowCount > 0;
}
