import { OfferEditor } from "@/features/marketplace";

type Props = { params: Promise<{ id: string }> };

export default async function EditOfferPage({ params }: Props) {
  const { id } = await params;
  return <OfferEditor id={id} />;
}
