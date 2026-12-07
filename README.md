# BuyFacts Platform & Cubicon Executive Analytics

## 1. Overview
BuyFacts is an enterprise B2B research methodology and survey technology platform. This Next.js application hosts the primary public web application, customer registration pipelines, transactional email workflows, research tool embedding, and the **Cubicon Executive Intelligence & Referral Analytics Dashboard**.

---

## 2. Architecture Overview

### Tech Stack
- **Frontend Framework**: Next.js 16 (App Router), React 19, TypeScript
- **Styling**: CSS Modules, responsive design, dark-mode glassmorphic cyber theme
- **Database & ORM**: SQLite (`prisma/dev.db`), Prisma ORM v7 with `@prisma/adapter-better-sqlite3`
- **3D Graphics & Visuals**: Three.js (`three`), Canvas-Confetti (`canvas-confetti`)
- **Email Delivery**: Resend API (`lib/resend.ts`)
- **Testing Engine**: Node.js Test Runner (`node:test`, `node:assert/strict`, `tsx`)

### System Data Flow
```
User (Playing 3D Cubicon) ---> /api/cubicon-data (CubiconAttempt & CubiconSession)
User (Registration)       ---> /api/cubicon-registration (CubiconRegistration)
User (Sending Invites)    ---> /api/cubicon-share (CubiconShare + Resend Dispatch)
User (Feedback Review)    ---> /api/cubicon-feedback (FeedbackSubmission)
                                      |
                                      v
                             Prisma SQLite Database (dev.db)
                                      |
                                      v
                             /api/cubicon-analytics
                                      |
                                      v
                     Executive Analytics Dashboard (/cubicon/analytics)
```

---

## 3. Executive Analytics & Decision-Making Features

The Executive Dashboard at `/cubicon/analytics` (and `/admin/cubicon-analytics`) provides company leadership with actionable business intelligence:

### Core Decision-Making Metrics
1. **People & Participant Tracking**:
   - Unique individuals trying Cubicon across direct visits, registrations, and referrals.
   - Live completion status (`Completed`, `In Progress`, `Registered`).
   - Session drill-down modal displaying individual task telemetry, start/submit timestamps, and click counts.
2. **Referral & Viral Sharing Intelligence**:
   - Ledger of all invitations sent with sender name/email and recipient name/email.
   - Real-time conversion matching (`Verified & Completed`, `Attempted Puzzle`, `Pending Invite`).
   - Advocate Champions Leaderboard ranking top referrers by conversion count and rate.
   - Viral multiplier ($K$-factor) tracking viral growth velocity.
3. **4-Stage Verification Progression Funnel**:
   - Task-by-task drop-off analysis (Task 1 to Task 4).
   - Average duration (seconds) and click volume per puzzle face.
   - Bot vs. human behavioral discrimination indicators.
4. **Hardware & Operating System Intelligence**:
   - OS distribution (Windows, macOS, iOS, Android, Linux).
5. **Customer Feedback & Sentiment**:
   - Star rating distribution (1 to 5 stars) and feedback commentary stream.
6. **Data Export & Executive Controls**:
   - Dynamic date filtering (`All Time`, `Last 30 Days`, `Last 7 Days`, `Today`).
   - Search filtering by email, name, company, or advocate.
   - One-click CSV and JSON data export for BI systems (PowerBI, Excel, Tableau).
   - Configurable auto-refresh intervals (15s, 30s, 60s).

---

## 4. API Reference

### Analytics Endpoints

#### `GET /api/cubicon-analytics`
Retrieves consolidated analytics dataset.
- **Query Parameters**:
  - `range`: Optional date filter (`all`, `30d`, `7d`, `today`). Default is `all`.
- **Response Structure**:
  - `overview`: Total testers, registrations, sessions, attempts, completions, completion rate, shares sent, conversion rate, viral multiplier, average duration, average rating.
  - `participants`: List of consolidated participant profiles with session history.
  - `referrals`: List of shares, top advocates ranking, and conversion ledger.
  - `funnel`: Step-by-step funnel stats (attempts, passed count, pass rate, avg clicks, avg time).
  - `devices`: OS counts breakdown.
  - `feedback`: All submitted user reviews and ratings.
  - `trends`: Daily 14-day time series data for trend visualization.

#### `POST /api/cubicon-share`
Processes and records an invitation sent by a user.
- **Request Body**:
  ```json
  {
    "senderName": "Jane Doe",
    "senderEmail": "jane@example.com",
    "receiverName": "John Smith",
    "receiverEmail": "john@example.com",
    "sharePlatform": "email",
    "shareUrl": "https://buyfacts.com/cubicon"
  }
  ```
- **Response**: `{ success: true, share: { id, ... }, emailResult: { ... } }`

#### `GET /api/cubicon-share`
Returns all recorded share invitations.

#### `POST /api/contact`
Receives and records contact inquiries. Requires completion of human verification via the Cubicon spatial puzzle engine.
- **Request Body**:
  ```json
  {
    "name": "Sarah Connor",
    "email": "sarah@example.com",
    "company": "Cyberdyne Systems",
    "interest": "General Inquiry",
    "message": "Interested in primary research services.",
    "isEighteen": true,
    "verificationSessionId": "sess_1788500000000_abc123"
  }
  ```
- **Validation**:
  - Requires `verificationSessionId` belonging to the `contact_form` sequence.
  - Verification pass threshold must meet or exceed 60% (0.60).
  - Enforces one-time token consumption to prevent automated replay attacks.
- **Response**: `{ success: true, message: "Inquiry saved successfully.", id: "uuid" }`

#### `GET /api/cubicon-data`
Retrieves sequence metadata and ordered tasks for the 3D Cubicon solver.
- **Query Parameters**:
  - `sequenceId` or `sequence` (slug): Target sequence identifier (e.g. `default`, `contact_form`). When omitted on launch, randomly selects an active sequence from the `CubiconSequence` pool (`isActive: true`).

#### `GET /api/cubicon/puzzle-images`
Discovers and lists all puzzle artwork images hosted on the BuyFacts CDN (`https://s3.buyfacts.com/buyfacts-public-assets/cubicon/Puzzle/`).
- **Query Parameters**:
  - `q`: Optional case-insensitive text search filtering by image name or filename.
  - `format`: Optional format filter (`all`, `webp`, `png`). Defaults to `all`.
- **Response Structure**:
  - `success`: Boolean indicator.
  - `count`: Total number of matching puzzle images.
  - `images`: Array of puzzle objects containing:
    - `id`: Unique asset identifier.
    - `name`: Clean human-readable artwork title.
    - `fileName`: Storage filename.
    - `objectKey`: S3 bucket object key prefix.
    - `publicUrl`: Full CDN URL for direct embedding in textures and img elements.
    - `format`: File extension (`webp`, `png`).
    - `size`: Asset file size in bytes.
- **Usage**: Powers the horizontal side-scrolling thumbnail gallery in the Visual Coordinate Picker (`CubiconCoordinatePicker`), enabling administrators to assign CDN puzzle images to specific Cubicon screen faces and record corresponding 3D target coordinates.

#### `POST /api/cubicon-data`
Handles session initialization, random sequence assignment, spatial click attempt evaluations, state integrity, and Section 7.4 4-puzzle bonus scoring rules.
- **Session Initialization (`task: "init"`) & Random Sequence Selection**:
  - Automatically initializes or resets the session at `taskIndex: 0`.
  - When no explicit `sequenceId` or `sequence` slug is provided, randomly selects an active sequence (`isActive: true`) via `selectRandomActiveSequence()` and binds the `sequenceId` to `CubiconSession` for the duration of the session.
  - Immediately serves Task 1 (the first puzzle in the selected sequence) with `ofTasks: 3`, `isFinal: false`, active rotation, task heading, description, and image URL.
- **Section 7.4 Deterministic Scoring Paths & Bonus Puzzle Architecture**:
  - Each sequence contains up to 4 puzzles: 3 standard puzzles (`taskIndex: 0..2`) and 1 optional 4th **Bonus Puzzle** (`taskIndex: 3`).
  - **Path 1 (3/3 Pass)**: Three correct out of three -> Immediate Pass after Task 3 (`completed: true, passed: true, isFinal: true, fireworks: true`).
  - **Path 2 (2/3 Bonus Puzzle Unlock)**: Failing 1 out of the first 3 puzzles (scoring 2/3) unlocks the 4th **Bonus Puzzle** (`task: 4, ofTasks: 4, isFinal: true, completed: false`).
    - **Path 2a (3/4 Pass)**: Answering the 4th Bonus Puzzle correctly -> Pass (`completed: true, passed: true, isFinal: true, fireworks: true`).
    - **Path 2b (2/4 Fail)**: Answering the 4th Bonus Puzzle incorrectly -> Fail (`completed: true, passed: false, isFinal: true, fireworks: false`).
  - **Path 3 (Early/Standard Fail)**: Two incorrect among the first two (`0/2`) or first three (`1/3` or `0/3`) -> Immediate Fail (`completed: true, passed: false, isFinal: true`).
  - **Path 4 (Retry)**: Unlimited retries via `{ action: "retry" }`, clearing prior session attempts and resetting session state cleanly back to Task 1.
- **Two-Tier `isFinal` State Separation**:
  - **Static Database Level (`CubiconTask.isFinal`)**: `isFinal = false` on Tasks 1, 2, and 3; `isFinal = true` only on the sequence ceiling (Task 4 in a 4-task sequence, or the last task if a sequence has fewer than 4 tasks).
  - **Dynamic Runtime API Level (`response.isFinal` & `ofTasks`)**:
    - Tasks 1, 2, and 3 emit `isFinal: false, ofTasks: 3` while the 4th Bonus Puzzle remains available.
    - When the 4th Bonus Puzzle is triggered (after 2/3), the API emits `isFinal: true, completed: false, task: 4, ofTasks: 4`.
    - Terminal completion payloads (3/3 pass, 3/4 pass, 0/2 fail, 1/3 fail, 2/4 fail) emit `isFinal: true, completed: true`.
- **Integrity & Security Controls**:
  - **Terminal State Lockdown**: Prevents browser back, page refresh, or re-submissions from mutating completed pass or fail outcomes.
  - **Idempotency Guard**: Duplicate clicks on already evaluated tasks return active state without double-counting or skipping tasks.
  - **Privacy Masking**: Internal diagnostic failure stages (e.g. `early_two_incorrect_at_task_2`) are recorded in the database for auditing and strictly omitted from public client JSON payloads.
- **Sequence Completion Messaging**:
  - **Pass (Success)**:
    - `heading`: `"Congratulations! You are human."`
    - `description`: `"Next we offer you a number of choices below. Please make a selection and we thank you for considering Cubicon and BuyFacts."`
    - `fireworks`: `true`
  - **Fail (Rejection / Survey-Capacity)**:
    - `heading`: `"Thank you for participating"`
    - `description`: `"Sorry our survey has exceeded the number of desired respondents. We hope to see you again when we reach out again. Please select from the choices below."`
    - `fireworks`: `false`

#### `POST /api/contact`
Receives general contact inquiries and places them into an email verification hold queue.
- **Validation**: Enforces Name, Email, Message, and Age Certification (18+) via `ContactInquirySchema`. Submissions are placed into a 24-hour verification hold queue.
- **Anti-Abuse**: Protected by sliding-window IP rate limiting (5 req / 10 min) and hidden honeypot check (`hp_website`).
- **Hold Pipeline**: Generates a 24-hour verification token in `email_verifications` table and dispatches verification link. Submission is held until verified.

#### `GET /api/verify-email`
Validates inquiry verification tokens and releases held submissions.
- **Parameters**: `token` (query string).
- **Execution Flow**:
  - Verifies token validity and checks that token has not expired (> 24 hours).
  - Marks `verifiedAt` timestamp.
  - Releases held inquiry into SQLite `ContactInquiry` or `CubiconRegistration`.
  - Dispatches verified inquiry to internal staff mailbox (`inquiry@buyfacts.com`).
  - Renders confirmation page stating: *"Your message has been sent. You will hear back within 48 hours."*
- **Administrative Checks**: `?action=check-reminders` sends automated 12-hour reminder emails for pending inquiries halfway through their 24-hour expiration window.

#### `POST /api/verify-email`
Resends an active 24-hour email verification link.
- **Body**: `{ "email": "user@example.com" }` or `{ "token": "previous-token" }`.
- **Rate Limit**: 3 resends per 15 minutes per IP address.

#### `POST /api/cubicon-registration`
Handles Cubicon Founding Client Program applications (Section 8).
- **Human Anti-Bot Verification via Cubicon**:
  - Requires valid `verificationSessionId` belonging to the `contact_form` sequence.
  - Enforces pass threshold of 60% (0.60) across puzzle tasks before registration is accepted.
  - Enforces one-time token consumption to prevent automated replay attacks.
  - Interactive full-screen modal overlay triggers upon clicking "Complete Puzzle to Register", automatically submitting upon successful puzzle completion.
- **Form Simplification**:
  - The previous "Urgency" select dropdown in Step 2 has been removed from the user interface. Backend schemas default `urgency` to "Medium" for clean backward compatibility.
- **Business Email Blacklist**: Free public webmail domains (e.g. `gmail.com`, `yahoo.com`, `hotmail.com`, `proton.me`) are strictly blocked. Requires legitimate business domain.
- **US-Based Confirmation**: Requires explicit confirmation that the organization is US based (`isUsBased: true`).
- **24-Hour Verification Hold Pipeline**:
  - Submissions are initially placed in a pending verification state (`email_verifications` table with `type: "founding_client"`).
  - No database registration record or client confirmation emails are sent prematurely.
  - A tailored email verification request is dispatched to the user's business email with a 24-hour token.
  - Upon clicking the verification link (`/api/verify-email?token=...`), the registration is committed to `cubicon_registrations` and a personalized confirmation email is dispatched.
  - Confirmation emails greet the registrant by name and detail their founding privileges (wholesale lock, $100 taste-test trial, priority roadmap access) while omitting raw technical registration metrics.

#### `POST /api/cubicon-feedback`
Records non-anonymous user feedback and star rating (Section 9.4).
- **Validation**: Requires Name, valid Email, and Comment via `FeedbackSchema`.
- **Anti-Abuse**: Rate limited (10 submissions / 10 min) with honeypot validation.

#### `GET /api/cubicon-feedback`
Returns feedback submissions. Supports `?export=csv` for executive CSV download.

#### `DELETE /api/cubicon-feedback`
Executes data retention policy. Call with `?purge=30d` to remove feedback records older than 30 days.

---

### Cubicon Panel System & Client Identification Architecture

The Cubicon Panel infrastructure enables founding clients who complete the \$100 fee to integrate Cubicon as an external human-verification gate within their survey pipelines.

