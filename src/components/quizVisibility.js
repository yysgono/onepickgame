import { showWork } from '../seo/homeExposure';

// Only for automatic placements. Direct queries, author pages and quiz URLs
// still use the public catalogue, including works outside the front page.
export function showSuggestedQuiz(row) {
  return Boolean(row) && showWork(row, Array.isArray(row.source_worldcup_ids) ? row.source_worldcup_ids : []);
}
