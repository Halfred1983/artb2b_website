import HomeClient from "@/components/HomeClient";
import { getLatestUploads } from "@/lib/latest-uploads";

export const revalidate = 300;

export default async function Home() {
  const latestUploads = await getLatestUploads(10);
  return <HomeClient latestUploads={latestUploads} />;
}
