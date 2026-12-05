import { LoginForm } from "./LoginForm";

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const query = await searchParams;
  return <LoginForm error={query.error} saved={query.saved} />;
}
