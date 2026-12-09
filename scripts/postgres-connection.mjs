const placeholders = new Set([
  "[YOUR-DATABASE-PASSWORD]",
  "[YOUR-PASSWORD]",
  "YOUR-DATABASE-PASSWORD",
  "YOUR-PASSWORD",
]);

function connection(value) {
  try {
    const url = new URL(value);
    if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error();
    return { url, password: decodeURIComponent(url.password) };
  } catch {
    throw new Error("invalid_database_connection");
  }
}

export function needsDatabasePassword(value) {
  const { password } = connection(value);
  return !password || placeholders.has(password);
}

export function fillDatabasePassword(value, password) {
  const { url } = connection(value);
  if (!needsDatabasePassword(value)) throw new Error("database_password_already_set");
  if (typeof password !== "string" || !password || placeholders.has(password))
    throw new Error("invalid_database_password");
  url.password = encodeURIComponent(password);
  return url.href;
}
