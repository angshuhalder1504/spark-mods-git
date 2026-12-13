function getUserClanSummary(userId) {
  return {
    userId: String(userId || ""),
    clanId: "",
    clanName: "",
    role: 0
  };
}

module.exports = { getUserClanSummary };
