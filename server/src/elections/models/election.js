/**
 * Row -> DTO mappers for elections. The wire shape is deliberately the same
 * snake_case the web app already consumes; the point of this layer is that
 * the shape is defined once instead of being re-spread in every route.
 */

export function toElection(row) {
  return {
    id: row.id,
    department: row.department,
    title: row.title,
    description: row.description,
    status: row.status,
    created_at: row.created_at,
  };
}

/** Election as seen by a voter: how many votes so far, did I already vote. */
export function toElectionSummary(row, { totalVotes, hasVoted }) {
  return { ...toElection(row), totalVotes, hasVoted };
}

/** Election as seen by an admin: cross-department, with the raw count. */
export function toAdminElection(row) {
  return { ...toElection(row), total_votes: row.total_votes };
}

export function toCandidate(row) {
  return { id: row.id, username: row.username, department: row.department };
}

export function toTallyEntry(row) {
  return { id: row.id, username: row.username, votes: row.votes };
}
