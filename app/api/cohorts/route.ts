import { getOpenCohorts } from "@/lib/public-data";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const cohorts = await getOpenCohorts(url.searchParams.get("course") || "", url.searchParams.get("lang") || "");
  return Response.json({ cohorts });
}
