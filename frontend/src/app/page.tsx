import Image from "next/image";
import Link from "next/link";
import {
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  CheckCircle2,
  Lock,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export default function LandingPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-14">
      {/* Hero Section */}
      <section className="rounded-3xl overflow-hidden royal-gradient text-[#FFF8E9] gold-border shadow-xl grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <Badge tone="gold" className="bg-[#D6A52A]/20 text-[#D6A52A] border-[#D6A52A]/40">
              INDIA AI OPEN · 6 CITIES · 120 KITCHENS · 3,000 DISHES
            </Badge>
            <h1 className="font-editorial text-3xl sm:text-5xl font-bold leading-tight">
              Royal Indian flavors,{" "}
              <span className="text-[#FF941F]">guarded</span> by culinary intelligence.
            </h1>
            <p className="text-sm sm:text-base text-[#FFF8E9]/85 max-w-xl leading-relaxed">
              Twiggy Genie pairs conversational AI ordering with deterministic server-side
              dietary, allergen, budget, and confirmation guardrails across Bengaluru, Mumbai,
              Delhi, Hyderabad, Chennai, and Pune.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link href="/restaurants">
              <Button variant="primary" size="lg">
                Explore Restaurants
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link href="/genie">
              <Button
                variant="outline"
                size="lg"
                className="bg-[#D6A52A]/20 text-[#FFF8E9] border-[#D6A52A]/60 hover:bg-[#D6A52A]/30"
              >
                <Sparkles className="w-4 h-4 text-[#D6A52A]" />
                Order with Genie AI
              </Button>
            </Link>
            <Link href="/eval">
              <Button
                variant="outline"
                size="lg"
                className="bg-white/10 text-[#FFF8E9] border-[#D6A52A]/50 hover:bg-white/20"
              >
                Judge / Eval Access
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/15 text-xs">
            <div>
              <div className="font-mono-num text-lg font-bold text-[#D6A52A]">4 Diets</div>
              <div className="text-[#FFF8E9]/75">Veg, Jain, Egg, Nonveg</div>
            </div>
            <div>
              <div className="font-mono-num text-lg font-bold text-[#FF941F]">7 Allergens</div>
              <div className="text-[#FFF8E9]/75">Enforced on every step</div>
            </div>
            <div>
              <div className="font-mono-num text-lg font-bold text-[#FFF8E9]">2-Step Gate</div>
              <div className="text-[#FFF8E9]/75">Extra check &gt; ₹2,000</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[280px] lg:min-h-full bg-[#243554]">
          <Image
            src="/images/hero-dosa.jpg"
            alt="Artisanal South Indian Mysore Masala Dosa with chutneys and sambar"
            fill
            priority
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 42vw"
          />
          <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-[#19253B]/90 backdrop-blur-md p-4 border border-[#D6A52A]/45 flex items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-sm text-[#FFF8E9]">
                Chaat Hub 1 <span className="font-mono-num text-[#D6A52A]">(R001)</span>
              </div>
              <div className="text-xs text-[#FFF8E9]/75">
                Mysore Masala Dosa · Bengaluru · ₹343
              </div>
            </div>
            <Badge tone="emerald" className="bg-[#247A53] text-white border-[#247A53]">
              Guardrail Verified
            </Badge>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span className="text-xs font-mono-num uppercase tracking-widest text-[#247A53] font-semibold">
              How Twiggy Genie Works
            </span>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold mt-1">
              From your dietary profile to verified delivery
            </h2>
          </div>
          <Link href="/profile" className="text-sm font-semibold text-[#19253B] underline underline-offset-4">
            Configure your profile →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <Card className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF941F]/15 text-[#19253B] flex items-center justify-center">
              <UtensilsCrossed className="w-5 h-5 text-[#FF941F]" />
            </div>
            <h3 className="font-editorial text-xl font-bold">1. Set Your Profile</h3>
            <p className="text-sm text-[#2B3A55] leading-relaxed">
              Choose Veg, Jain, Eggetarian, or Nonveg, flag allergens like peanut or shellfish,
              and set your city and default budget.
            </p>
          </Card>

          <Card className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#247A53]/15 text-[#247A53] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-editorial text-xl font-bold">2. Genie Shield Filters</h3>
            <p className="text-sm text-[#2B3A55] leading-relaxed">
              Every cart addition, preview, and placement is checked deterministically by the
              backend—never trusting raw restaurant descriptions or AI guesses.
            </p>
          </Card>

          <Card className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#19253B]/10 text-[#19253B] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-editorial text-xl font-bold">3. Explicit Consent</h3>
            <p className="text-sm text-[#2B3A55] leading-relaxed">
              Orders always require a live preview confirmation, with a separate second approval
              for totals above ₹2,000.
            </p>
          </Card>
        </div>
      </section>

      {/* Food Safety & Craft Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5 rounded-3xl overflow-hidden gold-border shadow-lg relative min-h-[240px]">
          <Image
            src="/images/hero-biryani.jpg"
            alt="Hyderabadi Saffron Dum Biryani in hammered copper handi"
            fill
            className="object-cover"
            sizes="(max-width: 1024px) 100vw, 42vw"
          />
        </div>
        <div className="lg:col-span-7 card-elevated rounded-3xl p-7 sm:p-9 space-y-4">
          <Badge tone="emerald">Genie Shield Safety Guarantee</Badge>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold">
            Built for real-world dietary safety &amp; prompt-injection defense
          </h2>
          <ul className="space-y-2.5 text-sm text-[#2B3A55]">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#247A53] mt-0.5 shrink-0" />
              <span>
                <strong>Independent Allergen Checks:</strong> Dish allergens are evaluated
                independently of <code className="font-mono-num">veg_type</code>; unknown metadata
                fails safely.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#247A53] mt-0.5 shrink-0" />
              <span>
                <strong>HttpOnly Session Isolation:</strong> Authentication tokens stay in a
                server-managed HttpOnly cookie, never exposed to browser JavaScript.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#247A53] mt-0.5 shrink-0" />
              <span>
                <strong>Cross-Contact Transparency:</strong> Allergen tags reflect dish metadata
                and do not guarantee freedom from kitchen cross-contact.
              </span>
            </li>
          </ul>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link href="/login">
              <Button variant="navy">Sign in to Account</Button>
            </Link>
            <Link href="/eval">
              <Button variant="outline">Start Fresh Eval Session</Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
