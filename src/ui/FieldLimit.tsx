export function FieldLimit({ id, value, limit }: { id: string; value: string; limit: number }) {
  const length = value.length;
  return <span id={id} role="status" aria-live="polite"
    className={length >= limit ? "field-limit at-limit" : "field-limit"}>
    {length >= Math.ceil(limit * .8) && <>{length}/{limit}{length >= limit && " · Limit reached"}</>}
  </span>;
}
