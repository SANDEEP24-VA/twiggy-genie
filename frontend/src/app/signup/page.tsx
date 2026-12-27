"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { apiClient, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";
import { CITY_OPTIONS, DIET_OPTIONS, KNOWN_ALLERGENS } from "@/types/api";

const signupSchema = z.object({
  name: z.string().min(1, "Name is required.").max(120),
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  city: z.enum(CITY_OPTIONS),
  diet: z.enum(DIET_OPTIONS),
  allergens: z.array(z.string()),
  delivery_address: z.string().max(500).optional(),
  default_budget: z.string().optional(),
});

type SignupFormValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const router = useRouter();
  const { notify } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
    },
  });

  const selectedAllergens = useWatch({ control, name: "allergens" }) ?? [];

  const toggleAllergen = (allergen: string) => {
    const next = selectedAllergens.includes(allergen)
      ? selectedAllergens.filter((a) => a !== allergen)
      : [...selectedAllergens, allergen];
    setValue("allergens", next, { shouldValidate: true });
  };

  const onSubmit = async (values: SignupFormValues) => {
    setServerError(null);
    const parsedBudget =
      values.default_budget && values.default_budget.trim()
        ? Number(values.default_budget)
        : null;
    if (parsedBudget !== null && (!Number.isInteger(parsedBudget) || parsedBudget <= 0)) {
      setServerError("Default budget must be a positive whole number.");
      return;
    }

    try {
      await apiClient.signup({
        name: values.name,
        email: values.email,
        password: values.password,
        city: values.city,
        diet: values.diet,
        allergens: values.allergens,
        delivery_address: values.delivery_address?.trim() || null,
        default_budget: parsedBudget,
      });
      notify("Account created! Welcome to Twiggy Genie.", "success");
      router.push("/profile");
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Could not complete registration."
      );
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8 sm:py-12">
      <Card className="space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto w-11 h-11 rounded-2xl saffron-gradient text-[#19253B] flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold">Create Your Account</h1>
          <p className="text-xs text-[#2B3A55]">
            Your dietary &amp; allergen rules are enforced deterministically on every order.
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              placeholder="Aarav Sharma"
              error={errors.name?.message}
              {...register("name")}
            />
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="aarav@example.com"
              error={errors.email?.message}
              {...register("email")}
            />
          </div>

          <Input
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            error={errors.password?.message}
            {...register("password")}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="signup-city" className="block text-sm font-semibold text-[#19253B]">
                City
              </label>
              <select
                id="signup-city"
                className="w-full rounded-xl bg-white px-3.5 py-2.5 text-sm border border-[#D6A52A]/45 focus:border-[#FF941F] focus:outline-none"
                {...register("city")}
              >
                {CITY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="signup-diet" className="block text-sm font-semibold text-[#19253B]">
                Dietary Preference
              </label>
              <select
                id="signup-diet"
                className="w-full rounded-xl bg-white px-3.5 py-2.5 text-sm border border-[#D6A52A]/45 focus:border-[#FF941F] focus:outline-none"
                {...register("diet")}
              >
                {DIET_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-semibold text-[#19253B]">
              Allergens to Exclude
            </span>
            <div className="flex flex-wrap gap-2">
              {KNOWN_ALLERGENS.map((a) => {
                const active = selectedAllergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    aria-pressed={active}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? "bg-[#B83223] text-white border-[#9E2A1C]"
                        : "bg-[#FFF8E9] text-[#19253B] border-[#D6A52A]/45 hover:border-[#FF941F]"
                    }`}
                  >
                    {a}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Delivery Address (Optional)"
              placeholder="100ft Rd, Indiranagar"
              error={errors.delivery_address?.message}
              {...register("delivery_address")}
            />
            <Input
              label="Default Budget ₹ (Optional)"
              type="number"
              min={1}
              placeholder="500"
              error={errors.default_budget?.message}
              {...register("default_budget")}
            />
          </div>

          <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
            {isSubmitting ? "Creating account..." : "Create Account"}
          </Button>
        </form>

        <p className="text-center text-xs text-[#2B3A55]">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-[#19253B] underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
