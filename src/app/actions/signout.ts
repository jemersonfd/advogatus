"use server";

import { auth, signOut } from "@/auth";

export async function signOutAction() {
  const session = await auth();
  const slug = session?.user?.companySlug;
  await signOut({ redirectTo: slug ? `/${slug}` : "/" });
}
