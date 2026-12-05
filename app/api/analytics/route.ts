export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (process.env.NODE_ENV !== "production") console.info("assistant", body);
  return new Response(null, { status: 204 });
}
