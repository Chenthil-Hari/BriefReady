# BriefReady

**Turn an unclear website request into a shared, developer-ready project brief.**

BriefReady is an AI-powered requirements clarification platform built by **Team IdeaMAtch** for freelancers, small development teams and nontechnical clients. It helps both sides agree on website scope, business rules and outstanding decisions before development begins.

[Review a project request](https://brief-ready-six-chi.vercel.app/brief-review) · [Live website](https://brief-ready-six-chi.vercel.app) · [Try the developer demo](https://brief-ready-six-chi.vercel.app/developer?demo=1) · [Developer sign-in](https://brief-ready-six-chi.vercel.app/developer)

[Round 2 build report (PDF)](output/pdf/BriefReady-Round-2.pdf)

## Problem statement

Clients often describe websites using broad or ambiguous terms such as “modern”, “ASAP”, “online booking” or “take orders”. Developers need much more precise information to estimate the work, choose an implementation and define what successful delivery means.

The original IdeaMAtch project proposal illustrates the problem with this request.

> “I need a modern website for my bakery ASAP. Customers should be able to order cakes.”

The word “order” can represent substantially different requirements.

| Interpretation | Development scope |
| --- | --- |
| Send an enquiry | Display the cake menu, open a WhatsApp message, and let staff confirm availability manually. |
| Complete a purchase | Build a checkout, integrate payments, check stock, and reserve a pickup or delivery slot. |

If a developer estimates the first workflow while the client expects the second, the resulting misunderstanding can cause rework, unexpected costs, delivery delays and disagreements over the agreed scope.

This problem affects three groups.

- **Nontechnical clients** who understand their business but may struggle to describe technical requirements.
- **Freelancers** who need clear deliverables, dependencies and business rules before estimating a project.
- **Small teams and agencies** that need consistent requirements and testable acceptance criteria.

## Our solution

The public brief reviewer turns a pasted request into an editable draft. It quotes the original, distinguishes confirmed scope from unclear language and missing decisions, and provides a deliverables checklist and questions for the client. Users can edit each section, check deliverables and copy the full result without an account.

BriefReady also provides a guided conversation through which a client and developer build a shared understanding of a website.

A developer creates a project and shares a unique invitation. The client describes their idea in natural language, and the assistant identifies what is already established, what is missing and what needs clarification. It uses Gemini and deterministic decision rules to ask relevant questions, explain different options, handle conflicting requirements and adapt as the client responds.

The client reviews and approves the resulting brief. The developer receives the original request, confirmed decisions, unresolved information, responsibilities and acceptance checks from the dashboard. Approved briefs can also be exported as PDFs.

The decision count reflects coverage of discovered questions. It is kept separate from whether every material requirement is ready for a firm estimate.

## Features

| Feature | Description |
| --- | --- |
| Public brief review | Paste a request, generate the draft, edit any section and copy the complete result. |
| Developer workspace | Create and manage projects, track pending and approved briefs, copy unique invitation links and view client submissions. |
| Invitation-based client access | Clients open a project-specific link and complete their brief without creating an account. |
| Adaptive AI clarification | Gemini generates questions based on the original project description and previous answers. There is no predetermined question count. |
| Requirements checklist | A live sidebar categorizes Missing Information, Unclear Requirements and Confirmed Requirements, automatically checking and moving items as decisions are confirmed or revised. |
| Suggested answers and trade-offs | Each question offers practical choices with explanations of their development implications. More options can fetch additional AI suggestions. |
| Custom and uncertain answers | Clients can use Other to provide their own wording or choose I'm not sure. Unresolved answers remain visible for follow-up. |
| Conflict detection | Conflicting decisions are identified and presented for resolution before a conflicting change is committed. |
| Scenario-based clarification | Real-world situations, such as two customers requesting the same slot, reveal business rules that might otherwise stay hidden. |
| Adaptive revisions | A changed decision reopens affected follow-up questions while preserving independent confirmed decisions. |
| Additional business details | An optional final review collects missing public contact details, business name, service area and other instructions. |
| Client approval | The client reviews the scope and explicitly approves the current version before sending it to the developer. |
| Developer-ready report | The approved brief includes confirmed requirements, open questions, a client-readable summary and acceptance checks. |
| PDF export | Clients and developers can download the approved brief for offline reference. |
| Project deletion | Developers can permanently remove a project after confirmation. Its invitation link becomes invalid. |
| Local fallback | The application uses project-specific local guidance when Gemini is unavailable or returns an unusable response. |
| Interactive demo | A login-free developer demo includes sample projects and supports the complete workflow in the same browser. |

## How it works

```mermaid
flowchart TD
    A[Developer creates a project] --> B[Copy and share invitation]
    B --> C[Client describes website]
    C --> D[Analyze existing requirements]
    D --> E[Ask a relevant clarification question]
    E --> F[Client selects or writes an answer]
    F --> G{Conflicting requirements?}
    G -->|Yes| H[Resolve the conflict]
    H --> I[Record decision and update checklist]
    G -->|No| I
    I --> J{Further clarification needed?}
    J -->|Yes| E
    J -->|No| K[Review brief and add missing business details]
    K --> L[Client approves brief]
    L --> M[Developer receives approved brief]
    M --> N[Review and export PDF]
```

### Requirements classification

- **Missing Information** contains details required for the project that have yet to be supplied.
- **Unclear Requirements** contains ambiguous statements, uncertain replies and decisions that require clarification or conflict resolution.
- **Confirmed Requirements** contains clear statements supplied in the description and answers explicitly confirmed by the client.

The checklist updates throughout the conversation. Clients can select an item to revisit its question. Any outstanding questions are included in the approved brief so the developer knows which decisions still require discussion.

### Example clarification

For a bakery website, BriefReady might ask the following questions.

1. How should customers order cakes?
2. What information should the order message contain?
3. What happens if two customers request the last cake?
4. How and when should customers pay?

Suppose the client chooses WhatsApp, specifies the cake name and size, and confirms that staff check availability before accepting payment at pickup.

An example acceptance check in the brief would be to select a large chocolate cake and verify that the WhatsApp draft contains the selected cake and size. The website must leave the order unconfirmed until staff check availability.

This workflow makes business decisions explicit and gives the developer observable behavior to implement and test. The same approach also supports projects such as appointment booking websites, membership portals, portfolios and service businesses.

## Technology stack

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Frontend | HTML5, CSS3 and vanilla JavaScript | Landing page, developer dashboard, client conversation, checklist and review interface. |
| Visual experience | WebGL, CSS animations and JavaScript | Interactive hero, staggered reveals, responsive layout and feedback. |
| Backend | Node.js HTTP server | REST endpoints, authentication, project management and Gemini integration. |
| Artificial intelligence | Google Gemini API | Context-aware clarification plans, follow-up questions and alternative answers with trade-offs. |
| Decision logic | JavaScript | Validation, ambiguity detection, conflicts, dependent revisions and requirements classification. |
| Local database | SQLite via Node.js built-in SQLite module | Developer accounts, sessions, projects, invitations and approved briefs. |
| PDF generation | JavaScript | Build downloadable PDF reports from approved project decisions. |
| Testing | Node.js built-in test runner | Automated logic, report, AI integration and HTTP workflow tests. |

The public website is hosted on Vercel using serverless Node.js functions and persistent Neon PostgreSQL storage. The repository also provides a standalone Node.js and SQLite implementation for local development.

## Project structure

```text
BriefReady/
├── home.html                  # Landing page
├── developer.html             # Developer workspace
├── index.html                 # Client clarification workspace
├── style.css                  # Responsive design and animations
├── hero.js                    # Interactive WebGL hero
├── brief-review.html / brief-review.js  # Public draft editor and clipboard actions
├── draft.js                   # Evidence classification and plain-text brief formatting
├── motion.js                  # UI motion and interaction effects
├── developer.js               # Developer dashboard and project actions
├── app.js                     # Client conversation, checklist and approval
├── decisions.js               # Requirements and conflict-resolution logic
├── suggestions.js             # Gemini requests and response validation
├── projects.js                # Authentication, project API and SQLite
├── demo.js                    # Browser-local demonstration projects
├── report.js                  # Brief summary and acceptance checks
├── pdf.js                     # PDF generation and download
├── server.js                  # Node.js web server and API routing
├── storage.js                 # SQLite and PostgreSQL storage
├── request.js                 # JSON request parsing
├── api/handler.js             # Vercel serverless API entry point
├── build.mjs                  # Copy public assets for deployment
├── vercel.json                # Vercel build and route configuration
├── test/
│   └── briefready.test.js      # Automated test suite
├── .env.example                # Environment configuration template
├── .gitignore
├── package.json
└── README.md
```

## Live website

Visit the [BriefReady live website](https://brief-ready-six-chi.vercel.app).

### Review a brief without signing in

Open [Brief review](https://brief-ready-six-chi.vercel.app/brief-review), paste your own request or select **Use example**, then select **Generate draft brief**. Edit the result, mark a deliverable and use **Copy brief** to take the current version with you. Standalone drafts live in the current tab.

### Try the demo

1. Open the [developer demo dashboard](https://brief-ready-six-chi.vercel.app/developer?demo=1).
2. Select a pending sample project or create a new project.
3. Open the client invitation in the same browser.
4. Enter a website description and answer the tailored questions.
5. Review the requirements, enter any remaining business information and approve the brief.
6. Return to the developer dashboard and refresh to view the approved brief, then export the PDF.

Demo projects are stored in that browser and can be reset independently of real developer accounts.

For a project shared across devices, use the regular developer workspace, create a project and share the invitation link it generates.

## How to run the project locally

### Prerequisites

- Node.js 22.13 or later
- npm (bundled with Node.js)
- Git
- A Gemini API key if you want to enable AI-powered questions and suggestions

The frontend uses vanilla JavaScript. Install the repository dependencies before running or deploying the project.

### 1. Clone the repository

```bash
git clone https://github.com/Chenthil-Hari/BriefReady.git
cd BriefReady
npm ci
```

### 2. Configure Gemini (optional)

Create a local environment file from the included template.

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

**Linux or macOS**

```bash
cp .env.example .env
```

Open the newly created `.env` file and configure the following values.

```dotenv
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
PORT=3000
```

Replace the placeholder with a valid Gemini API key and keep the file private. The key is used by the server. If no key is configured, local clarification guidance remains available.

### 3. Start the server

```bash
npm start
```

The server starts at [http://localhost:3000](http://localhost:3000).

| Page | Local URL |
| --- | --- |
| Brief review | http://localhost:3000/brief-review |
| Homepage | http://localhost:3000 |
| Developer sign-in | http://localhost:3000/developer |
| Demo dashboard | http://localhost:3000/developer?demo=1 |

SQLite creates the local database automatically when the server starts.

### 4. Run the test suite

```bash
npm test
```

## Deploy on Vercel

The repository includes a Vercel configuration. For a durable deployment, use a hosted PostgreSQL database such as Neon from the Vercel Marketplace. The local SQLite database stays on your computer, while a new cloud database stores projects created on Vercel.

1. Import the [GitHub repository](https://github.com/Chenthil-Hari/BriefReady) into Vercel and select the main branch. The included configuration uses the Other framework preset, npm run build and dist as its output directory.
2. Connect a PostgreSQL database using Vercel's Storage or Marketplace interface. Ensure the project has a DATABASE_URL or POSTGRES_URL environment variable for the production environment.
3. Add GEMINI_API_KEY and, optionally, GEMINI_MODEL in the project's Environment Variables settings. Keep credentials in the deployment environment.
4. Deploy the project. The backend creates the required tables when it first connects to the database.
5. Open the resulting Vercel URL and test the developer's invitation and client approval flow.

The following command builds the static assets for Vercel.

```bash
npm run build
```

The dist directory contains only public browser assets. The serverless API is implemented in api/handler.js and uses the same project and clarification logic as the local server.

## Validation and testing

The test suite includes automated tests covering the following behaviors.

- Adaptive questions for vague, detailed and complex descriptions.
- Incomplete, uncertain and custom answers.
- Contradictory requirements and conflict resolution.
- Revised decisions and their dependent follow-ups.
- Dynamic requirements classification and business information detection.
- AI response validation, service failure and timeout recovery.
- Brief generation, acceptance checks and PDF validity.
- Developer account isolation, project invitations and database persistence.
- Versioned approvals, project deletion and invalidation of deleted invitations.
- Vercel API routing and parsing of JSON request bodies.

The published website has also been exercised end to end with a test project, including account registration, project creation, copied invitation access without client login, AI clarification, brief submission, developer review, PDF export and project deletion.

These tests validate application behavior. Wider evaluation with independent freelancer–client pairs is planned to assess improvements in scope agreement, preparation time and follow-up effort.

## Data handling

- The unapproved client draft is held in browser memory and clears on refresh. Approved briefs are saved against the project and can be reopened.
- The original project description and prior answers may be sent to Gemini to generate clarifications and additional options. Clients are prompted to leave sensitive information out of their description.
- Additional public business contact details are collected for the developer during the final review.
- Local developer passwords are salted and hashed, and sessions use HTTP-only cookies.
- Invitations use random tokens and project deletion is restricted to the owning developer.
- The local `.env` file, SQLite database and generated deployment artifacts are excluded from Git.

The standalone server listens on localhost. Cross-device invitations require a shared HTTPS deployment, such as the linked public website.

## Proposed Round 3 improvements

1. **Approved-brief change review.** Compare a proposed change with the approved version, see which requirements it affects, and accept or defer it.
2. **Source-linked document import.** Import a text-based PDF and review the page and quotation behind each extracted requirement.
3. **Voice intake.** Clients can dictate their request, correct the transcript and approve the wording before clarification begins.

## Team IdeaMAtch

| Team member | Role |
| --- | --- |
| B.S. Chenthil Hari | Frontend development and UI/UX |
| P.B. Subramaniam | Backend development and AI integration |

Built for the IdeaMAtch project challenge in the domain of artificial intelligence and natural language processing.
