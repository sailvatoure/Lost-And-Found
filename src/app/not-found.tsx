import { BrandMark } from "@/components/layout/brand-mark";
import { NotFoundContent } from "@/components/shared/not-found-content";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-8">
        <BrandMark />
      </header>
      <main className="flex flex-1 items-center">
        <NotFoundContent />
      </main>
    </div>
  );
}
