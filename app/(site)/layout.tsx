import { existsSync } from "node:fs";
import path from "node:path";
import { Assistant } from "@/components/assistant/Assistant";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { getShell } from "@/lib/public-data";
import { defaultContacts } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const poster = existsSync(path.join(process.cwd(), "public/media/hero-poster.jpg"))
    ? "/media/hero-poster.jpg"
    : "";
  try {
    const shell = await getShell();
    return (
      <>
        {poster ? <link rel="preload" as="image" href={poster} fetchPriority="high" /> : null}
        <Header phone={shell.contacts.phone} phoneDisplay={shell.contacts.phoneDisplay} />
        <main>{children}</main>
        <Footer contacts={shell.contacts} />
        <Assistant courses={shell.courses} cohorts={shell.cohorts} rules={shell.rules} timeZone={shell.timeZone} />
      </>
    );
  } catch (error) {
    console.error(error);
    return (
      <>
        <Header phone={defaultContacts.phone} phoneDisplay={defaultContacts.phoneDisplay} />
        <p className="wrap">База пока недоступна. Запустите Postgres (`pnpm db:local`) и выполните `pnpm db:setup`.</p>
        <main>{children}</main>
      </>
    );
  }
}
