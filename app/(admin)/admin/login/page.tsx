import { headers } from "next/headers";
import { LoginForm } from "./LoginForm";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const query = await searchParams;
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") || headerList.get("host") || "";
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host);
  return <LoginForm error={query.error} saved={query.saved} allowPasswordSetup={local} />;
}
