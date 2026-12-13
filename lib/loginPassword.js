function resolveLoginPassword(rawPassword) {
  if (rawPassword === undefined || rawPassword === null) return "";
  return String(rawPassword);
}

module.exports = { resolveLoginPassword };
