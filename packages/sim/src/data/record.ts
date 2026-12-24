/** Builds a record with the same keys in the same order. */
export function mapRecord<K extends string, A, B>(
  from: Record<K, A>,
  f: (value: A, key: K) => B,
): Record<K, B> {
  const to = {} as Record<K, B>;
  for (const key of Object.keys(from) as K[]) {
    to[key] = f(from[key], key);
  }
  return to;
}
