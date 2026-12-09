// Preserve the canonical synchronous callback order, including pinned SQL
// clients: parallel callbacks must not leave queries running after rollback.
export const __async_map = async (values, fn, thisArg) => {
  const result = new Array(values.length);
  for (let i = 0; i < values.length; i++)
    if (i in values) result[i] = await fn.call(thisArg, values[i], i, values);
  return result;
};
export const __async_flatMap = async (values, fn) =>
  (await __async_map(values, fn)).flat();
export const __async_filter = async (values, fn) => {
  const matches = await __async_map(values, fn);
  return values.filter((_, i) => matches[i]);
};
export const __async_some = async (values, fn) => {
  for (let i = 0; i < values.length; i++)
    if (await fn(values[i], i, values)) return true;
  return false;
};
export const __async_every = async (values, fn) => {
  for (let i = 0; i < values.length; i++)
    if (!(await fn(values[i], i, values))) return false;
  return true;
};
export const __async_find = async (values, fn) => {
  for (let i = 0; i < values.length; i++)
    if (await fn(values[i], i, values)) return values[i];
};
export const __async_findIndex = async (values, fn) => {
  for (let i = 0; i < values.length; i++)
    if (await fn(values[i], i, values)) return i;
  return -1;
};
export const __async_forEach = async (values, fn) => {
  for (let i = 0; i < values.length; i++) await fn(values[i], i, values);
};
export const __async_reduce = async (values, fn, ...initial) => {
  if (!values.length && !initial.length)
    throw new TypeError("Reduce of empty array with no initial value");
  let result = initial.length ? initial[0] : values[0];
  for (let i = initial.length ? 0 : 1; i < values.length; i++)
    result = await fn(result, values[i], i, values);
  return result;
};
