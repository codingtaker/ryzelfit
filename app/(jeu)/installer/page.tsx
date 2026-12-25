import { InstallGuide } from "@/components/install";

export default function Page() {
  return (
    <>
      <h1 className="text-4xl">Installer RYZELFit</h1>
      <p className="mt-3">L'application s'ouvre depuis une icône, en plein écran. Rien à télécharger sur un store, et presque aucune place prise.</p>
      <InstallGuide />
    </>
  );
}
