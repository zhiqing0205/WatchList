import { cache } from "react";
import { auth } from "@/lib/auth";

export const requireAdmin = cache(async () => {
  const session = await auth();
  if (!session?.user) throw new Error("请先登录后台");
  return session.user;
});
