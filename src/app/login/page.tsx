"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/studio/year";

  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "登录失败，请重试");
        setSubmitting(false);
        return;
      }

      const safeNext =
        nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : "/studio/year";
      router.push(safeNext);
      router.refresh();
    } catch {
      setError("网络异常，请稍后重试");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div>
        <label
          htmlFor="admin-password"
          className="block text-[13px] font-medium text-muted"
        >
          管理密码
        </label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="请输入访问密码"
          className="mt-1.5 h-12 w-full rounded-lg border border-hairline bg-canvas px-3.5 text-[16px] text-ink outline-none transition-colors duration-150 focus:border-accent"
        />
      </div>

      {error && (
        <p role="alert" className="text-[13px] font-medium text-warn">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="flex h-12 w-full items-center justify-center rounded-lg bg-accent text-[15px] font-medium text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
      >
        {submitting ? "验证中..." : "进入工作台"}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col justify-between bg-canvas px-5 py-8 pt-safe pb-safe">
      <div>
        <Link
          href="/"
          className="inline-flex h-11 items-center gap-1.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>返回公开主页</span>
        </Link>
      </div>

      <div className="mx-auto w-full max-w-sm rounded-2xl border border-hairline bg-surface p-6">
        <img
          src="/logo.svg"
          alt="Logo"
          className="h-12 w-12 rounded-xl object-contain"
        />
        <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.02em] text-ink">
          解锁个人工作台
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          输入密码进入个人工作台
        </p>

        <Suspense fallback={<div className="mt-6 h-32" />}>
          <LoginForm />
        </Suspense>
      </div>

      <div className="h-6" />
    </div>
  );
}
