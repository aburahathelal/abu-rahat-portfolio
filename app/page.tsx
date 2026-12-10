import PortfolioHome from "@/components/portfolio-home";
import { getPortfolioData } from "@/lib/portfolio-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { data } = await getPortfolioData();
  return <PortfolioHome data={data} />;
}
