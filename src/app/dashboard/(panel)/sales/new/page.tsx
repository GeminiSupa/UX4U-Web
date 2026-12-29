import Link from "next/link";
import { redirect } from "next/navigation";
import { CampaignFields } from "@/components/sales/CampaignFields";
import { box, NeedsSetup, pill, SalesNav } from "@/components/sales/SalesNav";
import { StateForm } from "@/components/StateForm";
import { requireArea } from "@/lib/auth";
import { saveCampaign } from "@/lib/sales/actions";
import { getSalesSettings, SALES } from "@/lib/sales/store";

export const dynamic = "force-dynamic";

export default async function NewCampaignPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requireArea("leads", "edit");
  const settings = await getSalesSettings();
  if (!settings) return <NeedsSetup />;
  if (!settings.offer) redirect(`${SALES}/setup`);
  const pick = (await searchParams).idea;
  const ideas = Array.isArray(settings.audiences) ? settings.audiences : [];
  const start = typeof pick === "string" ? ideas[Number(pick)] : undefined;
  return (
    <div className="max-w-3xl">
      <h1 className="font-serif text-2xl">New campaign</h1>
      <SalesNav on="home" />
      {ideas.length ? (
        <section className="mt-5 text-sm">
          <h2 className="text-ink/65">Start from a group that fits your website</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {ideas.map((idea, index) => <Link key={idea.name} href={`${SALES}/new?idea=${index}`} className={pill(idea === start)}>{idea.name}</Link>)}
          </div>
        </section>
      ) : null}
      <div className={`mt-5 ${box}`}>
        <StateForm key={start?.name || "empty"} action={saveCampaign} label="Make campaign" pendingLabel="Saving…" dark>
          <CampaignFields owner={user.role === "owner"} start={start} />
          <div className="h-4" />
        </StateForm>
      </div>
    </div>
  );
}
