export const ROLES = {
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  USER: "USER",
  CLIENT: "CLIENT",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export function isRole(value: string): value is Role {
  return (
    value === ROLES.ADMIN ||
    value === ROLES.MANAGER ||
    value === ROLES.USER ||
    value === ROLES.CLIENT
  );
}
