import { computeVoterProof, computeBlindVoterId } from '../services/voting.js';
import * as repo from '../services/elections-repo.js';
import { toElectionSummary } from '../models/election.js';

/** Mounted at /elections — a voter only ever sees their own department. */
export default async function electionsPublicRoutes(app) {
  app.addHook('preHandler', app.authenticate);

  app.get('/', async (request) => {
    const { sub: userId, department } = request.user;
    const elections = repo.listByDepartment(department).map((election) =>
      toElectionSummary(election, {
        totalVotes: repo.countVotes(election.id),
        hasVoted: repo.hasVoteWithProof(computeVoterProof(userId, election.id)),
      })
    );
    return { elections };
  });

  app.get('/:id', async (request, reply) => {
    const election = repo.findInDepartment(request.params.id, request.user.department);
    if (!election) return reply.code(404).send({ error: 'election not found' });

    const hasVoted = repo.hasVoteWithProof(computeVoterProof(request.user.sub, election.id));

    return {
      election,
      candidates: repo.listCandidates(election.department),
      hasVoted,
      totalVotes: repo.countVotes(election.id),
      // Results stay hidden until you voted, so the tally cannot nudge your vote.
      results:
        hasVoted || election.status === 'closed'
          ? repo.tally(election.id, election.department)
          : null,
    };
  });

  app.post('/:id/vote', async (request, reply) => {
    const election = repo.findInDepartment(request.params.id, request.user.department);
    if (!election) return reply.code(404).send({ error: 'election not found' });
    if (election.status !== 'active') {
      return reply.code(409).send({ error: 'election is not active' });
    }

    const { candidateId } = request.body || {};
    if (!candidateId) {
      return reply.code(422).send({ error: 'candidateId is required' });
    }

    const candidate = repo.findCandidate(candidateId, election.department);
    if (!candidate) {
      return reply.code(422).send({ error: 'invalid candidate for this department' });
    }

    // voterProof is a deterministic HMAC: it proves "this voter already voted
    // here" without storing who they voted for.
    const voterProof = computeVoterProof(request.user.sub, election.id);
    if (repo.hasVoteWithProof(voterProof)) {
      return reply.code(409).send({ error: 'you have already voted in this election' });
    }

    const salt = repo.getBlindSalt(election.id);
    if (!salt) {
      return reply.code(500).send({ error: 'election salt missing' });
    }

    repo.insertVote({
      electionId: election.id,
      voterProof,
      blindVoterId: computeBlindVoterId(request.user.sub, salt),
      candidateId: candidate.id,
    });

    return {
      voted: true,
      totalVotes: repo.countVotes(election.id),
      results: repo.tally(election.id, election.department),
    };
  });

  app.get('/:id/results', async (request, reply) => {
    const election = repo.findInDepartment(request.params.id, request.user.department);
    if (!election) return reply.code(404).send({ error: 'election not found' });

    const hasVoted = repo.hasVoteWithProof(computeVoterProof(request.user.sub, election.id));
    if (!hasVoted && election.status === 'active') {
      return reply.code(403).send({ error: 'vote first to see the results' });
    }

    return {
      totalVotes: repo.countVotes(election.id),
      results: repo.tally(election.id, election.department),
    };
  });
}
