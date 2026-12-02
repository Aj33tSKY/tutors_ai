import Link from "next/link";
import { MonoWordmark } from "@/components/marketing/wordmark";
import "@/components/marketing/paper-pages.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="border-b border-border/70">
        <div className="shell flex h-16 items-center">
          <Link href="/" aria-label="Hybridtutors — home">
            <MonoWordmark className="h-8" />
          </Link>
        </div>
      </div>

      <div className="shell flex flex-1 items-center justify-center py-16">{children}</div>
    </div>
  );
}
