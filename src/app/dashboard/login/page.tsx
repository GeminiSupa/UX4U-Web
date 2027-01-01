import { afterLogin } from "@/lib/access";
import { login } from "@/lib/actions";
import { PasswordInput } from "@/components/PasswordInput";
import { SubmitButton } from "@/components/SubmitButton";

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const query = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center bg-ink px-5 text-paper">
      <form action={login} className="w-full max-w-sm">
        <input type="hidden" name="next" value={afterLogin(query.next)} />
        <img src="/logo-on-dark.png" alt="UX4U" className="h-8 w-auto" />
        <h1 className="mt-3 font-serif text-4xl">Studio desk</h1>
        <p className="mt-3 text-sm text-paper/65">Posts, customers and team work in one place.</p>
        {query.error === "locked" ? (
          <p className="mt-4 text-sm text-lime">Too many attempts. Wait 15 minutes, then try again.</p>
        ) : query.error ? (
          <p className="mt-4 text-sm text-lime">That email or password did not match.</p>
        ) : null}
        <label className="mt-6 block text-sm">
          Email
          <input
            name="email"
            type="email"
            required
            autoComplete="username"
            className="mt-2 w-full border border-white/15 bg-white/5 px-3 py-3 text-paper"
          />
        </label>
        <div className="mt-4 text-sm">
          <label htmlFor="login-password" className="mb-2 block">Password</label>
          <PasswordInput
            id="login-password"
            name="password"
            required
            autoComplete="current-password"
            className="w-full border border-white/15 bg-white/5 px-3 py-3 text-paper"
          />
        </div>
        <div className="mt-4">
          <SubmitButton label="Sign in" pendingLabel="Checking" />
        </div>
      </form>
    </main>
  );
}
