# BriefReady

A local, browser-based requirements assistant for small website projects. No install or build step is required with Node.js 22+.

```sh
npm start
```

Open http://localhost:3000. To enable optional Gemini suggestions, copy `.env.example` to `.env`, add a Gemini API key, and restart. Local choices and PDF export work without a key. The draft is kept in memory and clears on refresh. The Save as PDF button generates a downloadable report locally in your browser after approval.

## Demo

Open the developer demo, create a project, and open its client invitation. Enter a project description. BriefReady generates a tailored plan and checks the client’s replies for additional material decisions. A confirmation or payment contradiction is explicitly resolved before the new answer is recorded. Review the discovered decisions, approve, and export.

## Developer and client workflow

1. Open http://localhost:3000/developer and create a developer account.
2. Create a project with a name and client name, then copy its private invitation link.
3. Open that link as the client. Complete and approve the project-specific clarification brief.
4. Return to the dashboard and refresh. The approved version, open decisions, and PDF export are available in project details.

Developer accounts, sessions, projects and approved briefs are stored in `briefready.sqlite`, using Node's built-in SQLite module (Node.js 22.13+). Passwords are salted and hashed with scrypt, sessions use HTTP-only cookies, and invitations use random tokens. The unapproved client draft remains in browser memory. Reapproving an existing brief creates a new version; the previous approved brief remains visible until the new version is approved. The developer demo remains available from the root URL without an account. Client access requires a project invitation.

The default server listens on localhost; invitation links are usable on this computer. A shared deployment with a persistent data store and HTTPS is needed to send links to clients on other devices.

## Judge-friendly demo

The homepage at http://localhost:3000 offers the developer demo and regular developer sign-in. The demo dashboard includes two sample projects and supports creating additional projects in the browser. Demo invitation links are intended for use on the same browser; approvals update the demo dashboard after refreshing. The demo uses browser storage and is isolated from regular accounts and the SQLite database. The developer creates an invitation link for the client. The client receives an adaptive clarification flow with no fixed question count. More options requests additional alternatives directly; the client can supply their own reply or leave a decision open.

## Verification

Run `npm test` to check proposal decision rules, conflict resolution, dependent edits, report generation, optional Gemini response handling and timeouts, project ownership, invitations, versioned approvals, and database persistence.
