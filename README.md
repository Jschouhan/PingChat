# Ping

Ping is a real-time chat application built with React, TypeScript, TanStack Start, and Supabase.
Live here : https://myping-psi.vercel.app/

## Features

- Direct and group chats, plus communities
- Real-time messaging, typing indicators, presence, and read receipts
- Voice and video calls
- Message reactions and media sharing
- Authentication, profiles, and notifications
- Optional message translation through a self-hosted LibreTranslate service

## Tech Stack

- React 19 and TypeScript
- TanStack Start and TanStack Router
- Vite and Tailwind CSS
- Supabase for authentication, data, and realtime features
- Radix UI and Lucide icons

## Getting Started

### Prerequisites

- Node.js
- Bun or npm
- A Supabase project

### Install dependencies locally

```sh
npm install
```

Or, if Bun is installed:

```sh
bun install
```

### Configure Supabase

Create a `.env` file in the project root with your Supabase project URL and publishable key:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

The VITE variables configure the client. The server variables let `/api/translate` verify the signed-in session. Use only the publishable key; never put a Supabase service-role key in the browser.

Apply the tracked Supabase migrations to provision profile privacy, user
preferences, blocked users, and their row-level security policies. The existing
`avatars` and `chat-media` storage buckets and their policies are also required
for media features.

### Optional: free, self-hosted message translation

Ping's `/api/translate` endpoint sends message text to your own LibreTranslate server. It does not use Google Cloud Translation, a paid API, or a translation API key by default. The original message remains in Supabase; translation results are returned to the requesting browser and are not saved to chat history.

The checked Argos model set offers English, Hindi, Bengali, and Urdu through English pivot models. Direct models between every pair are not guaranteed. Other Indian languages may be added only after compatible Argos model packages are installed and verified; they are intentionally not offered in the selector now.

With Docker installed, start the included local service:

```sh
docker compose -f docker-compose.libretranslate.yml up -d
```

This downloads the selected model packages on first start and stores them in a Docker volume. Expect several hundred MB of model downloads, plus disk, memory, and CPU use while translating. The default setup binds the service to `127.0.0.1:5000` so it is not exposed to the public network. Set these server-only variables for local development:

```env
LIBRETRANSLATE_URL=http://127.0.0.1:5000
```

If you configure LibreTranslate API-key mode, put its key in the server environment as `LIBRETRANSLATE_API_KEY`; never use a `VITE_` prefix. LibreTranslate normally permits self-hosted requests without an API key.

The app is configured for AWS Amplify hosting (`amplify.yml`). An Amplify server function cannot reach a developer machine's `localhost`. A deployed app therefore needs a reachable, persistent LibreTranslate host and a server-side `LIBRETRANSLATE_URL` pointing to it. Use HTTPS and suitable access controls if the service is reachable over a network. You can avoid a paid translation API, but a public always-on host may have infrastructure or bandwidth costs; ₹0 total depends on using hardware and connectivity you already have. A stopped or unreachable translation host produces a clear error, never a fabricated translation.

### Start the development server

```sh
npm run dev
```

Or, with Bun:

```sh
bun run dev
```

### Optional settings metadata

The Settings page can show deployment-specific About PingChat details when these
client-safe Vite variables are configured:

```env
VITE_APP_VERSION=...
VITE_BUILD_ID=...
VITE_RELEASE_NOTES_URL=https://...
VITE_PRIVACY_POLICY_URL=https://...
VITE_TERMS_URL=https://...
VITE_CONTACT_EMAIL=...
```

The application does not provide defaults for these values. Unconfigured
version, release-note, legal, and contact entries are shown as not configured
instead of linking to invented content.

### Deploy with Vercel CI/CD

Create a Vercel project connected to this repository, then add these GitHub
repository settings:

- Secret: `VERCEL_TOKEN` — a Vercel personal or team token.
- Variable: `VERCEL_ORG_ID` — the Vercel team ID, or your personal account ID.
- Variable: `VERCEL_PROJECT_ID` — the Vercel project ID.

Add these environment variables in the Vercel project for Preview and
Production:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
LIBRETRANSLATE_URL=https://your-translation-host.example
```

Never add a Supabase service-role key to a `VITE_` variable. Pushes to `main`
run lint, build, and the Vercel production deployment through
`.github/workflows/deploy-vercel.yml`; pull requests can use Vercel's Git
integration for preview deployments.

## Scripts

| Command                               | Description                      |
| ------------------------------------- | -------------------------------- |
| `bun run dev` / `npm run dev`         | Start the development server     |
| `bun run build` / `npm run build`     | Create a production build        |
| `bun run preview` / `npm run preview` | Preview the production build     |
| `bun run lint` / `npm run lint`       | Run ESLint                       |
| `bun run format` / `npm run format`   | Format the project with Prettier |
