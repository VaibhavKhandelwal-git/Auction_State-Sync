export const getOperationScopes = (type, payload) => {
  if (type === "CLEAR_WORKSPACE") return ["*"];
  const scopes = Object.keys(payload);
  return scopes.length ? scopes : ["*"];
};

export const isOperationBlocked = (type, payload, blockedScopes) => {
  if (blockedScopes.has("*")) return true;
  if (type === "CLEAR_WORKSPACE") return blockedScopes.size > 0;
  return getOperationScopes(type, payload).some((scope) => blockedScopes.has(scope));
};
