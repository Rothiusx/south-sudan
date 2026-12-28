/** Lowest to highest. Each role can do everything the ones before it can. */
export const roles = ["member", "officer", "admin"] as const;
export type Role = (typeof roles)[number];

export type AccessMode = "read" | "write";

export type Access =
  | { status: "signed-out" }
  /** Discord can't be reached and there is no recent role to fall back on. */
  | { status: "unavailable" }
  | { status: "no-access"; user: AccessUser }
  | { status: "granted"; readOnly: boolean; role: Role; user: AccessUser };

export interface AccessUser {
  id: string;
  image: string | null;
  name: string;
}

export const hasRole = (actual: Role, required: Role) =>
  roles.indexOf(actual) >= roles.indexOf(required);

export const roleFromDiscord = (
  roleIds: string[],
  config: { memberRoleIds: string[]; officerRoleIds: string[] }
): Role | null => {
  if (roleIds.some((id) => config.officerRoleIds.includes(id))) {
    return "officer";
  }
  if (roleIds.some((id) => config.memberRoleIds.includes(id))) {
    return "member";
  }
  return null;
};

export interface Denial {
  message: string;
  statusCode: 401 | 403 | 503;
}

/** Returns why a request must be refused, or null when it's allowed. */
export const getDenial = (
  access: Access,
  required: Role,
  mode: AccessMode
): Denial | null => {
  if (access.status === "signed-out") {
    return { message: "Sign in first.", statusCode: 401 };
  }
  if (access.status === "unavailable") {
    return {
      message: "Discord can't be reached to check your role. Try again soon.",
      statusCode: 503,
    };
  }
  if (access.status === "no-access" || !hasRole(access.role, required)) {
    return { message: "You don't have access to this.", statusCode: 403 };
  }
  if (mode === "write" && access.readOnly) {
    return {
      message: "Discord can't be reached, so changes are blocked for now.",
      statusCode: 503,
    };
  }
  return null;
};
