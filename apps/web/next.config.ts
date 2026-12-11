import type { NextConfig } from "next";

// The web app is static files on Firebase Hosting, so no server renders a page.
// Firebase sets the same headers in firebase.json.
const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  // The app ships no secrets, but it also ships no reading aids: no source
  // maps and no framework hint in the response headers.
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  // Static files cannot answer /artist/<id> or /playlist/<id>. One page reads
  // the id from the address; Firebase rewrites those paths to it. The dev
  // server needs the same rewrite, and only there.
  ...(process.env.NODE_ENV === "development"
    ? {
        async rewrites() {
          return [
            { source: "/artist/:id", destination: "/artist" },
            { source: "/playlist/:id", destination: "/playlist" },
          ];
        },
      }
    : {}),
};

export default nextConfig;
