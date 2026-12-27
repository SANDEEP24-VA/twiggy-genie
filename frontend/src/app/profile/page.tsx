"use client";

import * as React from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ShieldCheck, AlertTriangle, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { apiClient, ApiError } from "@/lib/api-client";
import { useToast } from "@/components/ui/Toast";
import {
  CITY_OPTIONS,
  DIET_OPTIONS,
  KNOWN_ALLERGENS,
  type UserProfile,
} from "@/types/api";

const profileSchema = z.object({
  name: z.string().min(1, "Name is required.").max(120),
  city: z.enum(CITY_OPTIONS),
  diet: z.enum(DIET_OPTIONS),
  allergens: z.array(z.string()),
  delivery_address: z.string().max(500).optional(),
  default_budget: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export default function ProfilePage() {
  const { notify } = useToast();
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: "",
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
      delivery_address: "",
      default_budget: "",
    },
  });

  const selectedAllergens = useWatch({ control, name: "allergens" }) ?? [];

  React.useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setAuthError(null);
      try {
        const me = await apiClient.getProfile();
        if (!active) return;
        setProfile(me);
        reset({
          name: me.name,
          city: me.city,
          diet: me.diet,
          allergens: me.allergens,
          delivery_address: me.delivery_address ?? "",
          default_budget: me.default_budget !== null ? String(me.default_budget) : "",
        });
      } catch (err) {
        if (!active) return;
        setAuthError(
          err instanceof ApiError
            ? err.message
            : "Please sign in to view your profile."
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reset]);

  const toggleAllergen = (allergen: string) => {
    const next = selectedAllergens.includes(allergen)
      ? selectedAllergens.filter((a) => a !== allergen)
      : [...selectedAllergens, allergen];
    setValue("allergens", next, { shouldValidate: true });
  };

  const onSubmit = async (values: ProfileFormValues) => {
    setSaveError(null);
    const parsedBudget =
      values.default_budget && values.default_budget.trim()
        ? Number(values.default_budget)
        : null;
    if (parsedBudget !== null && (!Number.isInteger(parsedBudget) || parsedBudget <= 0)) {
      setSaveError("Default budget must be a positive whole number.");
      return;
    }

    try {
      const updated = await apiClient.updateProfile({
        name: values.name,
        city: values.city,
        diet: values.diet,
        allergens: values.allergens,
        delivery_address: values.delivery_address?.trim() || null,
        default_budget: parsedBudget,
      });
      setProfile(updated);
      notify("Profile & dietary guardrails updated.", "success");
    } catch (err) {
      setSaveError(
        err instanceof ApiError ? err.message : "Could not update profile."
      );
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center text-sm text-[#2B3A55]">
        Loading your Twiggy Genie profile...
      </div>
    );
  }

  if (authError || !profile) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="font-editorial text-2xl font-bold">Authentication Required</h1>
          <p className="text-sm text-[#2B3A55]">{authError ?? "Session expired or missing."}</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/login">
              <Button variant="primary">Sign in</Button>
            </Link>
            <Link href="/eval">
              <Button variant="outline">Evaluation Access</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      <Card className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D6A52A]/25 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#247A53]" />
              <h1 className="font-editorial text-2xl font-bold">Dietary &amp; Delivery Profile</h1>
            </div>
            <p className="text-xs text-[#2B3A55]">
              {profile.email ? `Signed in as ${profile.email}` : "Isolated Evaluation Session"}
            </p>
          </div>
          <Badge tone={profile.is_eval ? "saffron" : "emerald"}>
            {profile.is_eval ? "Eval User" : "Verified Account"}
          </Badge>
        </div>

        <div className="rounded-xl bg-[#FFF8E9] border border-[#D6A52A]/40 p-4 text-xs text-[#2B3A55] space-y-1.5">
          <div className="font-semibold text-[#19253B] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#247A53]" />
            Dietary &amp; Allergen Safety Notice
          </div>
          <p>
            Allergen tags reflect catalogue dish metadata and are enforced independently of{" "}
            <code className="font-mono-num">veg_type</code>. Unknown allergen metadata fails
            safely, and freedom from kitchen cross-contact is not guaranteed.
          </p>
        </div>

        {saveError && (
          <div
            role="alert"
            className="rounded-xl border border-[#E75D4C] bg-[#FDECE9] px-4 py-3 text-xs font-semibold text-[#9E2A1C] flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {saveError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input
            label="Display Name"
            error={errors.name?.message}
            {...register("name")}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="profile-city" className="block text-sm font-semibold text-[#19253B]">
                City
              </label>
              <select
                id="profile-city"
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
              <label htmlFor="profile-diet" className="block text-sm font-semibold text-[#19253B]">
                Dietary Preference
              </label>
              <select
                id="profile-diet"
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
              Excluded Allergens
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
              label="Delivery Address"
              placeholder="100ft Rd, Indiranagar"
              error={errors.delivery_address?.message}
              {...register("delivery_address")}
            />
            <Input
              label="Default Budget (₹)"
              type="number"
              min={1}
              placeholder="500"
              error={errors.default_budget?.message}
              {...register("default_budget")}
            />
          </div>

          <Button type="submit" disabled={isSubmitting} size="lg" className="w-full sm:w-auto">
            {isSubmitting ? "Saving Changes..." : "Save Profile"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
