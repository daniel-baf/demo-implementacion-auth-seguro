import { db } from '../../shared/db.js';
import { toElection, toAdminElection, toCandidate, toTallyEntry } from '../models/election.js';
import { generateBlindSalt } from './voting.js';

/**
 * Every elections query lives here. The tally in particular used to be
 * copy-pasted in three routes, which is exactly how two of them drift apart.
 */

const TALLY_SQL = `
  SELECT u.id, u.username, COUNT(v.id) as votes
  FROM users u
  LEFT JOIN votes v ON v.candidate_id = u.id AND v.election_id = ?
  WHERE u.department = ? AND u.is_candidate = 1
  GROUP BY u.id
  ORDER BY votes DESC`;

export function listByDepartment(department) {
  return db
    .prepare(
      `SELECT * FROM elections
       WHERE department = ?
       ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, created_at DESC`
    )
    .all(department)
    .map(toElection);
}

/** ABAC: an election is only reachable from inside its own department. */
export function findInDepartment(id, department) {
  const row = db
    .prepare(`SELECT * FROM elections WHERE id = ? AND department = ?`)
    .get(Number(id), department);
  return row ? toElection(row) : null;
}

export function countVotes(electionId) {
  return db.prepare(`SELECT COUNT(*) as c FROM votes WHERE election_id = ?`).get(electionId).c;
}

export function listCandidates(department) {
  return db
    .prepare(
      `SELECT id, username, department FROM users
       WHERE department = ? AND is_candidate = 1
       ORDER BY username`
    )
    .all(department)
    .map(toCandidate);
}

export function tally(electionId, department) {
  return db.prepare(TALLY_SQL).all(electionId, department).map(toTallyEntry);
}

export function hasVoteWithProof(voterProof) {
  return Boolean(db.prepare(`SELECT 1 FROM votes WHERE voter_proof = ?`).get(voterProof));
}

export function findCandidate(candidateId, department) {
  return db
    .prepare(`SELECT id FROM users WHERE id = ? AND department = ? AND is_candidate = 1`)
    .get(Number(candidateId), department);
}

export function getBlindSalt(electionId) {
  return db
    .prepare(`SELECT salt FROM election_blind_salts WHERE election_id = ?`)
    .get(electionId)?.salt;
}

export function insertVote({ electionId, voterProof, blindVoterId, candidateId }) {
  db.prepare(
    `INSERT INTO votes (election_id, voter_proof, blind_voter_id, candidate_id)
     VALUES (?, ?, ?, ?)`
  ).run(electionId, voterProof, blindVoterId, candidateId);
}

export function listAllForAdmin() {
  return db
    .prepare(
      `SELECT e.*,
              (SELECT COUNT(*) FROM votes v WHERE v.election_id = e.id) AS total_votes
       FROM elections e
       ORDER BY CASE e.status WHEN 'active' THEN 0 ELSE 1 END, e.created_at DESC`
    )
    .all()
    .map(toAdminElection);
}

export function hasActiveElection(department) {
  return Boolean(
    db.prepare(`SELECT id FROM elections WHERE department = ? AND status = 'active'`).get(department)
  );
}

/** Creates the election and its blind salt atomically — one without the other
 *  would leave an election nobody can vote in. */
export const createElection = db.transaction(({ department, title, description }) => {
  const info = db
    .prepare(`INSERT INTO elections (department, title, description) VALUES (?, ?, ?)`)
    .run(department, title, description);
  db.prepare(`INSERT INTO election_blind_salts (election_id, salt) VALUES (?, ?)`).run(
    info.lastInsertRowid,
    generateBlindSalt()
  );
  return toElection(db.prepare(`SELECT * FROM elections WHERE id = ?`).get(info.lastInsertRowid));
});

export function closeElection(id) {
  const result = db
    .prepare(`UPDATE elections SET status = 'closed' WHERE id = ? AND status = 'active'`)
    .run(Number(id));
  return result.changes > 0;
}
