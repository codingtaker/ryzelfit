import { CONTACT } from "@/lib/site";

export function Contact() {
  return CONTACT ? <a className="lien" href={`mailto:${CONTACT}`}>{CONTACT}</a> : <>l'adresse de contact de la fiche de l'application</>;
}
