export const TOTAL_SEATS = 100;

export function allocateSeats(
  votes: readonly number[],
  seatCount = TOTAL_SEATS,
) {
  const total = votes.reduce((sum, vote) => sum + vote, 0);
  if (total === 0) return votes.map(() => 0);

  const quotas = votes.map((vote) => (vote / total) * seatCount);
  const seats = quotas.map(Math.floor);
  const remaining = seatCount - seats.reduce((sum, count) => sum + count, 0);
  const byRemainder = quotas
    .map((quota, index) => ({ index, remainder: quota - seats[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);

  for (const { index } of byRemainder.slice(0, remaining)) seats[index] += 1;
  return seats;
}
