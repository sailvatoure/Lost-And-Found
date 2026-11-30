import { Suspense } from "react";

import { CategoryGrid } from "@/components/home/category-grid";
import {
  Hero,
  HeroPanel,
  HeroPanelSkeleton,
} from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import {
  RecentItems,
  RecentItemsSkeleton,
} from "@/components/home/recent-items";
import { SearchSection } from "@/components/home/search-section";
import { ServiceInfo } from "@/components/home/service-info";
import { services } from "@/services";

async function HeroFeaturedItem() {
  const items = await services.items.getFeatured(1);
  return <HeroPanel items={items} />;
}

async function FeaturedItems() {
  const items = await services.items.getFeatured(7);
  // The newest item is already spotlighted in the hero; keep the grid distinct.
  return <RecentItems items={items.slice(1)} />;
}

export default function HomePage() {
  return (
    <>
      <Hero>
        <Suspense fallback={<HeroPanelSkeleton />}>
          <HeroFeaturedItem />
        </Suspense>
      </Hero>
      <SearchSection />
      <CategoryGrid />
      <Suspense fallback={<RecentItemsSkeleton />}>
        <FeaturedItems />
      </Suspense>
      <HowItWorks />
      <ServiceInfo />
    </>
  );
}
