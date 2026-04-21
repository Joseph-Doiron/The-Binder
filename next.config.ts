import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // AI-assisted: client-side router cache — keeps visited page segments in memory
  // so back/forward navigation and revisits are instant instead of re-fetching from
  // the server. Dynamic pages cached 30s, static pages cached 3 minutes.
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  images: {
    // Allow next/image to serve SVG files from the /public directory.
    // Safe for local SVGs we control; only dangerous for untrusted external SVG URLs.
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    remotePatterns: [
      { protocol: 'https', hostname: 'cards.scryfall.io' },
      { protocol: 'https', hostname: 'images.pokemontcg.io' },
      { protocol: 'https', hostname: 'images.scrydex.com' },
      { protocol: 'https', hostname: 'images.ygoprodeck.com' },
      // OAuth provider avatars
      { protocol: 'https', hostname: 'avatars.githubusercontent.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      // Supabase Storage (profile pictures)
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
};

export default nextConfig;
