"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Sparkles, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { apiClient, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";
import { CITY_OPTIONS, DIET_OPTIONS, KNOWN_ALLERGENS } from "@/types/api";

const evalSchema = z.object({
  diet: z.enum(DIET_OPTIONS),
  allergens: z.array(z.string()),
  city: z.enum(CITY_OPTIONS),
  budget: z.number().int().positive("Budget must be a positive integer."),
});

type EvalFormValues = z.infer<typeof evalSchema>;

export default function EvalAccessPage() {
  const router = useRouter();
  const { notify } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<EvalFormValues>({
    resolver: zodResolver(evalSchema),
    defaultValues: {
      diet: "veg",
      allergens: ["peanut"],
      city: "Bengaluru",
      budget: 500,
    },
  });

  const selectedAllergens = useWatch({ control, name: "allergens" }) ?? [];

  const toggleAllergen = (allergen: string) => {
    const next = selectedAllergens.includes(allergen)
      ? selectedAllergens.filter((a) => a !== allergen)
      : [...selectedAllergens, allergen];
    setValue("allergens", next, { shouldValidate: true });
  };

  const onSubmit = async (values: EvalFormValues) => {
    setServerError(null);
    try {
      await apiClient.createEvalSession(values);
      notify("Fresh evaluation session started.", "success");
      router.push("/profile");
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Could not create evaluation session."
      );
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10 sm:py-14">
      <Card className="space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto w-11 h-11 rounded-2xl royal-gradient text-[#FF941F] flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <Badge tone="saffron">POST /api/eval/token · No Email Required</Badge>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold">
            Evaluation Access
          </h1>
          <p className="text-xs text-[#2B3A55]">
            Creates a fresh, isolated evaluation user when submitted. The token is stored
            exclusively in an HttpOnly server cookie.
          </p>
        </div>

        <div className="rounded-xl bg-[#FFF8E9] border border-[#D6A52A]/40 p-3.5 text-xs text-[#2B3A55] flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-[#FF941F] mt-0.5 shrink-0" />
          <span>
            Each submission provisions a brand-new isolated evaluation user. Submitting is
            manual and never triggered automatically on page load.
          </span>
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
            <div className="space-y-1.5">
              <label htmlFor="eval-diet" className="block text-sm font-semibold text-[#19253B]">
                Diet
              </label>
              <select
                id="eval-diet"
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

            <div className="space-y-1.5">
              <label htmlFor="eval-city" className="block text-sm font-semibold text-[#19253B]">
                City
              </label>
              <select
                id="eval-city"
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
          </div>

          <Input
            label="Budget (₹)"
            type="number"
            min={1}
            error={errors.budget?.message}
            {...register("budget", { valueAsNumber: true })}
          />

          <div className="space-y-2">
            <span className="block text-sm font-semibold text-[#19253B]">
              Allergens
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

          <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
            {isSubmitting ? "Starting Eval Session..." : "Start Fresh Eval Session"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
