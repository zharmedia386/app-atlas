// Fixture: a high-complexity function (cyclomatic complexity should be >= 10)
// and a DB call inside a for loop (N+1 heuristic)

export function highComplexity(a: number, b: number, c: number): string {
  if (a > 0) {
    if (b > 0) {
      if (c > 0) {
        return 'abc';
      } else if (c < -10) {
        return 'ab-';
      }
    } else if (b < -10) {
      return 'a-';
    }
  } else if (a < -10) {
    if (b > 0 && c > 0) {
      return '-bc';
    } else if (b < 0 || c < 0) {
      return '--';
    }
  }
  const x = a > 0 ? 'pos' : 'neg';
  const y = b ?? 'default';
  return `${x}-${y}`;
}

// Stub db client for N+1 fixture
const db = {
  user: {
    findMany: async () => [] as Array<{ id: number }>,
  },
};

export async function nPlusOneExample(ids: number[]): Promise<void> {
  for (const id of ids) {
    await db.user.findMany();
  }
}
