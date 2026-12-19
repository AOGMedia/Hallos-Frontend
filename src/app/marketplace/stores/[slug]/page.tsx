import { StorePage } from "@/features/marketplace";

type Props = { params: Promise<{ slug: string }> };

export default async function MarketplaceStorePage({ params }: Props) {
  const { slug } = await params;
  return <StorePage slug={slug} />;
}
