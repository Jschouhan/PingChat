# Messaging App Product Surface

## User-facing result
- Keep the existing real-time chat, authentication, media, voice-note, and calling capabilities.
- Add a clear mobile-first primary navigation with only Chats, Calls, Communities, and Settings.
- Add dedicated authenticated Calls and Communities screens that use the existing chat data and creation flows.
- Keep Settings accessible as a dedicated primary section while preserving the existing profile, privacy, appearance, notification, language, invite, and storage controls.
- Remove any status, stories, or channels navigation/content.

## Technical details
- Add protected TanStack routes for `/calls`, `/communities`, and `/settings`.
- Add a shared authenticated app shell/navigation component and use it across the primary sections.
- Reuse existing Cloud queries, dialogs, call panel, settings sheet, and design tokens; do not duplicate messaging logic.
- Update chat sidebar navigation and mobile layout to route between the four sections.
- Give each content route unique metadata and validate with lint, build, and browser checks.