#### 1. Client ID Issuance (`POST /api/payments/capture-venmo-order`)
- **Trigger**: Upon successful capture of the \$100 founding client payment.
- **Client ID Generation**: Issues a unique, cryptographically random identifier in `BF-XXXXXXXX` format (8 uppercase alphanumeric characters).
- **Persistence**: Creates or updates a `FoundingClient` record in PostgreSQL with `paymentStatus = "paid"`, `isActive = true`, and links it to `CubiconRegistration`.
- **Onboarding Delivery**: Automatically dispatches a dedicated onboarding email (`sendClientOnboardingEmail`) detailing the client's `clientId`, integration URL structure, parameter definitions, and callback signature verification guidelines.

#### 2. Panel Entry Gateway & Validation (`GET /api/cubicon-panel/validate`)
When respondents arrive at `/cubicon`, the application inspects the query string:
- **Trial Mode vs Panel Mode**:
  - **Trial Users**: If neither `clientId` nor `respondentId` are present in the URL, the user is treated as a trial explorer. They can play the 3D puzzle freely without submitting IDs.
  - **Panel Respondents**: If `clientId` or `respondentId` is present, both are strictly required alongside a `callbackUrl`.
- **Rejection Conditions**: A respondent is rejected and presented with an Access Rejected screen if:
  - Either `clientId` or `respondentId` is missing.
  - `callbackUrl` is missing or not a valid HTTP/HTTPS URL.
  - `clientId` format does not match `BF-XXXXXXXX`.
  - `respondentId` does not match the 8-digit numeric requirement.
  - The client record does not exist, is not marked `isActive: true`, or `paymentStatus !== "paid"`.
  - The client has configured `allowedCallbackDomains` and the `callbackUrl` domain does not match the approved list.
- **Auto-Launch**: When credentials pass validation, the Cubicon 3D solver launches immediately in fullscreen mode without presenting the client registration form.

#### 3. Panel Completion & Cryptographic Redirect (`POST /api/cubicon-panel/complete`)
Once the respondent finishes the puzzle tasks:
- **Evaluation**: The backend evaluates task attempts against sequence threshold and calculates a definitive `pass` or `fail` result.
- **Session Tagging**: Stamps the `CubiconSession` with `sessionMode = "panel"`, `clientId`, `respondentId`, and `previousResult = "panel_pass"` or `"panel_fail"`.
- **HMAC-SHA256 Signing**: Computes an HMAC signature over `${respondentId}|${result}|${timestamp}` using `PANEL_HMAC_SECRET` to prevent tampering or spoofing by respondents seeking rewards.
- **Redirect Construction**: Redirects the respondent's browser to the client's `callbackUrl` with appended query parameters:
  ```
  {callbackUrl}?respondentId={8_DIGIT_ID}&result=pass|fail&ts={UNIX_TIMESTAMP}&sig={HMAC_SIGNATURE}
  ```
- **Verification Utility**: Clients can verify the authenticity of incoming results using `verifyPanelResult` or standard HMAC-SHA256 libraries on their own server.

---

### User Feedback Feature & Post-Puzzle Completion Actions

#### `/feedback` (Frontend Route)
A dedicated, responsive feedback submission page with dark-mode glassmorphic styling:
- **Star Rating Selector**: Interactive 1 to 5 star rating picker with hover effects and descriptive sentiment labels.
- **Non-Anonymous Identification**: Collects Full Name (`name`) and verified email (`email`) per `FeedbackSchema` requirements.
- **Commentary**: Text area for user suggestions, experiences, and methodology feedback (3 to 3,000 characters).
- **URL Parameter Support**: Supports pre-filling from external links or solver sessions via query parameters:
  - `?sessionId=...`: Pre-fills and links the feedback to a specific 3D Cubicon session.
  - `?rating=...`: Pre-selects a star rating (1 to 5).
  - `?name=...`: Pre-fills the user's name.
  - `?email=...`: Pre-fills the user's email.
- **Anti-Bot Honeypot**: Hidden `hp_website` input to block automated bot spam.
- **Post-Submission Actions**: Success card offering immediate navigation back to Home or to launch Cubicon live.

#### Cubicon Post-Puzzle Completion Integration
Upon completing the 3D Cubicon puzzle sequence, users are presented with 5 dedicated action buttons:
1. **Try Again**: Restarts the puzzle sequence for further practice.
2. **Share**: Opens the invitation modal to refer colleagues and research partners.
3. **Feedback**: Dispatches `CUBICON_FEEDBACK` message and smoothly navigates the participant to `/feedback?sessionId=${sessionId}` to leave their review and star rating.
4. **Contact Us**: Dispatches `CUBICON_CONTACT` message and redirects to the contact inquiry section at `/#contact`.
5. **Exit**: Exits the 3D demo and scrolls to the Founding Client privileges section.

Additionally, a quick-access "Feedback" button is available in the 3D solver header controls toolbar at `/cubicon`.

---

## 5. Database Schema

The database schema is standardized on PascalCase table names (matching Prisma model names directly) and camelCase column names across both the SQLite database and Prisma Client models:

- **`EmailVerification`**: Hold queue for pending inquiries awaiting email verification (`id`, `token`, `email`, `type`, `payload`, `expiresAt`, `verifiedAt`, `reminderSentAt`, `createdAt`).
- **`CubiconSequence`**: Puzzle group configuration (`id`, `slug`, `title`, `description`, `passThreshold`, `rotationDirection`, `defaultRotationInterval`, `isActive`, `createdBy`, `createdAt`, `updatedAt`).
- **`CubiconTask`**: Puzzles and 3D faces configuration linked to `sequenceId` (`id`, `sequenceId`, `taskIndex`, `taskNumber`, `heading`, `description`, `screen`, `image`, `rotation`, `rotationInterval`, `questionType`, `correctCoordinates`, `startPoint`, `midPoint`, `endPoint`, `tolerance`, `isFinal`, `createdAt`).
- **`CubiconSession`**: Active user verification sessions linked to `sequenceId` (`id`, `sessionId`, `sequenceId`, `taskIndex`, `userEmail`, `passedPuzzles`, `totalPuzzlesAttempted`, `previousResult`, `createdAt`, `updatedAt`).
- **`CubiconAttempt`**: Granular click telemetry and submit logs linked to `sequenceId` (`id`, `sessionId`, `sequenceId`, `taskIndex`, `userEmail`, `result`, `clicksData`, `startTime`, `submittedAt`).
- **`CubiconRegistration`**: Founding client registration submissions (`id`, `firstName`, `lastName`, `email`, `phone`, `company`, `role`, `interest`, `notes`, `isUsBased`, `status`, `createdAt`, `updatedAt`).
- **`CubiconShare`**: Invitation records (`id`, `senderName`, `senderEmail`, `receiverName`, `receiverEmail`, `sharePlatform`, `shareUrl`, `sessionId`, `status`, `createdAt`).
- **`FeedbackSubmission`**: User star ratings and feedback commentary (`id`, `userId`, `userEmail`, `sessionId`, `feedbackText`, `rating`, `createdAt`).
- **`ResearchLibSurvey`**: Research library narrative survey top-level configuration (`id`, `userId`, `title`, `timeCounter`, `pauseDuration`, `durationInMin`, `combo`, `tasks`, `createdAt`). Configured with the canonical 6-task AI Marketing Directional Measurement survey.
- **`ResearchLibTask`**: Research library individual survey task items linked to `ResearchLibSurvey` (`id`, `surveyId`, `taskIndex`, `heading`, `instruction`, `widget`, `question`, `story`, `blanks`, `isFollowup`, `createdAt`). Intermediate tasks have `isFollowup = 1` (`true`); the final task has `isFollowup = 0` (`false`).
- **`ResearchLibResponse`**: Participant narrative survey responses and choices (`id`, `userId`, `surveyId`, `answers`, `story`, `createdAt`).
- **`ResearchLibTimer`**: Session and pause timer state per user.
- **`ResearchLibElement`**: Interactive UI element positions and state.
- **`ResearchLibAppState`**: Application runtime recording and participant state.

### ResearchLib & Narrative Survey Platform

The embedded Narrative app (`/research-lib` iframe wrapper pointing to `/narrative-app/index.html`) and the standalone repository (`../narrative`) use a unified survey and task architecture:

- **Top-Level Survey Elements**:
  - **Time Direction** (`timeCounter`): `down`, `up`
  - **Pause Duration** (`pauseDuration`): default `3` minutes
  - **Duration** (`durationInMin`): default `30` minutes
  - **Combination Rule** (`combo`): Approved modes include `narWid`, `tradWid`, `narList`, `tradList`

- **Task-Level Elements**:
  - **Heading** & **Instruction**: Task-specific headers and directions
  - **Widget Type** (`widget`): Approved widgets include `triad`, `bar`, `ring`, `barrel`
  - **Question / Story Chunk** (`story` / `question`): Segment of the progressive story containing fill-in-the-blank markers
  - **Blanks & Choices** (`blanks`): JSON array of choices with approved **QuestionType** values:
    `scale`, `multipleChoice`, `checkbox`, `rank`, `singleChoice`, `radio`, `number`, `text`, `ring`, `rate`, `slider`, `triad`
  - **Follow-up Rule** (`isFollowup`): intermediate tasks have `isFollowup = 1` (`true`), while the **final task** has `isFollowup = 0` (`false`) to trigger completion.

The canonical 6-part sequential survey:

1. **Question 1 (Blank a)**: *Organizational Function* - Triad with choices `Marketing`, `Sales`, `Operations`.
2. **Question 2 (Blank b)**: *AI Adoption Rate* - Triad with choices `Slow`, `Moderate`, `Rapid`.
3. **Question 3 (Blank c)**: *AI Momentum* - Triad with choices `Hidden Momentum (Internal Work and Programs)`, `Visible Momentum (With Other Functions/Customers)`, `Network Momentum (In the Market)`.
4. **Question 4 (Blank d)**: *External AI Commitment* - Triad with choices `No Commitment`, `Some Promise`, `Strong Commitment`.
5. **Question 5 (Blank e)**: *Leadership Dialogue* - Triad with choices `Never Spoke`, `Had Spoken`, `Often Spoke`.
6. **Question 6 (Blank f)**: *Primary Success Factor* - Triad with choices `The People`, `The Way They Work`, `Leadership`.

Completion Screen: Directs respondent to directional measurement conclusion with action options for results download (SEND IT), peer comparison (SEND IT), user feedback (ASK ME), and session exit (EXIT).

- **Bundling & Synchronization Script**: `npm run embed-research-lib` builds the standalone app in `../narrative` and bundles output into `public/narrative-app/`.
- **Database Seeding Script**: `npx tsx scripts/seed-research-lib-survey.ts` ensures all three database targets (PostgreSQL, BuyFacts SQLite `prisma/dev.db`, and Standalone `narrative.db`) are seeded synchronously.

### TRIAD Interactive Platform & Sentiment Engine

The embedded TRIAD application (`/triad` iframe viewer pointing to `/triad-app/index.html`) and the standalone repository (`C:\Users\USER\TRIAD`) provide a multi-role educational reflection and sentiment discovery platform:

- **Core Capabilities**:
  - **Role Discovery Portal**: Tailored pathways for Students, Parents, Educators, and Admins (`#/`).
  - **20-Question Assessment**: Authoritative PLES-based Know Your Major assessment bank with discrete corner scoring and barycentric coordinates (`#/triad`).
  - **3-Axis Major Matcher Quick Quiz**: Nuanced trade-off questioning revealing emerging directional patterns (`#/quiz`).
  - **Major Browser & Comparison Dock**: Search, filter, and compare academic and career pathways side-by-side (`#/browse`).
- **Interactive Viewer Controls**: Includes responsive container, route tabs, session reset (`RotateCcw`), external tab launcher (`ExternalLink`), and full-viewport overlay mode (`Maximize2` / `Minimize2` / `Escape`).
- **Bundling & Synchronization Script**: `npm run embed-triad` builds `C:\Users\USER\TRIAD` with normalized relative asset paths and hash routing, then syncs the distribution bundle into `public/triad-app/`.
- **Unified Tool Bundler**: `npm run embed-tools` builds and syncs all four tools (Cubicon, ResearchLib, TRIAD, and Rule of Three) in sequence.

### Rule of Three (R3) Platform & Decision Engine

The embedded Rule of Three application (`/rule-of-three` iframe viewer pointing to `/rule-of-three-app/index.html` or alias `/r3`) and the standalone repository (`C:\Users\USER\R3`) provide an active surveying, push marketing evaluation, and strategic synthesis engine:

- **Core Capabilities**:
  - **Welcome & Framework Introduction**: Overview of decision rules and research orientation (`/welcome`).
  - **Active Survey Execution**: Interactive respondent querying with adaptive feedback (`/activemode`).
  - **Push Marketing Resonance**: Outbound campaign message evaluation and verification (`/push-marketing`).
  - **Social Media Sentiment**: Multi-channel social feed testing and response tracking (`/social-media`).
  - **Top-Level Strategic Summary**: Executive vector synthesis and decision-ready recommendations (`/top-level`).
- **Interactive Viewer Controls**: Includes responsive container, route tabs, session reset (`RotateCcw`), external tab launcher (`ExternalLink`), and full-viewport overlay mode (`Maximize2` / `Minimize2` / `Escape`).
- **Bundling & Synchronization Script**: `npm run embed-r3` builds `C:\Users\USER\R3` with base path `/rule-of-three-app/` and syncs the distribution bundle into `public/rule-of-three-app/`.
- **Sub-Path URL Rewriting**: Catch-all rewrites in `next.config.ts` (`/rule-of-three-app/:path*` -> `/rule-of-three-app/index.html`) enable seamless internal routing with Vite's `BrowserRouter`.

### Sequence & Admin Endpoints
- `GET /api/admin/sequences`: Authenticated endpoint returning all configured sequences with task definitions and usage counts.
- `POST /admin/sequences`: Authenticated endpoint creating a new puzzle group with title, slug, threshold, rotation direction (`left` or `right`), rotation interval, and tasks.
- `GET /api/admin/sequences/:id`: Authenticated endpoint fetching a specific sequence with tasks.
- `PUT /api/admin/sequences/:id`: Authenticated endpoint updating sequence parameters and tasks.
- `DELETE /api/admin/sequences/:id`: Authenticated endpoint deleting a non-default sequence.
- `POST /api/admin/sequences/:id/activate`: Authenticated endpoint activating a sequence as the primary default challenge.

---

## 6. Setup and Development

### Prerequisites
- Node.js v20+ or v22+
- npm v10+

