"use client";

import { useActionState } from "react";
import { acceptInvite } from "@/app/actions";
import { Message, Submit } from "@/components/ui";

export function JoinForm({ code }: { code: string }) {
  const [result, action] = useActionState(acceptInvite, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="code" value={code} />
      <Message result={result} />
      <Submit>Envoyer ma demande</Submit>
    </form>
  );
}
