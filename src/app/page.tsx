import { SolClearApp } from "@/components/SolClearApp";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string }>;
}) {
  const params = await searchParams;
  return <SolClearApp initialMint={params.mint} />;
}
