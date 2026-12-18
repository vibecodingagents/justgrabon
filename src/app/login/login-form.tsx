"use client";

import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { requestLogin, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestLogin, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="text-center">
        <MailCheck className="mx-auto size-12 text-brand-600" />
        <h2 className="mt-4 text-xl font-bold">Check your email</h2>
        <p className="mt-2 text-sm text-slate-600">We sent you a sign-in link. It expires in 20 minutes.</p>
        {state.devLink && (
          <a href={state.devLink} className="btn-primary mt-6 w-full">
            Dev mode: sign in now
          </a>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="label">Email address</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" placeholder="you@example.com" />
      </div>
      {state.status === "error" && <p className="text-sm text-red-600">{state.message}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      <p className="text-center text-xs text-slate-500">
        No password needed. Use the email you purchased with.
      </p>
    </form>
  );
}
