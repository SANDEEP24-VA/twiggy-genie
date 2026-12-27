"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { apiClient, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const { notify } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await apiClient.login(values);
      notify("Welcome back to Twiggy Genie!", "success");
      router.push("/profile");
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : "Unable to sign in right now.";
      setServerError(msg);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 sm:py-14">
      <Card className="space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto w-11 h-11 rounded-2xl royal-gradient text-[#D6A52A] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="font-editorial text-2xl font-bold">Sign in to Twiggy Genie</h1>
          <p className="text-xs text-[#2B3A55]">
            Your session is secured in a server-managed HttpOnly cookie.
          </p>
        </div>

        {serverError && (
          <div
            role="alert"
            className="rounded-xl border border-[#E75D4C] bg-[#FDECE9] px-4 py-3 text-xs font-semibold text-[#9E2A1C]"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            error={errors.email?.message}
            {...register("email")}
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            error={errors.password?.message}
            {...register("password")}
          />
          <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
            {isSubmitting ? "Signing in..." : "Sign in"}
          </Button>
        </form>

        <div className="pt-4 border-t border-[#D6A52A]/25 text-center text-xs text-[#2B3A55] space-y-2">
          <p>
            New to Twiggy Genie?{" "}
            <Link href="/signup" className="font-semibold text-[#19253B] underline">
              Create an account
            </Link>
          </p>
          <p>
            Running an evaluation?{" "}
            <Link href="/eval" className="font-semibold text-[#247A53] underline">
              Use Evaluation Access
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
