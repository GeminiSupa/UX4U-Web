import { mapCategories } from "@/lib/maps";
import { SOURCES, type Campaign } from "@/lib/sales/shared";
import { control } from "@/lib/ui";

/** The fields of a campaign, for a new one and for its settings. */
export function CampaignFields({ campaign, start, owner }: { campaign?: Campaign; start?: { name: string; audience: string }; owner: boolean }) {
  const sources = campaign?.sources || ["web"];
  const mode = campaign?.mode || "review";
  return (
    <div className="grid gap-4 text-sm">
      {campaign ? <input type="hidden" name="campaign" value={campaign.id} /> : null}
      <label>Name<input className={control} name="name" required maxLength={80} defaultValue={campaign?.name || start?.name} placeholder="Dentists in Texas" /></label>
      <label>
        Who should be written to
        <textarea className={control} name="audience" rows={3} required maxLength={800} defaultValue={campaign?.audience || start?.audience} placeholder="Private dental clinics with 1 to 5 dentists that have no online booking" />
        <span className="text-xs text-ink/55">Name the kind of company, its size and a sign that it needs you now.</span>
      </label>
      <label>
        Places, one per line
        <textarea className={control} name="places" rows={3} maxLength={1500} defaultValue={campaign?.places} placeholder={"Austin, USA\nDallas, USA"} />
      </label>
      <label>
        Offer for this campaign
        <textarea className={control} name="offer" rows={2} maxLength={800} defaultValue={campaign?.offer} placeholder="Optional. Leave empty to use what you sell from Setup" />
      </label>
      <fieldset>
        <legend>Where to look</legend>
        <div className="mt-1 grid gap-1">
          {SOURCES.map((source) => (
            <label key={source.id} className="flex min-h-8 items-center gap-2">
              <input type="checkbox" name={`source_${source.id}`} defaultChecked={sources.includes(source.id)} /> {source.label}
              <span className="text-xs text-ink/55">{source.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Kind of business, for the map
        <select className={control} name="map_category" defaultValue={campaign?.map_category || ""}>
          <option value="">Not used</option>
          {mapCategories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label>Lowest score to write to<input className={control} name="min_score" type="number" min={30} max={95} defaultValue={campaign?.min_score ?? 60} /></label>
        <label>Companies at most<input className={control} name="max_companies" type="number" min={1} max={2000} defaultValue={campaign?.max_companies ?? 100} /></label>
        <label>
          Follow-ups
          <select className={control} name="followups" defaultValue={campaign?.followups ?? 2}>
            <option value={0}>None</option><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option>
          </select>
        </label>
      </div>
      <fieldset>
        <legend>Before an email goes out</legend>
        <div className="mt-1 grid gap-1">
          <label className="flex min-h-8 items-center gap-2"><input type="radio" name="mode" value="review" defaultChecked={mode === "review"} /> A person approves each company</label>
          <label className={`flex min-h-8 items-center gap-2 ${owner || mode === "auto" ? "" : "text-ink/45"}`}>
            <input type="radio" name="mode" value="auto" defaultChecked={mode === "auto"} disabled={!owner && mode !== "auto"} /> Autopilot{owner ? "" : " (an owner can turn this on)"}
          </label>
        </div>
        <p className="mt-1 text-xs text-ink/55">Autopilot only sends emails that passed every check, to countries that allow it. The rest still waits for you.</p>
      </fieldset>
    </div>
  );
}
