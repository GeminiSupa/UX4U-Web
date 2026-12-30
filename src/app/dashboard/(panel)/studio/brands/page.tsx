import Link from "next/link";
import { requireArea } from "@/lib/auth";
import { saveBrand } from "@/lib/studio/actions";
import { listBrands, STUDIO, STUDIO_SETUP } from "@/lib/studio/store";
import { PLATFORMS, type Brand } from "@/lib/studio/shared";
import { colorOf, PROJECT_COLORS } from "@/lib/workspace-shared";
import { control } from "@/lib/ui";
import { SubmitButton } from "@/components/SubmitButton";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  name: "Give the brand a name.",
  link: "One of the links does not look right. Copy it from the address bar.",
  taken: "There is already a brand with that name.",
  save: "Could not save that brand."
};

function Fields({ brand }: { brand?: Brand }) {
  return (
    <form action={saveBrand} className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
      {brand ? <input type="hidden" name="id" value={brand.id} /> : null}
      <label>Name<input className={control} name="name" required maxLength={80} defaultValue={brand?.name} /></label>
      <label>Google Drive folder<input className={control} name="drive_url" inputMode="url" maxLength={1000} defaultValue={brand?.drive_url} placeholder="https://drive.google.com/…" /></label>
      <fieldset className="sm:col-span-2">
        <legend>Colour</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {Object.entries(PROJECT_COLORS).map(([name, hex]) => (
            <label key={name} className="cursor-pointer" title={name}>
              <input type="radio" name="color" value={name} aria-label={name} defaultChecked={(brand?.color || "moss") === name} className="peer sr-only" />
              <span className="block h-7 w-7 rounded-full ring-offset-2 peer-checked:ring-2 peer-checked:ring-ink peer-focus-visible:ring-2 peer-focus-visible:ring-moss" style={{ background: hex }} />
            </label>
          ))}
        </div>
      </fieldset>
      {PLATFORMS.map((platform) => (
        <label key={platform.id}>{platform.label}<input className={control} name={platform.id} inputMode="url" maxLength={500} defaultValue={brand?.accounts[platform.id]} placeholder="Link of the account" /></label>
      ))}
      <label className="sm:col-span-2">How this brand talks<textarea className={control} name="voice" rows={3} maxLength={3000} defaultValue={brand?.voice} placeholder="Tone, words to use, words to avoid. Writers see this next to their work." /></label>
      {brand ? <label className="flex items-center gap-3 sm:col-span-2"><input type="checkbox" name="archived" defaultChecked={brand.archived} /> Hide this brand (its work is kept)</label> : null}
      <div><SubmitButton label={brand ? "Save" : "Add brand"} pendingLabel="Saving" dark /></div>
    </form>
  );
}

export default async function BrandsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  await requireArea("content", "edit");
  const query = await searchParams;
  const { ready, brands } = await listBrands();
  return (
    <div className="max-w-3xl">
      <Link href={STUDIO} className="text-sm text-ink/65">← Content studio</Link>
      <h1 className="mt-1 font-serif text-2xl">Brands</h1>
      <p className="mt-1 text-sm text-ink/65">Account links and folders show up on every piece, so nobody has to search for them.</p>
      {!ready ? <p className="mt-4 rounded-lg border border-amber-800/20 bg-amber-50 px-4 py-3 text-sm">{STUDIO_SETUP}</p> : null}
      {query.error ? <p role="alert" className="mt-4 text-sm text-red-800">{ERRORS[query.error] || "Something went wrong."}</p> : null}
      {query.saved ? <p role="status" className="mt-4 text-sm text-moss">Saved.</p> : null}
      <div className="mt-4 space-y-3">
        {brands.map((brand) => (
          <details key={brand.id} className="rounded-2xl border border-ink/10 bg-white p-4">
            <summary className="cursor-pointer text-sm">
              <span aria-hidden className="mr-2 inline-block h-3 w-3 rounded-full align-middle" style={{ background: colorOf(brand.color) }} />
              <span className="font-medium">{brand.name}</span>
              <span className="text-ink/65"> · {brand.archived ? "hidden" : PLATFORMS.filter((platform) => brand.accounts[platform.id]).map((platform) => platform.label).join(", ") || "no accounts yet"}</span>
            </summary>
            <Fields brand={brand} />
          </details>
        ))}
        {ready ? (
          <details className="rounded-2xl border border-dashed border-ink/25 p-4">
            <summary className="cursor-pointer text-sm font-medium">+ Add a brand</summary>
            <Fields />
          </details>
        ) : null}
      </div>
    </div>
  );
}
