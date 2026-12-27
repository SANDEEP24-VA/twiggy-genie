import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[#D6A52A]/30 bg-[#F5ECD7] text-[#19253B]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs">
        <div className="space-y-1">
          <div className="font-editorial text-base font-bold text-[#19253B]">
            TWIGGY GENIE · Royal Culinary Intelligence
          </div>
          <p className="text-[#2B3A55] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#247A53] shrink-0" />
            Allergen tags reflect dish metadata; freedom from kitchen cross-contact is not guaranteed.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[#2B3A55] font-medium">
          <Link href="/login" className="hover:text-[#19253B] underline-offset-4 hover:underline">
            Login
          </Link>
          <Link href="/signup" className="hover:text-[#19253B] underline-offset-4 hover:underline">
            Sign up
          </Link>
          <Link href="/eval" className="hover:text-[#19253B] underline-offset-4 hover:underline">
            Evaluation Access
          </Link>
          <Link href="/profile" className="hover:text-[#19253B] underline-offset-4 hover:underline">
            Dietary Profile
          </Link>
        </div>
      </div>
    </footer>
  );
}
