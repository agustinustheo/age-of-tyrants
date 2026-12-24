/** Seeds for the long match test. MATCH_SEEDS=1,2,3 plays other ones. */
export const SEEDS = (process.env.MATCH_SEEDS ?? '9').split(',').map(Number);
