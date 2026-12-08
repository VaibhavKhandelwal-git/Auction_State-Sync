export const toPersistedAuctionStep = (step) => step + 1;

export const fromPersistedAuctionStep = (step, lastStep = 4) => {
  if (!Number.isInteger(step)) return 0;
  return Math.max(0, Math.min(step - 1, lastStep));
};
