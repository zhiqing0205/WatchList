"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AdminPulseIcon } from "@/components/app-icon";
import { Loader2 } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await signIn("credentials", {
      username,
      password,
      redirect: false,
    });

    setLoading(false);

    if (result?.error) {
      setError("用户名或密码错误");
    } else {
      router.replace("/admin");
    }
  }

  return (
    <div
      className="admin-theme relative flex min-h-screen items-center justify-center bg-[#0B0F14] px-4 text-[#E6EDF3]"
      style={{
        backgroundImage:
          "radial-gradient(600px circle at 50% 15%, rgba(198,255,61,0.08), transparent 60%)",
      }}
    >
      <div className="relative z-10 w-full max-w-sm">
        {/* Logo */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[14px] border border-[#1F2833] bg-[#11161D]">
            <AdminPulseIcon className="h-7 w-7" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#E6EDF3]">
            WatchList
          </h1>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#5A6675]">
            控制台登录 · Admin Console
          </p>
        </div>

        {/* Card */}
        <div className="rounded-[16px] border border-[#1F2833] bg-[#11161D] p-6 sm:p-7">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username" className="text-xs font-medium text-[#8B98A8]">
                用户名
              </Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="请输入用户名"
                required
                className="rounded-[10px] border-[#2A3542] bg-[#161D26] text-[#E6EDF3] placeholder:text-[#5A6675] focus-visible:border-[#C6FF3D] focus-visible:ring-[#C6FF3D]/25"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs font-medium text-[#8B98A8]">
                密码
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                required
                className="rounded-[10px] border-[#2A3542] bg-[#161D26] text-[#E6EDF3] placeholder:text-[#5A6675] focus-visible:border-[#C6FF3D] focus-visible:ring-[#C6FF3D]/25"
              />
            </div>
            {error && <p className="text-sm text-[#FFB547]">{error}</p>}
            <Button
              type="submit"
              className="w-full rounded-[10px] bg-[#C6FF3D] font-semibold text-[#0B0F14] hover:bg-[#b5ee2f]"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  登录中...
                </>
              ) : (
                "登录控制台"
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
