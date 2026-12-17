import type { User } from "../drizzle/schema";
import type { AdminRole } from "../shared/store";
import { ENV } from "./_core/env";
import { getAdminAccountByEmail } from "./store";

export type AdminIdentity = {
  role: AdminRole;
  email: string;
  name: string;
  userId: number;
  openId: string;
};

/**
 * Resolve the signed-in Manus user to an admin identity.
 * The project owner is always allowed; everyone else must be on the approved
 * account list with an active row.
 */
export async function resolveAdmin(user: User | null): Promise<AdminIdentity | null> {
  if (!user) return null;
  const email = (user.email || "").toLowerCase();

  if (ENV.ownerOpenId && user.openId === ENV.ownerOpenId) {
    return {
      role: "owner",
      email,
      name: user.name || "Owner",
      userId: user.id,
      openId: user.openId,
    };
  }

  if (!email) return null;
  const account = await getAdminAccountByEmail(email);
  if (!account || !account.active) return null;

  return {
    role: account.role as AdminRole,
    email,
    name: account.name || user.name || email,
    userId: user.id,
    openId: user.openId,
  };
}
