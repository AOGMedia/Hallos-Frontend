import { OrderPage } from "@/features/marketplace";

type Props = { params: Promise<{ id: string }> };

export default async function OrderDetailPage({ params }: Props) {
  const { id } = await params;
  return <OrderPage id={id} />;
}
