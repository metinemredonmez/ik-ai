import React from 'react';

import type { FeedCard } from '../types';
import CandidateCardView from './CandidateCardView';
import JobCardView from './JobCardView';

/** Role-aware kart: aday → iş kartı, işveren → aday kartı. */
export default function FeedCardView({ card }: { card: FeedCard }) {
  return card.type === 'candidate' ? (
    <CandidateCardView card={card} />
  ) : (
    <JobCardView card={card} />
  );
}