### Installation & Run
```bash
# Install dependencies
npm install

# Push database schema to SQLite
npx prisma db push

# Generate Prisma client
npx prisma generate

# Seed database (replaces existing records to prevent duplicates)
npm run seed

# Start development server
npm run dev
```
Open [http://localhost:3000/cubicon/analytics](http://localhost:3000/cubicon/analytics) in your browser to view the Executive Analytics Dashboard.

### Database Seeding & Replacement Behavior
The standard development seed script (`npm run seed` or `npx tsx prisma/seed.ts`) is designed to replace existing records cleanly rather than appending on top of them. Prior to inserting the canonical admin users, 18 dashboard buttons (9 Products & Services, 9 Research Imperatives), media assets, and 3D Cubicon sequences/tasks (12 tasks across 3 sequences), the script clears prior entries in those tables to avoid duplicate rows or orphaned records.

### Production Seeding (User and DashboardButton Only)
For staging or production environments where destructive table resets and placeholder media/vault assets are not desired, use the non-destructive production seed script:
```bash
npm run seed:prod
# Or directly via tsx:
npx tsx prisma/seed-prod.ts
```
This script executes upsert operations strictly on:
1. **User table**: Upserts the authorized administrator accounts (`rmj@robertjohnson.com` and `ahbideeny@gmail.com`) using `DEFAULT_ADMIN_PASSWORD` or fallback.
2. **DashboardButton table**: Upserts the 18 canonical dashboard buttons (9 Products & Services, 9 Research Imperatives).

It performs no `deleteMany()` calls and does not insert dummy `MediaAsset` or `VaultAsset` records.


### Running Automated Tests
```bash
npm test
```
Runs the automated test suite verifying database models, conversion matching logic, viral coefficient calculations, video preview flow, and funnel step aggregations.

---

## 8. Site Navigation & Dashboard Architecture (Sections 4, 6, 15)

### Standardized Navigation Menu
The navigation header provides exact parity across desktop and mobile devices with 7 primary destinations:
1. `HOME` (`/`)
2. `INNOVATIONS THAT SAVE TIME` (`/products-services`, replaces legacy "Products and Services")
3. `RESEARCH IMPERATIVES` (`/research-imperatives`, replaces legacy "Market Research")
4. `CUBICON` (`/cubicon`, replaces legacy "Bad Bots")
5. `ABOUT` (`/#about`)
6. `WHAT SETS US APART` (`/#what-sets-us-apart`)
7. `CONTACT` (`/#contact`)

All navigation links support dynamic active state indication via `usePathname()`. Mobile navigation links are left-aligned, compact, and match the desktop destinations. Deprecated routes and broken `/services?tab=...` links have been purged.

### What Sets Us Apart Architecture & Dual CDN Video Showcase
Located within the About section (`id="about"`) on the homepage, the "What Sets Us Apart" subsection (`id="what-sets-us-apart"`) delivers high-definition video demonstrations over CDN:
- **Direct Anchor Access**: Directly addressable via `/#what-sets-us-apart` from desktop navigation, mobile drawer, and footer quick links.
- **Dual CDN Video Player Architecture**:
  1. *Video 1 (Early Recognition & Spatial Intelligence)*: Demonstrates early movement detection and real-time telemetry.
  2. *Video 2 (Story-Based Methodology & Return on Effort)*: Illustrates narrative inquiry and participant engagement models.
- **Resilient CDN Delivery**: Utilizes public S3 CDN endpoints with automated browser error fallback (`onError`) to secondary high-availability CDN streams, ensuring uninterrupted presentation.
- **Zero-Emoji Compliance**: Adheres to strict corporate design and zero-emoji standards across all UI layers and metadata.

### Dashboard & Media Player Model
The dashboard media player ([`components/MediaPlayer.tsx`](file:///c:/Users/USER/BuyFacts/components/MediaPlayer.tsx)) renders dynamic media associated with the active dashboard selection:
- **Direct Video Playability**: When an active button is associated with a video link (`mediaType: "video"`), the video element is directly loaded and playable. A prominent central Play button is rendered on the screen frame.
- **Enlarged Media Player Dimensions**: With the description moved inside the canvas frame, the player card max-width is expanded to 860px and screen frame max-height to 480px (with 340px on compact screens), providing a substantially larger viewing surface.
- **Getting Started Welcome Overlay**: When users land on `/products-services` or `/research-imperatives`, the media player presents the "Getting Started" guide across the entirety of the media display area. When the welcome overlay is active, media controls (central play button, right next chevron button, seek control panel, audio visualizer, and opening card) are automatically hidden. To avoid duplication with the top banner ("Getting Started" title and "Welcome to your Marketers tool workspace!" subtitle), the display area focuses cleanly on the actionable onboarding steps ("Here are the basics:") and bullet items. Includes a header toggle button to review the guide at any time and a prominent dismissal action to begin exploring topics immediately.
- **Consistent Colorful Visual Theme**: Both `/products-services` and `/research-imperatives` share the dark background canvas with vibrant ambient glow blobs (`glow-blob blob-green`, `glow-blob blob-blue`) and robust color protection on all overlay highlights (`#ff9900`), mint accents (`#42ea86`), and text layers, preventing any accidental grey muting.
- **Contextual Description Overlay**: When a tool or research topic is selected, the media title and description render directly inside the media player frame with a readable gradient backdrop. The overlay automatically disappears during active playback (`isPlaying`) and reappears on pause, keeping the video unobstructed.
- **Click-Through Interactivity**: The overlay utilizes `pointer-events: none` (for topic descriptions) and interactive click handlers (for welcome dismiss), allowing clicks anywhere on the video canvas to toggle play/pause directly.
- **Interactive Playback Controls**: Includes a seek bar, real-time current time/duration display, mute/unmute toggle, playback reset, and full-screen controls.
- **Hover-Aware Play Button**: The central play button transitions smoothly during playback, fading out during active video viewing and reappearing on hover or pause for quick access.
- **Surface Interactivity**: Clicking directly on the video element or clicking the primary "Video" button at the bottom toggles play and pause immediately.
- **In-Browser Document Rendering (PDF & DOCX)**:
  - Users do not need to download `.pdf` or `.docx` files to inspect their contents.
  - Selecting any document media item (`mediaType: "pdf"` or `mediaType: "docx"`, or URL ending in `.pdf` or `.docx`) immediately renders the readable content directly within the player window (`screenFrame`).
  - **Fit-to-Width & No Horizontal Scrolling**: Both the inline media player preview and the expanded reader modal scale the document width so the entire width fits the parent container with zero horizontal scrolling. Vertical scrolling remains fully enabled for fluid reading.
  - **PDF Rendering**: Native browser iframe embedding with `#view=FitH&toolbar=0&navpanes=0` for width-fitted inline viewing, plus an Expand action to open the full reader.
  - **DOCX Rendering**: Client-side conversion to styled semantic HTML using `mammoth` (`convertToHtml({ arrayBuffer })`), scaling typography, headings, tables, lists, and images to fit container width without external dependencies or mandatory downloads.
  - **Clean Inline Player Toolbar**: The inline document viewer toolbar features a format badge and a single clear **Expand** action, avoiding any ambiguous inline download triggers.
  - **Dedicated `/document-viewer` Route for "Open in New Tab"**: Clicking **Open in New Tab** in the modal opens a dedicated full-screen reader page ([`app/document-viewer/page.tsx`](file:///c:/Users/USER/BuyFacts/app/document-viewer/page.tsx)) in a new browser tab without triggering a download. For users who specifically want a local file, the distinct **Download Copy** button performs the file download.
  - **Navigation Bar Auto-Hiding**: When the document reader modal is opened, the top site navigation bar automatically hides (`document-reader-open` state) so it never gets in the way of reading. The navigation bar smoothly restores the moment the modal is closed.
  - **Top-Level Portal Rendering**: The reader modal is mounted at the root of `document.body` via `createPortal` with `z-index: 99999`, preventing stacking context trapping by lower section wrappers.
  - **File Upload & Asset Preview Integration**: Uploaded `.docx` and `.pdf` documents on `/file-upload` also leverage the document parser ([`lib/document-parser.ts`](file:///c:/Users/USER/BuyFacts/lib/document-parser.ts)) to render inline previews via [`components/FilePreview.tsx`](file:///c:/Users/USER/BuyFacts/components/FilePreview.tsx).
- **No Media Found State & Clean Fallbacks**: When a button has no associated mediaUrl in the database (or during initial load), the player window cleanly displays a "No Media Found" state with an icon and contextual item title instead of rendering broken media or random placeholder URLs. Default static button configurations maintain empty strings for mediaUrl, preventing unwanted third-party media leaks.
- **Detailed Descriptions**: The `DashboardButton` schema model includes a `description` column storing detailed explanatory text for each button, surfaced within the media player description overlay and in-depth document reader.
- **Separation of Primary Media and In-Depth Assets**: The primary player media asset (`mediaUrl`) is strictly distinct from the in-depth technical documentation (`readItUrl`). The In-Depth ("READ IT") action button explicitly renders and downloads the comprehensive `.docx` document containing full technical specifications and deep content, while the primary screen displays the selected button's multimedia asset (videos, audios, images).
- **Format Flexibility**: Supports direct HTML5 video formats (MP4, WebM) with metadata preloading, as well as YouTube/Vimeo embed detection. Includes public S3 video streaming integration (`Affinity_Turn_Early_Recognition_into_An_Affinity_Advantage.mp4`) wired to the "Pattern Insights" and "Early Recognition" dashboard buttons with byte-range streaming and responsive controls.
- **Four Consistent Action Buttons**:
  Always consistent and positioned below the media player window with uniform dimensions (120px width, 36px height on desktop and across viewports, equal sizes, and 12px gap between buttons) and uppercase labels with icons:
  1. **SEE IT**: User-initiated video presentation with direct play/pause toggling and Video icon.
  2. **HEAR IT**: Audio stream presentation and listen actions with Headphones icon.
  3. **READ IT**: Executive documentation preview modal and technical reference reader with FileText icon, preserving active dashboard selection upon completion.
  4. **CONTACT US**: Direct navigation to `/#contact` with Mail icon.
- **Responsive Layout & Dimensional Uniformity**:
  Action buttons maintain strictly uniform dimensions (120px width by 36px height) across desktop, tablet, and smartphone screens. The control row employs flex-wrap rearrangement into fewer columns on narrower viewports rather than stretching or shrinking buttons, ensuring a clean responsive flow. Other buttons (such as the contact inquiry submit button) are styled to fit their label with padding (`width: fit-content`) rather than expanding to the full container width.

### Interactive Dashboard Buttons Configuration (3x3 Layout)

Both the **Innovations That Save Time** (`/products-services`) and **Research Imperatives** (`/research-imperatives`) interactive pages feature a standardized 3x3 grid layout (9 slots organized across rows 1 to 3 and columns 1 to 3):

#### Products and Services Buttons (Innovations That Save Time)
| Position | Row | Column | Website Label | Tagline | Content Folder |
| :---: | :---: | :---: | :--- | :--- | :--- |
| 1 | 1 | 1 | Research Planning | Inclusive Research Definition | 01 - Products and Services/01 - Research Planning |
| 2 | 1 | 2 | Survey Design | Make Each Question Actionable | 01 - Products and Services/02 - Survey Design |
| 3 | 1 | 3 | Story-Based Surveys | Execute a Dual-Based Survey Model | 01 - Products and Services/03 - Story-Based Surveys |
| 4 | 2 | 1 | Improve Surveys | Increase the Return on Research | 01 - Products and Services/04 - Improve Surveys |
| 5 | 2 | 2 | Participant Validation | Play Cubicon Puzzle Games | 01 - Products and Services/05 - Participant Validation |
| 6 | 2 | 3 | Survey Fieldwork | Quality-Centric Survey Execution | 01 - Products and Services/06 - Survey Fieldwork |
| 7 | 3 | 1 | Content Value | Maximize the Return on Content | 01 - Products and Services/07 - Content Value |
| 8 | 3 | 2 | Pattern Insights | Active Pattern Analytics | 01 - Products and Services/08 - Pattern Insights |
| 9 | 3 | 3 | Audience Validation | Opportunity Validation | 01 - Products and Services/09 - Audience Validation |

#### Best Practices and Thought Leadership Buttons (Research Imperatives)
| Position | Row | Column | Website Label | Tagline | Content Folder |
| :---: | :---: | :---: | :--- | :--- | :--- |
| 1 | 1 | 1 | Research Methods | Exceed Stakeholder Wants and Needs | 02 - Best Practices and Thought Leadership/01 - Research Methods |
| 2 | 1 | 2 | Cohort Research | Smaller Groups that Know the Topic | 02 - Best Practices and Thought Leadership/02 - Cohort Research |
| 3 | 1 | 3 | Survey Engagement | Optimize Question Value | 02 - Best Practices and Thought Leadership/03 - Survey Engagement |
| 4 | 2 | 1 | Hybrid Marketing | Digital Reach and a Human Touch | 02 - Best Practices and Thought Leadership/04 - Hybrid Marketing |
| 5 | 2 | 2 | Content Creation | Assets that Engage with Thought Leadership | 02 - Best Practices and Thought Leadership/05 - Content Creation |
| 6 | 2 | 3 | Marketing Leadership | Best Practices by Marketing Area | 02 - Best Practices and Thought Leadership/06 - Marketing Leadership |
| 7 | 3 | 1 | Research Leadership | Return on Primary Research | 02 - Best Practices and Thought Leadership/07 - Research Leadership |
| 8 | 3 | 2 | Early Recognition | Earlier Recognition for Your Time Advantage | 02 - Best Practices and Thought Leadership/08 - Early Recognition |
| 9 | 3 | 3 | Wisdom Gap | Research Becomes Intellectual Currency | 02 - Best Practices and Thought Leadership/09 - Wisdom Gap |

---

## 9. Cubicon 1-Minute Timed Preview & Copy Alignment (Sections 7.1, 7.2, 7.3)

### 1-Minute Timed Preview Controller
Runs directly on the `/cubicon` viewport without navigating away:
- Explicit "1-Minute Preview" disclosure and introduction prior to initiation.
- 3 automated puzzle states (Spatial Orientation, Multi-Angle Alignment, 3D Object Verification) allocated 7 seconds per state with an animated countdown progress bar.
- Interactive playback controls:
  - **Pause / Resume**: Toggles preview progression and countdown.
  - **Replay**: Re-initializes state progression from Puzzle 1.
  - **Cancel**: Instantly halts preview and returns user to the introduction slide without scrolling or losing page position.
  - **See It Live**: Smoothly launches the embedded 3D spatial solver.

### Methodology Terminology & Claims
- Replaced legacy "respondent" / "respondents" terminology with "participant" / "participants" throughout all customer-facing interfaces.
- Qualified absolute statements (such as "bots are incapable of evaluating" and "Ensure 100% confidence") with rigorous methodological language focused on multi-dimensional visual validation and high statistical confidence.

---

## 10. Form Pipeline, Email Verification & Anti-Abuse (Sections 8, 9, 13)

- **Business Email Enforcement**: Founding-client and corporate inquiries require non-free business email domains (`lib/validation/forms.ts`).
- **Hold Pipeline for Unverified Inquiries**: Inquiries submitted through `/api/contact` are held in the `EmailVerification` database table with a unique verification token until the user clicks the confirmation link in their email. Upon verification, the inquiry is forwarded to `inquiry@buyfacts.com`.
- **Automated Verification Reminders**: Unverified inquiries receive a friendly reminder after 12 hours (`/api/verify-email?action=check-reminders`).
- **Non-Anonymous Feedback**: All feedback submissions mandate full name and valid email address.
- **Anti-Abuse Protections**:
  - `range`: Optional date filter (`all`, `30d`, `7d`, `today`). Default is `all`.
- **Response Structure**:
  - `overview`: Total testers, registrations, sessions, attempts, completions, completion rate, shares sent, conversion rate, viral multiplier, average duration, average rating.
  - `participants`: List of consolidated participant profiles with session history.
  - `referrals`: List of shares, top advocates ranking, and conversion ledger.
  - `funnel`: Step-by-step funnel stats (attempts, passed count, pass rate, avg clicks, avg time).
  - `devices`: OS counts breakdown.
  - `feedback`: All submitted user reviews and ratings.
  - `trends`: Daily 14-day time series data for trend visualization.

#### `POST /api/cubicon-share`
Processes and records an invitation sent by a user.
- **Request Body**:
  ```json
  {
    "senderName": "Jane Doe",
    "senderEmail": "jane@example.com",
    "receiverName": "John Smith",
    "receiverEmail": "john@example.com",
    "sharePlatform": "email",
    "shareUrl": "https://buyfacts.com/cubicon"
  }
  ```
- **Response**: `{ success: true, share: { id, ... }, emailResult: { ... } }`

#### `GET /api/cubicon-share`
Returns all recorded share invitations.

#### `GET /api/cubicon-data`
Retrieves sequence metadata and ordered tasks for the 3D Cubicon solver.
- **Query Parameters**:
  - `sequenceId` or `sequence` (slug): Target sequence identifier. Defaults to active sequence.

#### `POST /api/cubicon-data`
Handles session initialization, spatial click attempt evaluations, state integrity, and Section 7.4 scoring rules.
- **Session Initialization (`task: "init"`)**:
  - Automatically initializes or resets the session at `taskIndex: 0`.
  - Immediately serves Task 1 (the first puzzle in the sequence) with active rotation, task heading, description, and image URL so the solver begins seamlessly without displaying a placeholder welcome screen.
- **Section 7.4 Deterministic Scoring Paths**:
  - **Path 1**: Three correct out of three -> Immediate Pass (`fireworks: true`).
  - **Path 2**: Two correct after three -> Presents a 4th fallback question.
    - If 4th answer is correct -> Pass (`fireworks: true`).
    - If 4th answer is incorrect -> Fail.
  - **Path 3**: Two incorrect among the first three -> Immediate Fail (stops without presenting 4th question).
  - **Path 4 (Retry)**: Unlimited retries via `{ action: "retry" }`, resetting session state cleanly back to task 1.
- **Integrity & Security Controls**:
  - **Terminal State Lockdown**: Prevents browser back, page refresh, or re-submissions from mutating completed pass or fail outcomes.
  - **Idempotency Guard**: Duplicate clicks on already evaluated tasks return active state without double-counting or skipping tasks.
  - **Privacy Masking**: Internal diagnostic failure stages (e.g. `early_two_incorrect_at_task_2`) are recorded in the database for auditing and strictly omitted from public client JSON payloads.
- **Sequence Completion Messaging**:
  - **Pass (Success)**:
    - `heading`: `"Congratulations! You are human."`
    - `description`: `"Next we offer you a number of choices below. Please make a selection and we thank you for considering Cubicon and BuyFacts."`
    - `fireworks`: `true`
  - **Fail (Rejection / Survey-Capacity)**:
    - `heading`: `"Thank you for participating"`
    - `description`: `"Sorry our survey has exceeded the number of desired respondents. We hope to see you again when we reach out again. Please select from the choices below."`
    - `fireworks`: `false`

#### `POST /api/contact`
Receives general contact inquiries and places them into an email verification hold queue.
- **Validation**: Enforces Name, Email, Message, and Age Certification (18+) via `ContactInquirySchema`. Submissions are placed into a 24-hour verification hold queue.
- **Anti-Abuse**: Protected by sliding-window IP rate limiting (5 req / 10 min) and hidden honeypot check (`hp_website`).
- **Hold Pipeline**: Generates a 24-hour verification token in `email_verifications` table and dispatches verification link. Submission is held until verified.

#### `GET /api/verify-email`
Validates inquiry verification tokens and releases held submissions.
- **Parameters**: `token` (query string).
- **Execution Flow**:
  - Verifies token validity and checks that token has not expired (> 24 hours).
  - Marks `verifiedAt` timestamp.
  - Releases held inquiry into SQLite `ContactInquiry` or `CubiconRegistration`.
  - Dispatches verified inquiry to internal staff mailbox (`inquiry@buyfacts.com`).
  - Renders confirmation page stating: *"Your message has been sent. You will hear back within 48 hours."*
- **Administrative Checks**: `?action=check-reminders` sends automated 12-hour reminder emails for pending inquiries halfway through their 24-hour expiration window.

#### `POST /api/verify-email`
Resends an active 24-hour email verification link.
- **Body**: `{ "email": "user@example.com" }` or `{ "token": "previous-token" }`.
- **Rate Limit**: 3 resends per 15 minutes per IP address.

#### `POST /api/cubicon-registration`
Handles Cubicon Founding Client Program applications (Section 8).
- **Business Email Blacklist**: Free public webmail domains (e.g. `gmail.com`, `yahoo.com`, `hotmail.com`, `proton.me`) are strictly blocked. Requires legitimate business domain.
- **US-Based Confirmation**: Requires explicit confirmation that the organization is US based (`isUsBased: true`).
- **Confirmation Options**: Sends confirmation receipt email when `requestConfirmation` is enabled.

#### `POST /api/cubicon-feedback`
Records non-anonymous user feedback and star rating (Section 9.4).
- **Validation**: Requires Name, valid Email, and Comment via `FeedbackSchema`.
- **Anti-Abuse**: Rate limited (10 submissions / 10 min) with honeypot validation.

#### `GET /api/cubicon-feedback`
Returns feedback submissions. Supports `?export=csv` for executive CSV download.

#### `DELETE /api/cubicon-feedback`
Executes data retention policy. Call with `?purge=30d` to remove feedback records older than 30 days.

---

### Cubicon Panel System & Client Identification Architecture

The Cubicon Panel infrastructure enables founding clients who complete the \$100 fee to integrate Cubicon as an external human-verification gate within their survey pipelines.

#### 1. Client ID Issuance (`POST /api/payments/capture-venmo-order`)
- **Trigger**: Upon successful capture of the \$100 founding client payment.
- **Client ID Generation**: Issues a unique, cryptographically random identifier in `BF-XXXXXXXX` format (8 uppercase alphanumeric characters).
- **Persistence**: Creates or updates a `FoundingClient` record in PostgreSQL with `paymentStatus = "paid"`, `isActive = true`, and links it to `CubiconRegistration`.
- **Onboarding Delivery**: Automatically dispatches a dedicated onboarding email (`sendClientOnboardingEmail`) detailing the client's `clientId`, integration URL structure, parameter definitions, and callback signature verification guidelines.

#### 2. Panel Entry Gateway & Validation (`GET /api/cubicon-panel/validate`)
When respondents arrive at `/cubicon`, the application inspects the query string:
- **Trial Mode vs Panel Mode**:
  - **Trial Users**: If neither `clientId` nor `respondentId` are present in the URL, the user is treated as a trial explorer. They can play the 3D puzzle freely without submitting IDs.
  - **Panel Respondents**: If `clientId` or `respondentId` is present, both are strictly required alongside a `callbackUrl`.
- **Rejection Conditions**: A respondent is rejected and presented with an Access Rejected screen if:
  - Either `clientId` or `respondentId` is missing.
  - `callbackUrl` is missing or not a valid HTTP/HTTPS URL.
  - `clientId` format does not match `BF-XXXXXXXX`.
  - `respondentId` does not match the 8-digit numeric requirement.
  - The client record does not exist, is not marked `isActive: true`, or `paymentStatus !== "paid"`.
  - The client has configured `allowedCallbackDomains` and the `callbackUrl` domain does not match the approved list.
- **Auto-Launch**: When credentials pass validation, the Cubicon 3D solver launches immediately in fullscreen mode without presenting the client registration form.

#### 3. Panel Completion & Cryptographic Redirect (`POST /api/cubicon-panel/complete`)
Once the respondent finishes the puzzle tasks:
- **Evaluation**: The backend evaluates task attempts against sequence threshold and calculates a definitive `pass` or `fail` result.
- **Session Tagging**: Stamps the `CubiconSession` with `sessionMode = "panel"`, `clientId`, `respondentId`, and `previousResult = "panel_pass"` or `"panel_fail"`.
- **HMAC-SHA256 Signing**: Computes an HMAC signature over `${respondentId}|${result}|${timestamp}` using `PANEL_HMAC_SECRET` to prevent tampering or spoofing by respondents seeking rewards.
- **Redirect Construction**: Redirects the respondent's browser to the client's `callbackUrl` with appended query parameters:
  ```
  {callbackUrl}?respondentId={8_DIGIT_ID}&result=pass|fail&ts={UNIX_TIMESTAMP}&sig={HMAC_SIGNATURE}
  ```
- **Verification Utility**: Clients can verify the authenticity of incoming results using `verifyPanelResult` or standard HMAC-SHA256 libraries on their own server.

---

## 5. Database Schema

The database schema is standardized on PascalCase table names (matching Prisma model names directly) and camelCase column names across both the SQLite database and Prisma Client models:

- **`EmailVerification`**: Hold queue for pending inquiries awaiting email verification (`id`, `token`, `email`, `type`, `payload`, `expiresAt`, `verifiedAt`, `reminderSentAt`, `createdAt`).
- **`CubiconSequence`**: Puzzle group configuration (`id`, `slug`, `title`, `description`, `passThreshold`, `rotationDirection`, `defaultRotationInterval`, `isActive`, `createdBy`, `createdAt`, `updatedAt`).
- **`CubiconTask`**: Puzzles and 3D faces configuration linked to `sequenceId` (`id`, `sequenceId`, `taskIndex`, `taskNumber`, `heading`, `description`, `screen`, `image`, `rotation`, `rotationInterval`, `questionType`, `correctCoordinates`, `startPoint`, `midPoint`, `endPoint`, `tolerance`, `isFinal`, `createdAt`).
- **`CubiconSession`**: Active user verification sessions linked to `sequenceId` (`id`, `sessionId`, `sequenceId`, `taskIndex`, `userEmail`, `passedPuzzles`, `totalPuzzlesAttempted`, `previousResult`, `createdAt`, `updatedAt`).
- **`CubiconAttempt`**: Granular click telemetry and submit logs linked to `sequenceId` (`id`, `sessionId`, `sequenceId`, `taskIndex`, `userEmail`, `result`, `clicksData`, `startTime`, `submittedAt`).
- **`CubiconRegistration`**: Founding client registration submissions (`id`, `firstName`, `lastName`, `email`, `phone`, `company`, `role`, `interest`, `notes`, `isUsBased`, `status`, `createdAt`, `updatedAt`).
- **`CubiconShare`**: Invitation records (`id`, `senderName`, `senderEmail`, `receiverName`, `receiverEmail`, `sharePlatform`, `shareUrl`, `sessionId`, `status`, `createdAt`).
- **`FeedbackSubmission`**: User star ratings and feedback commentary (`id`, `userId`, `userEmail`, `sessionId`, `feedbackText`, `rating`, `createdAt`).
- **`ResearchLibSurvey`**: Research library survey definitions linked to `userId` (`id`, `userId`, `title`, `description`, `category`, `status`, `createdAt`, `updatedAt`).
- **`ResearchLibResponse`**: Research survey responses linked to `surveyId` and `userId` (`id`, `surveyId`, `userId`, `answers`, `completed`, `submittedAt`).

### Sequence & Admin Endpoints
- `GET /api/admin/sequences`: Authenticated endpoint returning all configured sequences with task definitions and usage counts.
- `POST /admin/sequences`: Authenticated endpoint creating a new puzzle group with title, slug, threshold, rotation direction (`left` or `right`), rotation interval, and tasks.
- `GET /api/admin/sequences/:id`: Authenticated endpoint fetching a specific sequence with tasks.
- `PUT /api/admin/sequences/:id`: Authenticated endpoint updating sequence parameters and tasks.
- `DELETE /api/admin/sequences/:id`: Authenticated endpoint deleting a non-default sequence.
- `POST /api/admin/sequences/:id/activate`: Authenticated endpoint activating a sequence as the primary default challenge.

---

## 6. Setup and Development

### Prerequisites
- Node.js v20+ or v22+
- npm v10+

### Installation & Run
```bash
# Install dependencies
npm install

# Push database schema to SQLite
npx prisma db push

# Generate Prisma client
npx prisma generate

# Start development server
npm run dev
```
Open [http://localhost:3000/cubicon/analytics](http://localhost:3000/cubicon/analytics) in your browser to view the Executive Analytics Dashboard.

### Running Automated Tests
```bash
npm test
```
Runs the automated test suite verifying database models, conversion matching logic, viral coefficient calculations, video preview flow, and funnel step aggregations.

---

## 8. Site Navigation & Dashboard Architecture (Sections 4, 6, 15)

### Standardized Navigation Menu
The navigation header provides exact parity across desktop and mobile devices with 7 primary destinations:
1. `HOME` (`/`)
2. `INNOVATIONS THAT SAVE TIME` (`/products-services`, replaces legacy "Products and Services")
3. `RESEARCH IMPERATIVES` (`/research-imperatives`, replaces legacy "Market Research")
4. `CUBICON` (`/cubicon`, replaces legacy "Bad Bots")
5. `ABOUT` (`/#about`)
6. `WHAT SETS US APART` (`/#what-sets-us-apart`)
7. `CONTACT` (`/#contact`)

All navigation links support dynamic active state indication via `usePathname()`. Mobile navigation links are left-aligned, compact, and match the desktop destinations. Deprecated routes and broken `/services?tab=...` links have been purged.

### Navbar Contact Collapse & Scroll-Up Restoration
- **Contact Triggered Collapse**: When the user clicks the "CONTACT" link (desktop button or mobile drawer link) or navigates to `/#contact`, the fixed navbar immediately collapses (`translateY(calc(-100% - 30px))`, `opacity: 0`, `pointer-events: none`). This removes the 70px-80px fixed header obstruction so the contact form achieves full viewport visibility on 1080p laptops (e.g. HP ZBook).
- **Scroll-Up Restoration**: When the user starts scrolling back up (`currentScrollY < lastScrollY - 8`) or returns to the top of the page (`currentScrollY <= 20`), the navbar smoothly animates back into view (`transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s ease`).
- **Smooth Scroll Grace Period**: Enforces a 1000ms grace window following the contact click to prevent programmatic downward smooth-scrolling from prematurely uncollapsing the header.
- **Logo Tagline No-Wrap & Dynamic Font Size Scaling**: The monogram logo tagline ("Real Data - Real People") in `components/Navbar.tsx` is styled with strict `white-space: nowrap;` and `text-wrap: nowrap;` inside a non-shrinking flex container (`flex-shrink: 0;`). Instead of breaking or wrapping across multiple lines during viewport width changes or responsive resizing, the font size dynamically scales using CSS `clamp()` expressions across desktop, tablet (max-width: 768px), and mobile (max-width: 480px) breakpoints.
- **Automated Verification**: Integration tests located in `tests/navbar-contact-collapse.test.ts` and `tests/triplet-video-and-navbar-tagline.test.ts` validating lifecycle transitions, CSS rules, and zero emojis.

### Dashboard & Media Player Model
The dashboard and media player provide three standardized action choices at the base of the player window:
1. **Video**: User-initiated video presentation with an animated opening state, explicit "Start Video" and "Cancel" buttons, "Skip Video", "Reload Video", and next-step instructions upon completion.
2. **In Depth**: Presents an executive document preview modal with title, estimated reading time, file format, and key takeaways before download confirmation. Preserves selected item highlight on the dashboard upon completion.
3. **Talk to Us**: Direct navigation to `/#contact`.

---

## 9. Cubicon 1-Minute Timed Preview & Copy Alignment (Sections 7.1, 7.2, 7.3)

### 1-Minute Timed Preview Controller
Runs directly on the `/cubicon` viewport without navigating away:
- Explicit "1-Minute Preview" disclosure and introduction prior to initiation.
- 3 automated puzzle states (Spatial Orientation, Multi-Angle Alignment, 3D Object Verification) allocated 7 seconds per state with an animated countdown progress bar.
- Interactive playback controls:
  - **Pause / Resume**: Toggles preview progression and countdown.
  - **Replay**: Re-initializes state progression from Puzzle 1.
  - **Cancel**: Instantly halts preview and returns user to the introduction slide without scrolling or losing page position.
  - **See It Live**: Smoothly launches the embedded 3D spatial solver.

### Methodology Terminology & Claims
- Replaced legacy "respondent" / "respondents" terminology with "participant" / "participants" throughout all customer-facing interfaces.
- Qualified absolute statements (such as "bots are incapable of evaluating" and "Ensure 100% confidence") with rigorous methodological language focused on multi-dimensional visual validation and high statistical confidence.

---

## 10. Form Pipeline, Email Verification & Anti-Abuse (Sections 8, 9, 13)

- **Business Email Enforcement**: Founding-client and corporate inquiries require non-free business email domains (`lib/validation/forms.ts`).
- **Hold Pipeline for Unverified Inquiries**: Inquiries submitted through `/api/contact` are held in the `EmailVerification` database table with a unique verification token until the user clicks the confirmation link in their email. Upon verification, the inquiry is forwarded to `inquiry@buyfacts.com`.
- **Automated Verification Reminders**: Unverified inquiries receive a friendly reminder after 12 hours (`/api/verify-email?action=check-reminders`).
- **Non-Anonymous Feedback**: All feedback submissions mandate full name and valid email address.
- **Anti-Abuse Protections**:
  - Hidden honeypot fields (`website`, `company_url`) across all public forms.
  - Sliding-window IP rate limiter (`lib/security/rate-limiter.ts`) protecting form endpoints from bot flood attacks. The counter lives in PostgreSQL (`ThrottleCounter`), so every instance shares one budget — see section 11.7.

---

### 7. Cubicon 1-Minute Video Preview & Embedded 3D Solver Architecture

#### 1-Minute Video Preview Mechanism (Section 7.1 & 7.2)
- **Duration Disclosure**: The opening card on `/cubicon` states the duration before playback begins (*"See a One Minute Video Preview"*).
- **Direct Video Launch**: Clicking the primary **START** button directly initiates playback of the recorded self-running demo (`Cubicon_self_running.mp4`) without intermediary modal gating cards or artificial slideshow interval timers.
- **Media-Controlled Timing (Section 7.2.03)**: The final media itself controls playback timing.
- **Player Controls (Section 7.2.05 & 7.2.06)**:
  - Native HTML5 controls (`autoPlay`, `controls`, `playsInline`).
  - Dedicated **Skip Video** button to fast-forward to completion instructions.
  - Dedicated **Reload Video** stream button.
  - Dedicated **Back to Preview** (Cancel) button returning the visitor cleanly to the introduction slide without losing their place.
  - Interactive completion overlay featuring **"TRY IT YOURSELF NOW"** which smoothly transitions into the 3D solver.
- **Standalone App Parity**: The standalone Cubicon application (`c:/Users/USER/cubicon`) serves strictly as the interactive 3D solver without an extraneous slideshow modal, launching directly on "Start".

#### Embedded 3D Solver Architecture
The interactive 3D spatial solver is embedded via an `iframe` at `/cubicon` from `public/cubicon-app/`:
- **Document Background Synchronization**: Both the host wrapper and embedded iframe document enforce `#0f141c` to eliminate white document flash during mounting and stylesheet parsing.
- **Initial HTML Preloader**: Displays an immediate lightweight animated indicator inside `#root` during JavaScript bundle transfer.
- **3D Asset Streaming Preloader**: Uses React Suspense and `@react-three/drei`'s `useProgress()` to stream `.glb` geometries, `.exr` studio lighting, and texture maps with a live percentage indicator and smooth fade-out.
- **Canvas Touch Action & Interaction Guards**:
  - `canvas { touch-action: none !important; }` prevents single-finger and multi-finger gestures (orbiting the cube, drawing circles, or dragging marker coordinates) from triggering parent page scrolling.
  - `#root` and `#root > div` enforce `overflow: hidden; width: 100vw; height: 100dvh;` to eliminate synthetic scroll bars and touch jitter.
- **Fullscreen Default State Upon Launch & Pseudo-Fullscreen Fallback**:
  - Cubicon always begins in full screen as its default state immediately upon launch (via "TRY CUBICON LIVE!", "TRY IT YOURSELF NOW", or `#live` / `#cubicon-live` / `#launch` anchor navigation).
  - Automatically requests standard browser `requestFullscreen()` with bidirectional `postMessage` synchronization (`CUBICON_SET_FULLSCREEN`).
  - Implements `.appFrameWrapperPseudoFullscreen` (`position: fixed; inset: 0; width: 100dvw; height: 100dvh; z-index: 99999;`) as an immediate and robust default fallback for iOS Safari, mobile viewports, or environments where native browser fullscreen permissions are restricted.
  - Floating exit buttons (`.exitFullscreenFloatingBtn` with `z-index: 100000` and minimum 44px height), toolbar controls, and `Escape` key listeners guarantee seamless transitions between full screen and embedded modes across all platforms.
- **Responsive Viewport & Typography Clamping (Sections 7.3 & 14)**:
  - Task card headings and descriptions utilize `clamp(...)` typography (`clamp(0.95rem, 4vw, 1.25rem)` on 390px screens) ensuring cards never collide with the 3D cube or push action buttons out of view.
  - Touch targets enforce minimum 44x44px dimensions per Section 14 accessibility guidelines.
  - Responsive FOV calculation dynamically adapts between mobile portrait (360px/390px: FOV 17.5, scale 1.65), mobile landscape (FOV 14.0, scale 1.1), tablet (FOV 13.0, scale 1.0), and desktop (FOV 10.0, scale 1.0).
- **Embedded Iframe Event Bus (`window.onmessage`)**:
  - `CUBICON_EXIT`: Dispatched when the user clicks Exit either on the host frame header or on the completion action bar. Closes live app view, exits fullscreen, and scrolls to `#founding-client-benefits`.
  - `CUBICON_CONTACT`: Dispatched when the user clicks Contact Us on the completion action bar. Exits fullscreen, notifies iframe, and navigates host app to `/#contact`.
  - `CUBICON_SET_FULLSCREEN`: Dispatched from host to iframe to sync canvas FOV and object scaling dynamically.
- **Dedicated Routes & Anchors**:
  - `/contact`: Automatically redirects direct visits to `/#contact` on the main BuyFacts landing page.
  - `/cubicon`: Primary landing page for Cubicon featuring:
    - **Interactive Viewport**: 1-minute video preview and embedded 3D spatial puzzle solver.
    - **Cubicon Founding Client Invitation** (`#founding-client-invitation`): Invitation statement for qualified organizations to become first users of revolutionary validation methods prior to commercial launch, featuring dual action buttons for "Apply Now" (scrolling to `#founding-client`) and "Founding Client Benefits" (scrolling to `#founding-client-benefits`).
    - **Why We Created Cubicon**: Addressing bot pollution in online research through visual validation methods and delivering real data from real people.
    - **Founding Client Benefits** (`#founding-client-benefits`): 30% permanent wholesale pricing, real-world project taste test, referral bonus, and priority access to future enhancements.
    - **Founding Client Requirements**: US headquartered B2B registration, $100 taste test trial ("Try Cubicon in your own survey for a total of $100"), and 60-day project commencement window.
    - **Founding Client Registration** (`#founding-client`, `#register-form`, `#founding-client-form`): Immediate registration form with contact fields, priority scoring model, and 3D human verification.

---

## 11. Reusable Triplet Button Component & Vibrant Color System

### Component Overview
The `TripletButtonGroup` and `TripletButton` components (`components/TripletButton.tsx`, `components/TripletButton.module.css`) provide high-vitality, tactile interactive pathways for key site destinations.

### Key Features
1. **Self-Contained Pill Card Affordance & Orphan Word Prevention**:
   - Distinct rounded pill card container (`border-radius: 999px`) featuring a circular logo badge on the left, a vertical divider line (`.btnDivider`), left-aligned pathway title text inside the card, and a directional action arrow on the right.
   - **Orphan Word Elimination Across All Screen Sizes**: Combines typography and CSS techniques to guarantee that a single isolated word never appears alone on a line:
     - `preventOrphanWords()` utility (`lib/orphan-prevention.ts`) enforces intelligent grouping so no single word ever appears alone:
       - 3-word titles ("Validate Survey Participants") bind all 3 words with non-breaking spaces (`\u00A0`) so they stay unified on a single line.
       - 4-word titles ("Faster Digital Asset Creation") pair words 1+2 and 3+4 (`Faster\u00A0Digital Asset\u00A0Creation`) so any line wrap cleanly splits as 2 words and 2 words.
       - 5-word titles ("Market Changes in Real Time") pair words 1+2 and 3+4+5 (`Market\u00A0Changes in\u00A0Real\u00A0Time`) ensuring balanced 2-and-3 wrapping.
     - Fluid responsive font sizing using CSS `clamp(0.82rem, 0.95vw, 0.98rem)` on `.btnLabel`.
     - Compact responsive icon sizing (`clamp(3.2rem, 4.2vw, 4rem)`) and divider spacing (`clamp(0.55rem, 0.75vw, 0.8rem)`) to maximize horizontal text width.
     - Modern CSS text balancing via `text-wrap: balance;` and `text-wrap: pretty;` across supporting browsers.
   - Hover states feature an elevation lift (`translateY(-4px)`), intensified radial glow flare, and icon micro-scaling.
2. **Interactive Hover Card Overlays & Dedicated Tool Navigation**:
   - Hovering over any triplet button reveals an information card positioned strictly above the button (`bottom: calc(100% + 14px)`), ensuring the pill button remains completely visible and eliminating page scrolling or parent container clipping issues.
   - **Viewport-Safe Dimensions & Edge Overflow Prevention**:
     - Hover cards use `width: min(460px, 92vw)` so they never exceed viewport boundaries.
     - Column-aware CSS positioning prevents edge clipping: column 1 (`data-column="1"`) anchors to its left edge, column 3 (`data-column="3"`) anchors to its right edge, and column 2 centers horizontally above the button.
     - Compact typography (`1.4rem` title, `0.88rem` description) and streamlined padding prevent cards from overflowing the top of the viewport.
   - **Navbar Auto-Collapse on Hover**: Hovering over the triplet buttons automatically triggers a graceful upward slide of the fixed navbar (`transform: translateY(-100% - 30px); opacity: 0;`), providing unobstructed headroom for the cards. When the mouse leaves the triplet area, the navbar smoothly slides back down. Hover cards also utilize `z-index: 1100` to ensure smooth rendering during transitions.
   - An invisible bridge (`.hoverCard::before`) spans the 14px gap at the bottom so moving the mouse into the hover card maintains active hover state without flickering.
   - Each hover card includes:
     - A downward-pointing triangle caret (`.hoverPointer`) pointing directly to the pill button below.
     - Large bold pathway title (`Cubicon`, `Research Libs`, `TRIAD`) in the theme color with orphan word protection.
     - Detailed explanatory narrative.
     - Bottom callout sub-card retaining the existing product logo in a circular badge, vertical divider line, callout prompt with orphan prevention, and a bold "SEE MORE ->" link that takes users to the dedicated tool pages:
       - **Cubicon**: `/cubicon` (with automated `/cubion` rewrite in `next.config.ts`)
       - **Research Libs**: `/research-lib`
       - **TRIAD**: `/triad` (dedicated showcase page with video demo and methodology breakdown)
3. **Hero Section Screen Fit (Non-Mobile) & 3 Core Value Pillars**:
   - **Screen Height and Width Fit on Current Non-Mobile Devices**: The hero section uses `min-height: 100svh` combined with fluid vertical `clamp()` expressions on section padding, eyebrow margins, main heading font and margins, lead paragraph spacing, triplet button min-heights, and value pillar spacing. This guarantees that all key elements (eyebrow, title, lead, triplet buttons, and 3 value pillars) fit within the screen of the device on desktop, laptop, and tablet viewports without forcing vertical scrolling.
   - Mobile viewports (≤680px) automatically revert to vertical scroll flow with `min-height: auto`.
   - Displays the brand eyebrow (`THE EARLY RECOGNITION COMPANY™`), primary heading (`BuyFacts Gives Marketers Earlier Recognition, Better Choices, and More Time.`), and directional buyer research lead statement above the 3 triplet pill cards.
   - Directly beneath the triplet pill cards sits a 3-column value pillar row separated by vertical dividers:
     - **Recognize Earlier**: "See meaningful changes before they become obvious."
     - **Understand Choices**: "Gain time to consider possibilities and choose a direction."
     - **Act for Impact**: "Turn informed decisions into meaningful results."
   - Optional external captions below each button remain supported via the `showCaption` prop (`default: false`).
4. **CDN Icon Support & Fallbacks**:
   - Accepts direct CDN icon URLs (`iconUrl`) with automated image error fallback (`onError`) to high-resolution Lucide React vector icons.
5. **Vibrant Color Tokens**:
   - Expanded global CSS color system in `app/globals.css`:
     - `--vibrant-orange-gradient` and `--vibrant-orange-glow` (warm sunset amber for Early Recognition)
     - `--vibrant-blue-gradient` and `--vibrant-blue-glow` (electric azure/cyan for Story-Based Research)
     - `--vibrant-purple-gradient` and `--vibrant-purple-glow` (electric violet/fuchsia for TRIAD)
     - `--vibrant-teal-gradient` and `--vibrant-teal-glow` (radiant emerald/teal)
6. **CDN Video Playback Plumbing & Lightbox Modal**:
   - All three hero triplet buttons in `app/page.tsx` are plumbed with dedicated CDN video constants (`CUBICON_VIDEO_CDN`, `RESEARCH_LIB_VIDEO_CDN`, `TRIAD_VIDEO_CDN`). When a constant is populated with a CDN URL string, pressing the corresponding button launches the video modal lightbox; when left empty (`""`), pressing the button navigates directly to its pathway destination (`/cubicon`, `/research-lib`, or `/triad`).
   - The middle triplet button ("Faster Digital Asset Creation") is configured with `RESEARCH_LIB_VIDEO_CDN`.
   - Activating a video-enabled button displays a modal lightbox overlay with autoplay, fullscreen video controls, background backdrop blur, escape key dismissal, and an action link to further explore the pathway destination.
7. **Component API**:
   ```typescript
   export interface TripletHoverCardData {
     title: string;
     description: string;
     prompt: string;
     actionLabel?: string;
     actionHref?: string;
     onActionClick?: (e: React.MouseEvent<HTMLElement>) => void;
   }

   export interface TripletButtonItem {
     id: string;
     title: string;
     tagline: string;
     href?: string;
     iconUrl?: string;
     fallbackIcon?: React.ReactNode;
     iconAlt?: string;
     theme?: "orange" | "blue" | "purple" | "teal";
     badge?: string;
     external?: boolean;
     actionHint?: string;
     onClick?: (e: React.MouseEvent<HTMLElement>) => void;
     videoUrl?: string;
     hoverCard?: TripletHoverCardData;
   }
   ```
8. **Automated Test Coverage**:
   - Complete verification suite located in `tests/triplet-button.test.ts` and `tests/triplet-video-and-navbar-tagline.test.ts` validating specs, CDN fallbacks, video playback wiring, modal accessibility attributes, hover card placement, orphan word prevention, and layout defaults.

---

## 12. Homepage Section 2: The Great Eight

### Component Overview
Section 2 (`#portfolio` in `app/page.tsx`, styled in `app/page.module.css`) presents **The Great Eight**: eight core perspectives on making market research more useful, from designing the survey to putting what you learn to work.

### Architecture & Design Elements
1. **Section Header**:
   - Primary Title: "The Great Eight"
   - Primary Subtitle: "Better Surveys, Smarter Research, and Putting the Findings to Work"
   - Author Attribution: "From Robert's Research and Robert's Way"
   - Trust Badges: Sleek pill badges with dot indicators ("Peer Share for Real People", "No Cash Incentive Stigma", "Participants Provide Accurate Data").
   - Callout Banner: Highlight banner with heading "Fresh Thinking, Practical Ideas, More Value from Your Findings" and descriptive copy "Eight perspectives on making research more useful, from designing the survey to putting what you learn to work."
2. **8 Pillar Cards with Exact Updated Titles**:
   - **Card 01**: "Targeting Your Survey" (Icon: `BuyFacts_Survey_Hosting.svg`, Teal)
   - **Card 02**: "The Allure of Too Many Choices" (Icon: `BuyFacts_Early_Recognition.svg`, Gold)
   - **Card 03**: "Stories Supported by Facts" (Icon: `BuyFacts_Research_Tools_Concept.svg`, Grey)
   - **Card 04**: "The Top Ten Market Research Best Practices" (Icon: `BuyFacts_Best_Practices_Keystone.svg`, Sky Blue)
   - **Card 05**: "The Art of Asking Great Survey Questions" (Icon: `BuyFacts_Question_Design.svg`, Lime Green)
   - **Card 06**: "Executives Want Insight, Not Coffee Cards" (Icon: `BuyFacts_Value_Quantification.svg`, Coral)
   - **Card 07**: "Build Content Fast from Survey Findings" (Icon: `BuyFacts_Thought_Leadership_TL1.svg`, Teal)
   - **Card 08**: "Avoid Death from Doubt" (Icon: `BuyFacts_Bot_Detection.svg`, Accent Gold)
3. **Clickable Card Interactivity & Lightbox Modal**:
   - Every card is fully interactive (`role="button"`, `tabIndex={0}`, hover micro-interactions, keyboard Enter/Space support).
   - Clicking any card opens a dedicated **Great Eight Modal Lightbox** directly on the home page.
   - The modal embeds the renamed [`components/MediaPlayer.tsx`](file:///c:/Users/USER/BuyFacts/components/MediaPlayer.tsx) component, giving users immediate access to:
     - **READ IT**: Formatted document reading directly in the player for PDF and DOCX files hosted on CDN.
     - **SEE IT**: Video demonstrations and visual presentations.
     - **HEAR IT**: Audio performances and commentary.
     - **CONTACT US**: Direct pathway to initiate discussions with the team.
   - Modal header includes card sequence index, title, subtitle, a direct **Open in Reader** link to open the document in [`app/document-viewer/page.tsx`](file:///c:/Users/USER/BuyFacts/app/document-viewer/page.tsx) in a new tab, and a close button with Escape key dismissal.
4. **Database Table & Content Decoupling (`GreatEightItem`)**:
   - The Great Eight articles and media are backed by the `GreatEightItem` Prisma model in `prisma/schema.prisma`.
   - Modifying article CDN URLs, titles, descriptions, video links, or audio links requires **zero codebase changes**.
   - Backed by the REST API endpoint `GET /api/great-eight` (and authenticated `POST /api/great-eight`).
   - Integrated into the Admin Database Dashboard at `/admin` via `ADMIN_MODEL_REGISTRY.greatEightItem` for complete CRUD management.
5. **Automated Verification**:
   - Test suite in `tests/section-two-design.test.ts` verifying updated titles, badges, copy, clickable card interaction, and modal integration.
   - Test suite in `tests/great-eight.test.ts` verifying data integrity, API contract, admin registry mapping, and zero-emoji compliance.

---

## 13. Homepage Section 3: About (Who Is BuyFacts?)

### Component Overview
Section 3 (`#about` in `app/page.tsx`, styled in `app/page.module.css`) contains the comprehensive corporate narrative and positioning document, "Who Is BuyFacts?", positioned directly above the "Meet Our Team" navigation button.

### Architecture & Key Content Blocks
1. **Document Card (`.aboutDocument`)**:
   - Executive white card container with subtle brand borders (`rgba(0, 80, 123, 0.12)`), soft shadows, and responsive internal padding.
   - Title: "Who Is BuyFacts?" with Josefin Sans display typography.
   - Lead Paragraph: Clear articulation of BuyFacts as a hybrid research and professional services firm helping B2B marketers gain time and make competitive decisions.
2. **Core Positioning & Problem Statements**:
   - Market reality: Marketers competing in crowded markets with resource constraints.
   - The core challenge: Recognizing what matters early enough to take action.
3. **Earlier Recognition & Time Cadence**:
   - The Goal: "The goal is Earlier Recognition."
   - Indented time creation list: Time to understand, evaluate choices, test, and act before change becomes obvious.
   - 50% effort reduction metric across directional insight, content development, and research assets.
4. **Proprietary Approaches**:
   - **TRIAD**: Directional patterns and emerging market movements.
   - **Story-based research**: Human context, emotion, and objectives behind data.
   - **Human validation**: Verifying real participants vs. automated bots.
   - **Rule of Three assets**: Concise, reusable, co-branded insight assets.
   - **Edutainment**: Engaging presentation to differentiate vendor offerings.
5. **Research Longevity & Philosophy**:
   - Long-life research assets reusable across marketing, sales support, and thought leadership.
   - Innovation philosophy: Rapid evolution without dismantling proven methods.
   - Mission statement: Four decades of experience enabling clients to recognize earlier, gain time, create more choices, and make better competitive decisions.
6. **Automated Verification**:
   - Test suite in `tests/about-section-document.test.ts` validating anchor retention, exact copy preservation, placement above Meet Our Team button, CSS class rules, and zero-emoji compliance.

---

## 14. Homepage Section 4: Contact Us & Viewport Compactness

### Component Overview
Section 4 (`#contact` in `app/page.tsx`, styled in `app/page.module.css`) provides the primary communication channel for prospective enterprise clients, founding program inquiries, and general consultations.

### Architecture & Key Enhancements
1. **Workstation Viewport Visibility (HP ZBook 1080p Displays)**:
   - Optimized vertical footprint ensuring all form elements, labels, checkboxes, and the submission button fit simultaneously within typical 1080p laptop browser viewports (750px-850px visible height) without vertical scrolling.
   - Reduced section padding from 7rem to 3rem (`.contactSection`).
   - Compact card internal padding (`.contactCard`, 1.6rem 2rem).
   - Paired input rows (`.formRowDouble` with `grid-template-columns: 1fr 1fr; gap: 1rem;`) placing First Name & Last Name side-by-side and Business Email & Company side-by-side.
   - Compact textarea (`.textareaCompact`, min-height 65px, max-height 140px).
   - Horizontal footer layout (`.formFooterRow`) pairing age certification and email notices.
2. **Separation of First Name and Last Name**:
   - Distinct `firstName` and `lastName` form inputs, labels, and React component state.
   - Backend validation in `lib/validation/forms.ts` (`ContactInquirySchema`) synthesizes combined `name` for full backwards compatibility with SQLite storage and existing API integrations.
3. **Placeholder-Free Input Design**:
   - All `placeholder` attributes removed from contact form inputs (`firstName`, `lastName`, `email`, `company`, `message`).
   - Form fields rely exclusively on accessible floating labels and field icons for clean, uncluttered enterprise aesthetics.
4. **Subscript Registered Trademark for BuyFacts**:
   - Rendered as `BuyFacts<sub className={styles.subRegistered}>®</sub>`.
   - Styled via `.subRegistered` with `font-size: 0.55em; vertical-align: sub; line-height: 1;`.
5. **Corporate Email Validation Notice**:
   - Explicit prominent disclosure banner in the section header: *"Email confirmation is required to validate a corporate email address."*
   - Inline reminder placed alongside the age certification checkbox in the form footer.
6. **Mobile Responsiveness**:
   - Single-column stack layout on screens 768px and below (`@media (max-width: 768px)`).
   - Vertical stacking of form footer elements with accessible touch target sizing.
7. **Automated Verification**:
   - Test suite in `tests/contact-form-hp-zbook.test.ts` validating all 5 user requirements, schema transformations, layout compactness, and zero-emoji compliance.

---

## 15. Media Ingestion & 1GB Resumable Upload Architecture

### Overview
BuyFacts supports media uploads up to 1GB (`1024 * 1024 * 1024` bytes) across images, videos, audio recordings, 3D glTF/GLB models, PDFs, and archive packages. To support gigabyte-scale transfers reliably across cloud reverse proxies and mobile/residential networks, the ingestion architecture uses S3 Resumable Multipart chunking.

### Architecture & Upload Modes
1. **S3 Multipart Resumable Upload (Default & Recommended for Large Payloads)**:
   - Divides large files into 5MB chunks (`CHUNK_SIZE = 5 * 1024 * 1024`).
   - A 1GB file produces 205 parts, well within the S3 protocol limit of 10,000 parts.
   - Slices are uploaded directly to MinIO/S3 via presigned PUT URLs, bypassing Node.js server RAM.
   - Automatic retries with exponential backoff handle transient network disconnects per chunk.
   - Session resumption tokens stored in `localStorage` prevent loss of progress during connection loss.
2. **Automatic Route Protection for Payloads > 100MB**:
   - If a user selects "Direct PUT" or "Server Route", files exceeding 100MB are automatically promoted to multipart chunking in `FileUploader.tsx`.
   - This prevents intermediate reverse proxies (e.g., Cloudflare 100MB body cap or Nginx `client_max_body_size`) from abruptly terminating single HTTP requests, while preventing Node.js process out-of-memory crashes.
3. **API Validation Endpoints**:
   - `POST /api/upload/multipart/initiate`: Validates that requested multipart session file size does not exceed 1GB.
   - `POST /api/upload/presign`: Enforces 1GB ceiling on single presigned PUT batch requests.
   - `POST /api/upload`: Enforces 1GB ceiling on direct server form-data uploads.
4. **Automated Verification**:
   - Test suites in `tests/upload-limits.test.ts`, `tests/minio-multipart.test.ts`, and `tests/minio-upload.test.ts` validating exact 1GB boundaries, over-limit rejection, chunk count formulas, and path sanitization.

---

## 16. Content Vault Asset Hub & Social Syndication Pipeline (/vault)

### Overview
The **Content Vault** (`/vault`) is a structured, multi-format resource hub aggregating B2B research articles, videos, PDFs, and audio content, organized by products and dashboard topics with AI-powered keyword indexing. Site visitors are referred to as **"Guests"** throughout the codebase, UX copy, and components.

### Information Architecture & Routing
- **Route**: `/vault`
- **Header Bar**: Global keyword search input (`VaultSearch`) + format filter tabs (`All`, `Articles`, `Videos`, `PDFs`, `Audio`).
- **Left Sidebar**: `TopicSidebar` organizing categories into **Products** (e.g., Cubicon 3D, ResearchLib, TRIAD Framework, Value Quantification) and **Dashboard Topics** (e.g., Research Planning, Survey Design, Story-Based Surveys, Participant Validation, Pattern Insights) with live asset counts.
- **Main Content Area**: Expandable asset list/cards sorted strictly chronologically (`ORDER BY publishedAt DESC`), showing title, format badge, publication date, generated keywords, and topic tags with interactive video players, audio controls, and PDF viewers.

### Database Schema (Prisma)
- **ContentFormat Enum**: `ARTICLE`, `VIDEO`, `PDF`, `AUDIO`.
- **VaultAsset Model**: `id` (CUID), `title`, `description`, `format`, `sourceUrl`, `embedCode`, `topicId`, `keywords` (JSON serialized for SQLite / array for PostgreSQL), `isPublished`, `publishedAt`, `createdAt`, `updatedAt`.
  - Indexes on `publishedAt(sort: Desc)`, `format`, and `topicId`.
- **Topic Model**: `id` (CUID), `name` (unique), `slug` (unique), `category` ("Product" or "Dashboard Topic"), `assets` (relation), `createdAt`.

### PostgreSQL Equivalent Schema Definition
```prisma
enum ContentFormat {
  ARTICLE
  VIDEO
  PDF
  AUDIO
}

model VaultAsset {
  id           String        @id @default(cuid())
  title        String
  description  String?       @db.Text
  format       ContentFormat
  sourceUrl    String?       // YouTube video URL, LinkedIn post URL, PDF/Audio cloud link
  embedCode    String?       // Dynamic embed frame/player if applicable
  topicId      String
  topic        Topic         @relation(fields: [topicId], references: [id])
  keywords     String[]      // AI-generated tags for fast search matching
  isPublished  Boolean       @default(true)
  publishedAt  DateTime      @default(now())
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt

  @@index([publishedAt(sort: Desc)])
  @@index([format])
  @@index([topicId])
}

model Topic {
  id          String       @id @default(cuid())
  name        String       @unique // e.g., "Product A", "Analytics Dashboard"
  slug        String       @unique
  category    String       // "Product" or "Dashboard Topic"
  assets      VaultAsset[]
  createdAt   DateTime     @default(now())
}
```

### Ingestion & AI Auto-Tagging Pipeline (/api/vault/syndicate)
Webhook endpoint receiving new content triggers (YouTube, LinkedIn, manual uploads):
1. **Payload Processing**: Parses title, media URL/file, raw transcript or text body, format, topic, and custom keywords.
2. **AI Keyword Generation**: Passes the incoming text/transcript to an LLM completion API (OpenAI/Claude) with prompt:
   > *"Extract 5 to 7 high-intent search keywords and classify into existing topic categories from the provided text."*
   Falls back to a deterministic NLP keyword extraction engine when external API keys are not supplied.
3. **Storage**: Saves normalized asset to `VaultAsset` table with extracted `keywords` array, topic relation, and default `publishedAt` timestamp.

### Component Architecture
- `app/vault/page.tsx`: Server Component fetching assets and topics based on URL search parameters (`topic`, `format`, `q`).
- `components/vault/VaultLayout.tsx`: Master layout coordinating header bar, format filter tabs, sidebar, and grid.
- `components/vault/TopicSidebar.tsx`: Category filtering by Products and Dashboard Topics.
- `components/vault/AssetGrid.tsx`: Chronological grid container with empty state handling.
- `components/vault/AssetCard.tsx`: Individual asset card featuring format badges, publication date, keyword chips, and interactive media player triggers (YouTube embed, HTML5 video/audio, and embedded PDF viewer).
- `components/vault/VaultSearch.tsx`: Real-time keyword search bar greeting Guests.

### Automated Verification
- Full test suite in `tests/content-vault.test.ts` covering:
  - Utility functions (`parseKeywords`, `serializeKeywords`, `normalizeContentFormat`, `generateYouTubeEmbed`).
  - Deterministic NLP keyword extraction (5 to 7 high-intent keywords).
  - AI keyword generation and topic classification pipeline.
  - Syndication API endpoints (`GET /api/vault/syndicate` and `POST /api/vault/syndicate`).
  - Server-side asset filtering and strict chronological ordering (`publishedAt DESC`).
  - UX terminology compliance ("Guest" / "Guests").
  - Zero-emoji compliance across all source and test files.





---

## 8. Admin Database Dashboard & CRUD Management

The BuyFacts Admin Dashboard at `/admin` provides full visibility and complete CRUD (Create, Read, Update, Delete) capabilities across every model stored in the database.

### 8.1 Scope & Supported Models (17 Models)
The dashboard organizes all 17 Prisma database models into five primary domains:
1. **Identity & Access**:
   - `User`: System user accounts, administrator credentials, and roles. Password hashes are strictly masked in client responses (`[Password Configured]`), and password updates are securely hashed with scrypt before persistence.
2. **Communications & Leads**:
   - `ContactInquiry`: Inbound inquiries from landing pages and contact forms.
   - `NotificationSubscription`: Newsletter and product launch subscribers.
   - `FeedbackSubmission`: Customer feedback, reviews, and star ratings.
3. **Content & Media**:
   - `DashboardButton`: Interactive media trigger buttons, categories, asset URLs, and detailed descriptions (`description`).
   - `MediaAsset`: Storage upload logs for images, videos, audio, and documents.
4. **Cubicon 3D Platform**:
   - `CubiconSequence`: Multi-step 3D validation puzzle sequences.
   - `CubiconTask`: Individual puzzle screens, target coordinates, and orientations.
   - `CubiconSession`: Active and historical participant puzzle sessions.
   - `CubiconAttempt`: Individual task attempt telemetry, click data, and results.
   - `CubiconRegistration`: Onboarding participant profiles.
   - `CubiconShare`: Viral peer invitations and share links.
5. **Research Lib Platform**:
   - `ResearchLibSurvey`: Dynamic surveys with blanks, combos, widgets, and timing rules.
   - `ResearchLibResponse`: Participant survey responses and answers.
   - `ResearchLibTimer`: Active session and pause timer states.
   - `ResearchLibElement`: Interactive canvas element states.
   - `ResearchLibAppState`: Runtime application state snapshots.

### 8.2 Dashboard Features
- **Overview & Domain Metrics**: High-level statistical cards showing total records across the entire database, model counts, and domain breakdowns.
- **Model Table Explorer**: Paginated, sortable, and searchable tables for any selected model.
- **Live Search**: Full-text searching across model-specific string fields.
- **Record Inspector**: Modal providing detailed field-by-field breakdown with syntax-highlighted JSON rendering for structured fields (such as coordinates, clicks, or survey states) and one-click JSON copying.
- **Create Record Modal**: Dynamic forms with typed inputs (strings, numbers, booleans, dropdown selects, and JSON payload editors).
- **Edit Record Modal**: Prefilled editing interface with live field validation.
- **Delete Confirmation**: Guarded modal confirmation before permanent removal of records.
- **Data Export**: One-click CSV and JSON export for the currently selected model.
- **Authentication Gate**: Inline login card protecting the dashboard; unauthenticated visitors cannot view or query data.

### 8.3 CRUD API Reference (`/api/admin/database`)

All operations require an authenticated admin session (JWT Bearer header or HTTP-only session cookie).

#### `GET /api/admin/database?action=summary`
Returns counts for all 17 models, aggregate totals, category summaries, and recent activity records.

#### `GET /api/admin/database?action=table&table=<model>&page=1&limit=25&search=<query>&sortBy=<field>&sortOrder=<asc|desc>`
Returns paginated, searchable, and sorted records for the specified model along with field metadata and total row count. Sensitive fields such as `passwordHash` are sanitized.

#### `POST /api/admin/database`
Creates a new record in the specified table.
- **Payload**: `{ "table": "contactInquiry", "data": { ... } }`
- **Password Handling**: If creating a `User`, the `password` field is automatically hashed before writing to the database.

#### `PUT /api/admin/database`
Updates an existing record by ID in the specified table.
- **Payload**: `{ "table": "dashboardButton", "id": "btn-srv-001", "data": { ... } }`
- **Password Handling**: If updating a `User`, supplying a new `password` value securely rehashes the password; leaving it blank preserves the existing hash.

#### `DELETE /api/admin/database`
Permanently deletes a record by ID.
- **Payload** (or query params): `{ "table": "mediaAsset", "id": "asset-uuid-001" }`

### 8.4 Cubicon Visual Coordinate Picker System

To streamline Cubicon task configuration and eliminate manual developer console copy-pasting of `{ x, y, z }` coordinates, the platform provides an interactive visual coordinate picker.

#### Key Capabilities:
- **Direct Visual Capture**:
  - Displays the task's face texture mapped onto the selected screen face (`Active_front`, `Active_side_r`, `Active_back`, `Active_side_l`, `Active_top`, `Active_bottom`).
  - Supports both **Surface View** (instant 2D face projection with crosshairs and measurement grid) and **Live 3D Cube Canvas** (embedded Three.js scene communicating in real-time via `postMessage`).
- **Interaction Modes**:
  - **Single-Click (`Selection`)**: Clicking anywhere on the screen drops a target pin (Pin 1) and captures normalized `{ x, y, z: 1.0 }` coordinates.
  - **Multi-Point Drag (`Anticipation` / Drawing)**: Supports sequential clicking or mouse/touch drag gestures to capture up to 3 waypoints:
    - Point 1 (Start Point, green marker)
    - Point 2 (Mid Point, cyan marker)
    - Point 3 (End Point, purple marker)
    - Waypoints are connected by a dynamic dotted trajectory path line.
- **Form Auto-Population**:
  - Clicking "Apply to Task" automatically populates:
    - `correctCoordinates`: JSON array string `[{"x": ..., "y": ..., "z": 1.0}, ...]`
    - `startPoint`: JSON object string for Point 1
    - `midPoint`: JSON object string for Point 2 (or empty)
    - `endPoint`: JSON object string for Point 3 (or Point 2 if 2-point drag)
- **Console Log Import Helper**:
  - Includes a quick import bar to paste raw console logs (e.g. `x: -0.25, y: 0.30, z: 1.0` or raw JSON); the parser automatically parses coordinates and renders pins on the image.
- **Integration Points**:
  - **Sequence Engine (`/cubicon/analytics` Tab 5)**: Available directly inside both the Create Sequence modal and the Sequence Tasks editor.
  - **Admin Database CRUD (`/admin`)**: Available alongside the `correctCoordinates` field when creating or editing `CubiconTask` records.

### 8.5 Cubicon Rotation Mechanics and Standalone Coordinate Picker Testing

#### 1. Rotation Snapping Prevention Architecture
- **Continuous Phase Tracking**: Rather than clobbering `targetRotation.current` with static angles in `[0, 2PI]`, the model helper `getDirectionalRotationForScreen` advances rotation strictly in the designated direction (`left` -> -90 deg, `right` -> +90 deg).
- **No Reverse Snapping**:
  - When transitioning between tasks, if the target screen is already front-facing, no rotation delta is introduced.
  - If a turn is needed, it steps forward by `(currentFaceIndex - targetFaceIndex + 4) % 4` intervals of 90 degrees in the configured direction.
  - Epsilon snapping (`Math.abs(diff) < 0.0005`) in `useFrame` prevents micro-jitter and floating-point drift.
  - Previous task textures are cleared during material transitions to prevent texture ghosting across faces.

#### 2. Standalone Testing of Coordinate Picker in Cubicon
The Cubicon 3D app (`c:\Users\USER\cubicon`) includes a dedicated standalone coordinate picker environment:
- **How to Start Standalone Cubicon**:
  ```bash
  cd c:\Users\USER\cubicon
  npm run dev
  ```
  Vite launches at `http://localhost:5173`.
- **How to Test the Coordinate Picker**:
  1. **Direct UI Switcher**: On the landing/welcome screen, click the **"Coordinate Picker Mode"** button.
  2. **URL Query Parameter**: Navigate directly to:
     `http://localhost:5173/?picker=true`
     Optionally pass screen face and texture image:
     `http://localhost:5173/?picker=true&screen=Active_side_l&image=arts/Puzzle2.webp`
- **Standalone Picker Features**:
  - **Screen Face Buttons**: Switch between `Front` (`Active_front`), `Left` (`Active_side_l`), `Back` (`Active_back`), and `Right` (`Active_side_r`) with instant 3D alignment.
  - **Texture Presets**: Switch between `Puzzle 1`, `Puzzle 2`, `Puzzle 3`, and `Logo`.
  - **Mode Toggle**: Switch between `Single Click` (1 point) and `Drag` (up to 3 waypoints).
  - **Live Coordinates HUD**: Real-time display of Point 1 (Start), Point 2 (Mid), Point 3 (End) `{ x, y, z }`.
  - **Copy JSON**: One-click clipboard copy of the formatted coordinates array with visual confirmation.

---

## 9. S3 Storage Explorer, Hierarchical Browsing & Resumable Upload

The BuyFacts Media Console (`/file-upload`) provides enterprise-grade object storage management and batch ingestion for S3-compatible object stores (MinIO/AWS S3).

### 9.1 S3 Multipart Chunked Resumable Upload Engine
- **Chunk Slicing**: Slices files up to 1GB into 5MB byte chunks (`Blob.prototype.slice`) with unique ETags.
- **Resilience & Auto-Retry**: Automatically retries failed chunks with exponential backoff up to 3 times before failing.
- **Local State Recovery**: Persists upload session IDs and progress in `localStorage` to resume interrupted or stalled uploads across network drops.
- **Directory Crawler**: Recursively extracts nested folder trees from drag-and-drop actions or the folder picker (`webkitdirectory`), preserving subfolder structure under the chosen destination prefix.

### 9.2 Dynamic Nested Folder Discovery & Hierarchical Storage Explorer
- **Dynamic Tree Discovery**: Discovers all ancestor folder prefixes across the entire bucket on the fly without relying on static preset lists.
- **Explicit Folder Markers**: Supports creating empty subfolders via zero-byte directory markers (`.keep`), discovering them immediately prior to file placement.
- **Interactive Breadcrumb Navigation**: Clickable breadcrumb trail (`Root / [parent] / [subfolder]`) with instant level jumping and one-click "Up" navigation.
- **Subfolder Cards**: Immediate subfolders are displayed as navigable cards with item counts and shortcut actions ("Upload here" and "Delete folder").
- **View Mode Switching**:
  - **Tree View**: Folders first, direct files only; click into folders to drill down.
  - **Flat View**: Shows all files recursively matching the current prefix.
- **Upload Destination Synchronization**: Clicking "Upload to this folder" in the explorer instantly targets that subfolder in the uploader component.

### 9.3 Storage API Reference

#### `GET /api/storage/files`
Lists storage objects with hierarchical directory tree metadata.
- **Query Parameters**:
  - `folder`: Folder prefix path (e.g. `cubicon`, `cubicon/models`, or empty for root).
  - `view`: `hierarchical` (default) or `flat`.
- **Response Structure**:
  ```json
  {
    "success": true,
    "currentFolder": "cubicon/models",
    "breadcrumbs": [
      { "name": "Root", "path": "" },
      { "name": "cubicon", "path": "cubicon" },
      { "name": "models", "path": "cubicon/models" }
    ],
    "subfolders": [
      { "name": "character", "path": "cubicon/models/character", "itemCount": 4 }
    ],
    "files": [
      { "objectKey": "cubicon/models/scene.glb", "fileName": "scene.glb", "folder": "cubicon/models", "size": 1400230, "lastModified": "2026-10-16T12:00:00.000Z", "publicUrl": "..." }
    ],
    "allFolders": ["cubicon", "cubicon/models", "cubicon/models/character", "products-services", ...],
    "totalCount": 1
  }
  ```

#### `POST /api/storage/folders`
Creates an explicit empty directory marker in MinIO.
- **Payload**: `{ "folderPath": "cubicon/models/scenarios" }`
- **Response**: `{ "success": true, "folderPath": "cubicon/models/scenarios", "message": "..." }`

#### `DELETE /api/storage/folders`
Recursively deletes a folder prefix and all objects inside it.
- **Payload**: `{ "folderPath": "cubicon/models/scenarios" }`
- **Response**: `{ "success": true, "deletedCount": 3, "message": "..." }`

### 9.4 Client-Side Image Optimization & WebP Conversion
- **In-Memory Conversion**: JPG, JPEG, PNG, and BMP image assets are automatically converted to modern WebP format directly in browser memory before network upload begins.
- **Toggle Control**: Users can toggle auto-conversion on or off via the `Auto-WebP: ON (85% Quality)` control in `FileUploader.tsx`.
- **Bandwidth & Storage Savings**: Cuts image byte sizes by up to 80% without noticeable visual fidelity degradation.
- **Fidelity Preservation**: SVGs (vector graphics) and animated GIFs are automatically preserved in their native formats without canvas rasterization.
- **Hierarchy Retention**: File extensions in relative paths (e.g. `assets/images/header.jpg` -> `assets/images/header.webp`) are automatically updated and tracked.
- **Visual Feedback**: Queue items display clear savings metrics (e.g. `WebP (-68%)`) and tooltip comparisons with original file sizes.

### 9.5 Persistent MediaAsset Registry & Database Asset IDs
All assets stored in the MinIO object bucket maintain canonical database identity in PostgreSQL:
- **`MediaAsset` Table Schema**:
  - `id`: Unique identifier (UUID string, primary key).
  - `objectKey`: S3/MinIO object key path (e.g. `cubicon/1788505108337-1zkn2t-Puzzle1.webp`). Indexed for high-speed queries (`@@index([objectKey])`).
  - `folder`: Storage folder prefix (e.g. `cubicon`, `products-services`). Indexed (`@@index([folder])`).
  - `fileName`: Original file basename.
  - `fileType`: MIME content type string (e.g. `image/webp`, `video/mp4`, `application/pdf`).
  - `fileSize`: File byte length.
  - `publicUrl`: Full public CDN access URL.
  - `uploadedAt`: Upload timestamp (`DateTime @default(now())`).
  - `updatedAt`: Auto-updating modification timestamp (`DateTime @updatedAt`).

- **Automated Lifecycle Synchronization**:
  1. **Upload Ingestion (`POST /api/media-assets`)**: Both single-file and batch uploads automatically write database records with generated asset UUIDs. When an `objectKey` already exists, an upsert is performed to prevent duplicate records.
  2. **Storage Move Tracking (`POST /api/storage/move`)**: Relocating an asset from one folder to another updates the `objectKey`, `folder`, and `publicUrl` fields in `MediaAsset` (matching by existing `objectKey`, with fallback to `publicUrl`).
  3. **Storage Deletion Cleanup (`DELETE /api/storage/files`)**: Deleting a file from MinIO automatically purges matching `MediaAsset` records by `objectKey` (with fallback to `publicUrl` for legacy records).
  4. **Targeted Asset Record Deletion (`DELETE /api/media-assets`)**: Supports granular deletion by `{ "objectKey": "..." }` or `{ "id": "..." }`, as well as full history purge when no filter is supplied.

- **Bulk Storage Synchronization Script**:
  - Run `npx tsx scripts/sync-minio-assets.ts` to crawl all existing objects in the MinIO bucket, backfill missing `objectKey` and `folder` fields on legacy records, and insert canonical `MediaAsset` rows for any untracked bucket files. Empty directory placeholders (`.keep`) are automatically skipped.

- **Visual Asset ID Badging**:
  - The Media Console (`/file-upload`) surfaces the database asset `id` directly within both the Upload History log and the Storage Explorer item details, enabling administrators to easily cross-reference database IDs with storage files.


---

## 10. Cubicon Visual Coordinate Picker & Bidirectional Data Synchronization

- **Moveable & Collapsible 3D Picker HUD**: In 3D coordinate picker mode (`?picker=true&admin=true`), the overlay panel is draggable via its header bar (`:: PICKER`) and collapsible into a compact pill so it never blocks the 3D cube face.
- **Complete Bidirectional Task Data Synchronization**:
  - Full two-way live data synchronization connects the form modals (`/admin` and `/cubicon/analytics`), the `CubiconCoordinatePicker` modal, and the embedded 3D Cubicon iframe across all task parameters:
    1. **`questionType`**: Normalized via `normalizeQuestionType` (`"Selection"` for single-click tasks and `"Anticipation"` for multi-point drag tasks). Changing the type in the form modal, the picker toolbar, or the 3D HUD immediately synchronizes across all layers and clears stale points.
    2. **`screen`**: Changing the face in the form modal (`Active_front`, `Active_side_r`, `Active_back`, `Active_side_l`, `Active_top`, `Active_bottom`), the picker toolbar, or the 3D HUD buttons immediately updates the active face without reloading the iframe.
    3. **`image`**: Selecting a texture from the CDN gallery, custom URL input, or 3D HUD buttons immediately updates the texture in the form record, picker surface, and 3D cube model.
    4. **`correctCoordinates` and Waypoints**: Capturing clicks/drags in 2D or 3D live-updates `correctCoordinates`, `startPoint`, `midPoint`, and `endPoint` in the parent form data via `onDataChange`, with final persistence on `onApply`.
  - Echo loops and state wiping on re-render are prevented by reference tracking (`wasOpenRef`, `prevInitial*Ref`), ensuring active coordinate plotting is never reset prematurely.

- **Thumbnail Optimization & Fast Gallery Loading (`/api/cubicon/thumbnail`)**:
  - The Coordinate Picker thumbnail strip loads compact 160px WebP thumbnails via `/api/cubicon/thumbnail?url=...&w=160` instead of downloading multi-megabyte full-resolution assets (such as 71MB PNGs) for thumbnail cards.
  - The thumbnail endpoint resizes images on the fly using `sharp`, validates host safety to prevent SSRF, and caches generated thumbnails on disk with long-term immutable cache headers (`Cache-Control: public, max-age=31536000, immutable`).
  - Selecting an image continues to assign the full-resolution `publicUrl` to the 3D model screen texture and 2D target coordinate surface.

---

## 11. Centralized Logging & Observability

Every operational event the application emits — HTTP requests, email dispatch, storage operations, panel verification, rate-limit hits and unhandled errors — is recorded in one place and readable from one dashboard. Logging is self-hosted: events live in the project's own PostgreSQL database (`LogEvent` table) with no external observability vendor and no extra npm dependency.

### 11.1 Two trails, two purposes
| Trail | Table | Purpose |
|---|---|---|
| Security audit | `AuditLog` (`lib/auth/audit.ts` → `writeAudit()`) | Who did what: sign-ins, role changes, deletions. Unchanged by this work. |
| Operational log | `LogEvent` (`lib/observability/logger.ts`) | What the system did: requests, latency, mail, storage, errors, client crashes. |

### 11.2 Emitting an event
```ts
import { logError, logWarn, logInfo } from "@/lib/observability/logger";

logError("contact.error", err, { category: "http", route: "/api/contact" });
logWarn("security.rate_limit.exceeded", "Rate limit hit", { category: "security", ip });
logInfo("mail.send.succeeded", "Verification email dispatched", { category: "mail" });
```
- **Levels**: `debug` → `info` → `warn` → `error` → `fatal`. Minimum level is `LOG_LEVEL` (`info` in production, `debug` otherwise).
- **Categories**: `http`, `auth`, `db`, `mail`, `storage`, `panel`, `cubicon`, `security`, `system`.
- **Naming**: dotted, `area.what_happened` (`http.request.end`, `mail.send.failed`, `system.client_error`).
- **Never throws**: a logging failure falls back to `console` and never breaks the request it records.
- **Never blocks**: writes go through a bounded in-process queue and are flushed in the background (`flushLogs()` awaits them, used by tests).
- **Never stores secrets**: every row passes through `lib/observability/redact.ts` — passwords, tokens, `sig`, API keys, cookies and card fields become `[redacted]`; strings are truncated.

### 11.3 Request correlation
Routes are wrapped with `withRequestLogging` (`lib/observability/request.ts`):
```ts
export const POST = withRequestLogging(handler, { route: "/api/contact" });
```
Each request gets a request id (an inbound `x-request-id` is reused, otherwise a UUID), which is
- echoed in the `x-request-id` response header,
- attached to the `http.request.end` / `http.request.failed` / `http.request.error` event with method, route, status and duration,
- available inside the handler via `currentRequestId()` and `requestLogContext()`, so mail/storage logs made during the request carry the same id,
- returned to the caller as `requestId` when the handler throws (the wrapper answers with a JSON 500 instead of an unhandled crash).

Numeric and UUID path segments are collapsed (`/api/admin/users/42` → `/api/admin/users/[id]`) so route latency groups correctly.

### 11.4 What is instrumented
- **HTTP**: routes wrapped with `withRequestLogging` (contact, cubicon-share, cubicon-feedback, cubicon-panel/validate, observability endpoints — extend the same way).
- **Mail**: every `lib/resend.ts` dispatch site logs `mail.send.succeeded` / `mail.send.failed`.
- **Rate limits**: `lib/security/rate-limiter.ts` logs `security.rate_limit.exceeded` with the IP, action and window.
- **Browser crashes**: `app/error.tsx` and `app/global-error.tsx` post to `/api/observability/client-error` (rate-limited, redacted) → `system.client_error`.
- **Process-level crashes**: `instrumentation.ts` records `system.unhandled_rejection`, `system.uncaught_exception` and `system.node_warning`. That file is compiled for both runtimes, so it stays Node-free and lazily imports `instrumentation.node.ts` (which holds the `process.on` listeners) only when `NEXT_RUNTIME === "nodejs"`.

### 11.5 Reading the log
`/admin` → **Observability** tab (super admin only), backed by `GET /api/admin/observability`:
- requests, error rate and p50/p95 latency for the last 24 hours,
- volume by level and category, clickable as filters,
- per-route latency table (count, errors, p50/p95/p99, max); click a route to filter the feed,
- the event feed with level, category, timestamp, route, status, duration, actor, IP, and expandable JSON context/stack,
- auto-refresh (15s), text search (event, message, route, request id), CSV export and a purge button.

`DELETE /api/admin/observability?purge=30d` applies the retention window (30 days is the default in the UI). Both endpoints require the `manage_super_admins` capability, matching `/api/admin/audit`.

### 11.6 Tests
`tests/observability-logging.test.ts` covers redaction, level filtering, row building, a failing sink never throwing, request-id reuse and propagation, 4xx/5xx classification, the 500-on-throw path, route-label normalisation and rate-limit events.

### 11.7 Distributed / Multi-Instance Throttling

Rate limits are shared by every instance through PostgreSQL, so running behind a load balancer with several app servers no longer multiplies the allowance.

- **One counter row per (key, window)** in `ThrottleCounter` (`prisma/schema.prisma`): `key` = `<namespace>:<action>:<identifier>`, `windowStart` is the fixed window start, plus `count` and `windowSeconds`. `RATE_LIMIT_NAMESPACE` (default `buyfacts`) lets several deployments share a database.
- **The window comes from the database clock.** `checkRateLimitAsync` asks `currentWindow()` for `to_timestamp(floor(epoch / windowSeconds) * windowSeconds)` — the one clock every instance agrees on — so clock skew between servers can never open a second budget mid-window.
- **The decision is one atomic statement.** `INSERT … ON CONFLICT ("key","windowStart") DO UPDATE SET count = count + 1 WHERE count < max RETURNING count`. No row returned means over the limit; a row means the caller was counted, and its value gives `remaining`. PostgreSQL serialises contending instances on the primary key, so concurrent requests cannot overshoot.
- **Never fails a request.** If the database cannot answer (or `ThrottleCounter` has not been migrated), the limiter logs `security.throttle.degraded`, falls back to the in-process store for that instance for 30 seconds, and reports `degraded: true` / `store: "memory"` on the result.
- **Housekeeping.** Expired windows are pruned at most once an hour, by whichever instance gets there first (`security.throttle.pruned`).
- **Calling it.** Route handlers use `await checkRateLimitAsync(ip, "contact")`. `checkRateLimit` remains as the synchronous single-process limiter for tests and non-async callers.
- **Tests.** `tests/distributed-throttling.test.ts` simulates two instances sharing a fake store, fires 20 concurrent requests at a limit of 5 (exactly 5 pass), covers the outage path, and exercises the real PostgreSQL store (skipped when no database is reachable).

---

## 12. Payment Infrastructure & Database Tables

BuyFacts processes Founding Client ($100.00 USD one-time) payments via **PayPal / Venmo Hosted Checkout** with zero raw card credential storage.

### 12.1 Database Models (`prisma/schema.prisma`)
- **`Payment`**: Core order and capture ledger (`id`, `registrationId`, `foundingClientId`, `provider`, `environment`, `orderId`, `transactionId`, `amount`, `currency`, `status`, `payerEmail`, `payerName`, `payerAccountId`, `description`, `failureReason`, `approvedAt`, `capturedAt`, `createdAt`, `updatedAt`).
- **`PaymentEvent`**: Append-only lifecycle audit trail (`id`, `paymentId`, `orderId`, `eventType`, `status`, `provider`, `message`, `payload`, `createdAt`) tracking `order.created`, `order.captured`, `order.capture_failed`, and webhook transitions.
- **`PaymentRefund`**: Refund and adjustment ledger (`id`, `paymentId`, `refundId`, `amount`, `currency`, `reason`, `status`, `initiatedBy`, `processedAt`, `createdAt`, `updatedAt`).
- **`PaymentWebhookEvent`**: Idempotent log of incoming PayPal/Venmo webhooks (`id`, `provider`, `externalEventId`, `eventType`, `orderId`, `transactionId`, `status`, `payload`, `errorMessage`, `processedAt`, `createdAt`).

All four tables are registered under the **Payments & Billing** category in `lib/admin/schemaRegistry.ts` for visibility in `/admin`.

### 12.2 Payment API Endpoints
- **`POST /api/payments/create-venmo-order`**: Creates a PayPal/Venmo checkout order (or sandbox fallback `MOCK_VENMO_ORDER_*`), persists a `Payment` row (`status: "created"`), and logs an `order.created` `PaymentEvent`.
- **`POST /api/payments/capture-venmo-order`**: Captures an approved order, upserts the `Payment` record to `completed`, logs an `order.captured` `PaymentEvent`, issues/links the `FoundingClient` panel record, sends the receipt email via Resend, and syncs to Zoho Books/CRM.
- **`POST /api/payments/webhook`**: Idempotent webhook receiver deduplicating on `externalEventId` in `PaymentWebhookEvent` and reconciling `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.CAPTURE.DENIED`, `PAYMENT.CAPTURE.DECLINED`, and `PAYMENT.CAPTURE.REFUNDED` events.

### 12.3 Tests
- `tests/payment-tables.test.ts` and `tests/cubicon-panel-issuance.test.ts` cover order creation, capture persistence, FoundingClient linkage, webhook idempotency, refund recording, and admin registry coverage.
