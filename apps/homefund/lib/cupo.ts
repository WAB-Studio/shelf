// What a card owes against its cupo: the limit less what the bank still offers, less what is waiting to be billed
// (RF-285, RF-325). The one formula both read; a negative answer is an available figure above the limit.
export function owedFromCupo({
  limitCents,
  availableCents,
  toBillCents,
}: {
  limitCents: number;
  availableCents: number;
  toBillCents: number;
}): number {
  return limitCents - availableCents - toBillCents;
}
