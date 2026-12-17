export type Adjustment = number[][];
export const key = (user: string) => "nc:plate-digits:v1:" + user;

export function adjustment(user?: string): Adjustment | undefined {
  if (!user) return;
  try {
    const data = JSON.parse(localStorage.getItem(key(user)) ?? "null");
    if (
      Array.isArray(data) &&
      data.length === 10 &&
      data.every(
        (row) =>
          Array.isArray(row) && row.length === 32 && row.every(Number.isFinite),
      )
    )
      return data;
  } catch {
    /* Private browsing may disable storage. */
  }
}

export function resetDigits(user: string) {
  try {
    localStorage.removeItem(key(user));
  } catch {
    /* Storage may be unavailable */
  }
}
export function hasLearning(user: string) {
  return !!adjustment(user);
}
