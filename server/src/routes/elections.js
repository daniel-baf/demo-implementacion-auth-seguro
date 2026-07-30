import { db } from '../db.js';
import { computeVoterProof, computeBlindVoterId } from '../services/voting.js';

export default async function electionsRoutes(app) {
  app.addHook('preHandler', app.authenticate);

  app.get('/', async (request) => {
    const user = request.user;
    const elections = db
      .prepare(
        `SELECT * FROM elections
         WHERE department = ?
         ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, created_at DESC`
      )
      .all(user.department);

    const result = elections.map((e) => {
      const voteCount = db
        .prepare(`SELECT COUNT(*) as c FROM votes WHERE election_id = ?`)
        .get(e.id).c;
      const proof = computeVoterProof(user.sub, e.id);
      const hasVoted = db
        .prepare(`SELECT 1 FROM votes WHERE voter_proof = ?`)
        .get(proof);
      return { ...e, totalVotes: voteCount, hasVoted: Boolean(hasVoted) };
    });

    return { elections: result };
  });

  app.get('/:id', async (request, reply) => {
    const election = db
      .prepare(`SELECT * FROM elections WHERE id = ? AND department = ?`)
      .get(Number(request.params.id), request.user.department);
    if (!election) return reply.code(404).send({ error: 'election not found' });

    const candidates = db
      .prepare(
        `SELECT id, username, department FROM users
         WHERE department = ? AND is_candidate = 1
         ORDER BY username`
      )
      .all(election.department);

    const proof = computeVoterProof(request.user.sub, election.id);
    const hasVoted = Boolean(db.prepare(`SELECT 1 FROM votes WHERE voter_proof = ?`).get(proof));

    const totalVotes = db
      .prepare(`SELECT COUNT(*) as c FROM votes WHERE election_id = ?`)
      .get(election.id).c;

    let results = null;
    if (hasVoted || election.status === 'closed') {
      results = db
        .prepare(
          `SELECT u.id, u.username, COUNT(v.id) as votes
           FROM users u
           LEFT JOIN votes v ON v.candidate_id = u.id AND v.election_id = ?
           WHERE u.department = ? AND u.is_candidate = 1
           GROUP BY u.id
           ORDER BY votes DESC`
        )
        .all(election.id, election.department);
    }

    return { election, candidates, hasVoted, totalVotes, results };
  });

  app.post('/:id/vote', async (request, reply) => {
    const election = db
      .prepare(`SELECT * FROM elections WHERE id = ? AND department = ?`)
      .get(Number(request.params.id), request.user.department);
    if (!election) return reply.code(404).send({ error: 'election not found' });
    if (election.status !== 'active') {
      return reply.code(409).send({ error: 'election is not active' });
    }

    const { candidateId } = request.body || {};
    if (!candidateId) {
      return reply.code(422).send({ error: 'candidateId is required' });
    }

    const candidate = db
      .prepare(`SELECT id FROM users WHERE id = ? AND department = ? AND is_candidate = 1`)
      .get(Number(candidateId), election.department);
    if (!candidate) {
      return reply.code(422).send({ error: 'invalid candidate for this department' });
    }

    const voterProof = computeVoterProof(request.user.sub, election.id);
    const existing = db.prepare(`SELECT 1 FROM votes WHERE voter_proof = ?`).get(voterProof);
    if (existing) {
      return reply.code(409).send({ error: 'you have already voted in this election' });
    }

    const saltRow = db
      .prepare(`SELECT salt FROM election_blind_salts WHERE election_id = ?`)
      .get(election.id);
    if (!saltRow) {
      return reply.code(500).send({ error: 'election salt missing' });
    }

    const blindVoterId = computeBlindVoterId(request.user.sub, saltRow.salt);

    db.prepare(
      `INSERT INTO votes (election_id, voter_proof, blind_voter_id, candidate_id)
       VALUES (?, ?, ?, ?)`
    ).run(election.id, voterProof, blindVoterId, candidate.id);

    const totalVotes = db
      .prepare(`SELECT COUNT(*) as c FROM votes WHERE election_id = ?`)
      .get(election.id).c;

    const results = db
      .prepare(
        `SELECT u.id, u.username, COUNT(v.id) as votes
         FROM users u
         LEFT JOIN votes v ON v.candidate_id = u.id AND v.election_id = ?
         WHERE u.department = ? AND u.is_candidate = 1
         GROUP BY u.id
         ORDER BY votes DESC`
      )
      .all(election.id, election.department);

    return { voted: true, totalVotes, results };
  });

  app.get('/:id/results', async (request, reply) => {
    const election = db
      .prepare(`SELECT * FROM elections WHERE id = ? AND department = ?`)
      .get(Number(request.params.id), request.user.department);
    if (!election) return reply.code(404).send({ error: 'election not found' });

    const proof = computeVoterProof(request.user.sub, election.id);
    const hasVoted = Boolean(db.prepare(`SELECT 1 FROM votes WHERE voter_proof = ?`).get(proof));

    if (!hasVoted && election.status === 'active') {
      return reply.code(403).send({ error: 'vote first to see resultados' });
    }

    const totalVotes = db
      .prepare(`SELECT COUNT(*) as c FROM votes WHERE election_id = ?`)
      .get(election.id).c;

    const results = db
      .prepare(
        `SELECT u.id, u.username, COUNT(v.id) as votes
         FROM users u
         LEFT JOIN votes v ON v.candidate_id = u.id AND v.election_id = ?
         WHERE u.department = ? AND u.is_candidate = 1
         GROUP BY u.id
         ORDER BY votes DESC`
      )
      .all(election.id, election.department);

    return { totalVotes, results };
  });
}
