import { redirect } from "next/navigation";
export default async function PlatformHome({ params }: { params: Promise<{ locale: string }> }) {
  redirect(`/${(await params).locale}/platform/tenants`);
}
