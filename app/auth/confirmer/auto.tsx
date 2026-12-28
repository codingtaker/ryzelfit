"use client";

import { useEffect, useRef } from "react";

/** Appuie sur le bouton du formulaire à l'ouverture : le bouton de l'e-mail suffit alors à confirmer. */
export function AutoConfirm() {
  const mark = useRef<HTMLSpanElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    mark.current?.closest("form")?.requestSubmit();
  }, []);
  return <span ref={mark} hidden />;
}
