import type { NextConfig } from "next";

const config: NextConfig = {
  async headers() {
    return [{
      // Moteur du coach visuel : 10 Mo, gardés par le téléphone. Le dossier change à chaque version.
      source: "/pose/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    }, {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      ],
    }];
  },
};
export default config;
