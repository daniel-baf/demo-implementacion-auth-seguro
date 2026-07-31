import { apiFetch } from '../../shared/api/client.js';

export const listElections = () => apiFetch('/elections');

export const getElection = (id) => apiFetch(`/elections/${id}`);

export const castVote = (electionId, candidateId) =>
  apiFetch(`/elections/${electionId}/vote`, { method: 'POST', body: { candidateId } });

export const getResults = (electionId) => apiFetch(`/elections/${electionId}/results`);
