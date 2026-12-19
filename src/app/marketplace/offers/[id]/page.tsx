import { OfferPage } from "@/features/marketplace";

type Props = { params: Promise<{ id: string }> };

// Also where card checkout comes back to (?payment=done).
export default async function MarketplaceOfferPage({ params }: Props) {
  const { id } = await params;
  return <OfferPage id={id} />;
}
