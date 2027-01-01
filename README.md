# Quiz Platform

Quiz Platform is an end-to-end learning platform for students, teachers, and education teams. It brings curriculum design, interactive lessons, quizzes and exams, live classrooms, social learning, competitions, rewards, and progress intelligence into one application.

[Try the Quiz Platform live demo](https://quiz-platform-mt.vercel.app/demo)

Learners can move through structured learning roads, practise independently, join a teacher-led class, compete in live or asynchronous challenges, and understand what to improve next. Teachers can run classes from curriculum planning through delivery and homework review. Administrators can manage the people, content, access, engagement systems, and analytics that support the whole platform.

## Platform at a glance

| Audience | What Quiz Platform provides |
| --- | --- |
| Learners | Learning roads, quizzes, exams, question pools, live sessions, daily challenges, tournaments, versus games, results, AI help, rewards, profiles, and progress tracking |
| Teachers | A teaching command center, class and curriculum management, interactive presentation boards, homework workflows, live quiz hosting, AI teaching tools, and class analytics |
| Administrators | User and role management, quiz and road authoring, presentations, badges, daily challenges, tournaments, reviews, track access, cohort analytics, question diagnostics, and proctoring oversight |
| Learning communities | Classes, invitations, announcements, class chat, direct social features, leaderboards, shared challenges, notifications, and public profiles |

The platform is organized around a continuous learning loop:

```text
Create content -> Teach or practise -> Assess -> Review results
       ^                                      |
       |-------- Progress, insight, rewards <-|
```

## What is in the platform

### Structured learning

- Learning roads and skill tracks made of modules, lessons, prerequisites, resources, quizzes, projects, milestones, and exams.
- Granular progress at track, module, and submodule level.
- Track access requests and administrator-managed unlocks.
- Class curricula that connect a teacher, a learner group, a learning road, lesson sessions, presentations, and homework.
- Quiz collections that organize the question bank by subject.
- Importable road, quiz, presentation, tournament, and badge data for repeatable content creation. Ready-made JSON examples live in [`client/public/samples`](client/public/samples).

### Quizzes, exams, and coding assessment

- Timed or untimed quizzes with passing scores, rewards, shuffled questions, and shuffled answers.
- Regular quizzes, formal exams, and question pools that deliver non-repeating batches across attempts.
- Multiple-choice, short-text, code-output, ordering, matching, compiler, and Blockly-style questions.
- Images, audio, video, code snippets, mathematical notation, explanations, and immediate-review mode.
- Remote code execution through a Judge0-compatible service, including visible and hidden test cases.
- Attempt history, detailed answers, staff review queues, feedback, result email, and PDF/CSV export in supported views.
- Exam controls for fullscreen, clipboard restrictions, tab-switch limits, and integrity telemetry.

### Teacher workspace and classroom delivery

- A teacher command center for classes, sessions, tracks, quiz banks, presentations, analytics, and AI tools.
- Invite-code class enrollment, membership management, announcements, pinned updates, and class chat.
- Curriculum sessions with completion state, assigned quizzes, homework status, reminders, and learner progress.
- Interactive motion presentations that can be uploaded, converted, assigned to modules, presented live, and exported.
- A live arena where a host creates a room and learners join by PIN or link; the host controls question flow, reveals answers, and advances rounds.
- Practice bots and synchronized room state for classroom demonstrations and rehearsal.
- Teacher-facing attempt logs, class performance, learner risk signals, and AI-assisted question creation from lesson material.

### AI-assisted learning and authoring

When a Groq API key is configured, Quiz Platform adds AI workflows across the platform:

- Generate quizzes from uploaded or pasted learning material.
- Refine existing quiz, road, tournament, badge-tree, and presentation JSON in the AI JSON Studio.
- Create questions from presentation slides and publish them to a class.
- Produce teacher-toolkit outputs from lesson notes.
- Give contextual coaching hints without exposing the answer directly.
- Power the learner's study-buddy chat and supported mistake analysis.
- Translate supported question content while preserving technical material.
- Generate daily coding challenges and evaluate supported answers.

AI is optional. Core accounts, content, classes, quizzes, results, and progress continue to use the platform API and database without it.

### Motivation, games, and community

- XP, levels, coins, login and challenge streaks, badges, badge trees, and milestone rewards.
- Daily learning and coding challenges with calendar-based progress.
- A reward shop, inventory, supported power-ups, and customizable learner avatars.
- Global, track, tournament, and class leaderboards.
- Scheduled tournaments with invitations, join requests, live participation, delayed result reveal, review, and history.
- Shareable asynchronous challenges and real-time head-to-head quiz games.
- Arcade activities that can award capped platform XP.
- Friends, learner search, public profiles, direct chat, class communities, and notifications.
- A customizable study buddy, interface themes, and navigation preferences.

### Analytics, review, and administration

- Platform summaries for users, quizzes, attempts, scores, pass rates, and activity.
- Learner analytics with trends, weak areas, recent performance, and supported AI mistake analysis.
- Teacher class analytics, homework completion, activity logs, and individual learner progress.
- Cohort intelligence and at-risk learner signals.
- Question-level error diagnostics to find difficult or misleading items.
- Live and historical proctoring views with focus, tab, clipboard, fullscreen, rapid-answer, and timing signals.
- Manual review queues for answers that need administrator judgment.
- Central management for users, roles, classes, roads, quizzes, presentations, badges, daily challenges, tournaments, reviews, and access requests.
- Support-ticket, newsletter, notification, and transactional-email services.

### Product experience

- Responsive layouts for desktop and mobile.
- English and Arabic interface support across the main platform flows, including right-to-left presentation where supported.
- Keyboard-aware quiz interactions and accessible labels in supported screens.
- Installable Progressive Web App behavior, update prompts, and supported offline/local state handling.
- Google sign-in in addition to email/password authentication and email verification.
- Public browsing for selected quizzes, tracks, leaderboards, tournaments, live rooms, badge trees, and profiles; protected actions still require an account.
- Demo entry points for exploring supported roles without a normal registration flow.

## Main application areas

| Area | Route | Access |
| --- | --- | --- |
| Dashboard and quiz browser | `/`, `/dashboard`, `/quizzes` | Public browsing; sign-in to take quizzes |
| Authentication and demo | `/login`, `/register`, `/forgot-password`, `/demo` | Public |
| Learning roads | `/tracks` | Public browsing; account-based progress |
| Quiz session and results | `/quiz/:quizId`, `/results` | Signed in |
| Leaderboards and badge trees | `/leaderboard`, `/badge-tree/:treeId` | Public |
| Tournaments | `/tournaments`, `/t/:tournamentId` | Public browsing; account-based participation |
| Live arena | `/live-arena`, `/classroom` | Public lobby; room actions depend on session state |
| Daily challenge and shop | `/daily`, `/shop` | Signed in |
| Social hub and classes | `/social`, `/classes` | Signed in |
| Profile | `/profile`, `/profile/:userId` | Private own profile; public user profile route |
| Learner analytics | `/analytics` | Signed in |
| Versus game | `/game/vs` | Signed in |
| Administration | `/admin` | Administrator |
| AI JSON Studio | `/json-studio` | Staff |
| Attempt integrity review | `/attempts/:attemptId/inspect` | Authorized signed-in user |

Availability inside a page can depend on the user's role, class membership, track access, or the optional services configured for the deployment.

## How the system fits together

```text
React + TypeScript client
  |-- REST requests -----------------> Express API ---------> MongoDB
  |-- Socket.IO events --------------> Persistent server
  |-- Google OAuth ------------------> Google identity
  |-- AI authoring and coaching -----> Groq (optional)
  |-- Compiler submissions ----------> Judge0-compatible API (optional)
  `-- Email workflows ---------------> SMTP or Gmail (optional)
```

- The Vite client owns the routed learner, teacher, and administrator experiences.
- The Express application owns authentication, authorization, content, progress, attempts, classes, analytics, engagement, AI orchestration, and real-time events.
- MongoDB stores platform users, quizzes, attempts, learning roads, progress, classes, presentations, challenges, tournaments, rewards, and operational records.
- Socket.IO synchronizes chat, live classrooms, presence, versus games, notifications, and live presentations when the app runs on a persistent server.
- `api/index.js` exposes the Express application to serverless deployments. Real-time features should point to a persistent WebSocket-capable server.

## Technology

| Layer | Main technologies |
| --- | --- |
| Web client | React 19, TypeScript, Vite, React Router, Tailwind CSS 4 |
| API | Node.js 20+, Express 5 |
| Database | MongoDB, Mongoose |
| Real-time | Socket.IO |
| Authentication | JWT, bcrypt, optional Google OAuth |
| AI | Groq SDK |
| Coding | Monaco Editor, Blockly-style questions, Judge0-compatible execution |
| PWA and export | Workbox, `vite-plugin-pwa`, jsPDF, CSV export |
| Security and operations | Helmet, CORS, rate limiting, request sanitization, compression, Zod validation |

## Repository layout

```text
.
├── api/                         # Serverless API entry point
├── client/
│   ├── public/samples/          # Import templates and sample platform data
│   └── src/
│       ├── components/          # Learner, teacher, admin, social, game, and shared UI
│       ├── context/             # Auth, data, language, chat, sockets, themes, notifications
│       ├── layouts/             # Shared application shells
│       ├── lib/                 # API, integrations, export, sync, and navigation helpers
│       ├── pages/               # Route-level screens
│       └── types/               # Frontend platform contracts
├── scripts/                     # Database seeds, maintenance, email, and asset utilities
├── server/
│   ├── controllers/             # Domain and request logic
│   ├── middleware/              # Auth, validation, sanitization, and database middleware
│   ├── models/                  # MongoDB/Mongoose schemas
│   ├── routes/                  # REST API routes
│   ├── services/                # Progress, rewards, email, security, and evaluation services
│   └── utils/                   # Shared server utilities
├── Dockerfile                   # Production Node container
└── vercel.json                  # Vite and serverless deployment routing
```

## Getting started

### Requirements

- Node.js 20 or newer and npm.
- MongoDB running locally or a MongoDB Atlas connection.
- Optional credentials for Groq, Google OAuth, Judge0, and email delivery if you want those integrations.

### Install

```bash
git clone <repository-url>
cd "Quiz Platform"
npm install
npm --prefix client install
```

### Configure the environment

Copy [`.env.example`](.env.example) to `.env` in the repository root. The smallest useful local configuration is:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
VITE_API_URL=/api

USE_LOCAL_DB=true
LOCAL_MONGODB_URI=mongodb://127.0.0.1:27017/quiz-platform
MONGODB_URI=mongodb://127.0.0.1:27017/quiz-platform

JWT_SECRET=replace-this-with-a-long-random-development-secret
```

Vite reads the root `VITE_*` values at build time. Never commit `.env`, API keys, production database credentials, or real user data.

### Optional integrations

| Variables | Capability |
| --- | --- |
| `GROQ_API_KEY`, `GROQ_MODEL` | AI Studio, quiz generation, coaching, translation, and supported evaluation |
| `VITE_GOOGLE_CLIENT_ID` | Google sign-in |
| `JUDGE0_API_KEY`, `JUDGE0_API_URL`, `JUDGE0_API_HOST` | Compiler questions and coding challenges |
| `VITE_SOCKET_URL`, `VITE_SOCKET_PATH`, `VITE_ENABLE_SOCKET` | Real-time server configuration |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` or `SMTP_*` | Verification, reset, support, result, and notification emails |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Optional client-side Supabase integration |
| `BACKEND_URL` | Serverless proxy target for a decoupled persistent backend |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Initial administrator seed account |

See [`.env.example`](.env.example) for the complete template and deployment notes.

### Run locally

Start the API and Vite client together:

```bash
npm run dev
```

Then open <http://localhost:5173>. The API listens on <http://localhost:5000> by default, and Vite proxies `/api` requests to it.

To run each process separately:

```bash
npm run server
npm run client
```

### Seed development data

Configure the database first, then choose the seed that matches your goal:

```bash
npm run seed:local   # local development dataset
npm run seed         # standard database seed
npm run seed:admin   # administrator from ADMIN_EMAIL and ADMIN_PASSWORD
```

Seed and database-copy scripts change database contents. Read the relevant script before running it against a shared or production database.

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the API and client in development |
| `npm run server` | Run the API with Node watch mode |
| `npm run client` | Run the Vite client |
| `npm start` | Run the production Node server |
| `npm run build` | Type-check and build the client |
| `npm run lint` | Lint the repository |
| `npm --prefix client run lint` | Lint the client package directly |
| `npm run preview` | Preview the production client build |
| `npm run build:analyze` | Build with the bundle analyzer enabled |
| `npm run email:test` | Test the configured email transport |

The GitHub Actions workflow installs both dependency sets, runs the root and client lint commands, and performs a type-checked Vite build.

## Deployment

The repository supports two production shapes:

1. **Persistent Node deployment** — build the client and run `server/index.js`. This is the complete deployment shape for REST APIs and Socket.IO features. The included `Dockerfile` follows this model.
2. **Vercel client and serverless API** — `vercel.json` builds `client/dist` and sends `/api/*` traffic to `api/index.js`. If live sockets are required, configure `VITE_SOCKET_URL` to a persistent backend; serverless functions do not provide the long-lived connection model used by the live platform features.

For either shape, configure the production MongoDB URI, a strong `JWT_SECRET`, allowed client origin, frontend API URL, and only the optional integration credentials you intend to enable. Keep environment secrets on the hosting platform rather than in the repository.

## Contributing

1. Create a focused branch.
2. Install both the root and client dependencies.
3. Use a development database and keep secrets out of source control.
4. Keep client contracts, API validation, database models, and role checks aligned when changing a platform feature.
5. Run `npm run lint`, `npm --prefix client run lint`, and `npm run build` before opening a pull request.

When adding a new capability, update this README if it changes a user role, major workflow, integration, route, setup step, or deployment requirement.
