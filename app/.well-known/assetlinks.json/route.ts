import { ANDROID_APP, ANDROID_KEYS } from "@/lib/site";

export const dynamic = "force-static";

/** Prouve à Android que l'application et le site ont le même propriétaire. Sans cela, une barre d'adresse s'affiche. */
export function GET() {
  return Response.json(ANDROID_KEYS.length ? [{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: ANDROID_APP, sha256_cert_fingerprints: ANDROID_KEYS },
  }] : []);
}
