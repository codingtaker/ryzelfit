"use client";

import { useState, useTransition } from "react";
import { deleteQuest } from "@/app/actions";
import { Message } from "./ui";

export function DeleteQuest({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return <>
    <button className="lien" disabled={pending} onClick={() => start(async () => setError((await deleteQuest(id)).error))}>Retirer</button>
    <Message result={{ error }} />
  </>;
}
