export function getOperationScopes(type: string, payload: Record<string, unknown>): string[];
export function isOperationBlocked(
  type: string,
  payload: Record<string, unknown>,
  blockedScopes: Set<string>
): boolean;
