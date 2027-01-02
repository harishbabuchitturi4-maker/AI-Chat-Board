# NOVA AI – AI Chat Board & Intelligent Assistant

**Founded by Harish Babu Chitturi** · GitHub: [harishbabuchitturi4-maker/AI-Chat-Board](https://github.com/harishbabuchitturi4-maker/AI-Chat-Board)

A full-stack, production-style AI Chatbot Web Application powered by **React**, **Vite**, **Tailwind CSS**, **Node.js**, **Express**, **Google Gemini API**, **Clerk Auth**, **Firebase Authentication**, and **Cloud Firestore**.

## Features

- **Real-Time Streaming AI Chat**: Server-Sent Events (SSE) streaming via Google Gemini API (`gemini-3.1-flash-lite`, `gemini-3-flash-preview`, `gemini-3.5-flash-lite`, `gemini-flash-latest`), with stop-generation, auto-scroll, typing indicators, copyable responses, and response regeneration.
- **Rich Markdown & Syntax Highlighting**: Full GFM Markdown rendering (`react-markdown`, `remark-gfm`) with themed code blocks (`react-syntax-highlighter`) and one-click code copy buttons.
- **AI Studio Tools**:
  - **Code Explainer**: Line-by-line analysis, complexity notes, and edge-case improvements.
  - **Study Assistant**: Mental models, key concepts, examples, and comprehension checks.
  - **Content Writer**: Tone-matched copywriting and structured drafts.
  - **Project Idea Generator**: Concept blueprints, MVP features, and recommended tech stacks.
  - Seamless **"Open in Chat"** handoff to continue exploring any tool output.
- **Firestore Chat History**: Create, auto-save, search, rename, clear, and delete conversations per authenticated user.
- **Chat Export**: Download any conversation in Markdown (`.md`), JSON (`.json`), or Plain Text (`.txt`).
- **Authentication & Open Guest Mode**:
  - Open directly into the dashboard with local browser storage (`REQUIRE_AUTH=false` by default).
  - Optional Email/Password registration & login + Google Sign-In via Firebase Auth (syncs chat history to Firestore; set `REQUIRE_AUTH=true` in `.env` to enforce Firebase ID token verification on all backend routes).
  - Gemini API keys remain strictly server-side in `.env`.
- **Responsive Dark/Light UI**: Glassmorphic dark theme (`#090D18` / `#101827` / `#7C5CFC` / `#00D4FF`) with a light mode switcher and mobile slide-over drawer.

## Project Structure

```text
nova-ai/
├── client/
│   ├── src/
│   │   ├── components/      # UI components (Sidebar, MessageBubble, ChatInput, MarkdownRenderer, etc.)
│   │   ├── hooks/           # Context hooks (useAuth, useTheme, useToast)
│   │   ├── layouts/         # DashboardLayout
│   │   ├── pages/           # ChatDashboard, ToolsPage, SettingsPage, LoginPage, SignupPage
│   │   ├── services/        # Firebase SDK, Firestore storage, API streaming, Export service
│   │   ├── styles/          # Tailwind CSS & Markdown typography
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── tailwind.config.js
│   └── vite.config.js
├── server/
│   ├── controllers/         # Chat & health controllers
│   ├── middleware/          # Firebase Auth verification & error handlers
│   ├── routes/              # Express API routes (/api/health, /api/chat, /api/chat/stream, /api/tools/generate)
│   ├── services/            # Gemini SDK integration & input validation
│   └── server.js
├── .env.example
├── .gitignore
├── firestore.rules
└── README.md
```

## Setup Instructions

### 1. Install Dependencies

From the `nova-ai/` directory:

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` inside `nova-ai/`:

```bash
cp .env.example .env
```

### 3. Configure Google Gemini API

1. Visit [Google AI Studio](https://aistudio.google.com/apikey) or [Google Cloud Console](https://console.cloud.google.com/apis/credentials) and create a Gemini API key.
2. Set `GEMINI_API_KEY` in `nova-ai/.env`:
   ```env
   GEMINI_API_KEY=your_actual_gemini_api_key
   GEMINI_MODEL=gemini-3.1-flash-lite
   ```
   > **Security Note:** Never prefix `GEMINI_API_KEY` with `VITE_` and never commit `.env`.

### 4. Configure Firebase (Auth + Firestore)

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a project.
2. **Enable Authentication**:
   - Open **Build -> Authentication -> Sign-in method**.
   - Enable **Email/Password** and **Google**.
3. **Create Cloud Firestore**:
   - Open **Build -> Firestore Database -> Create database**.
   - Deploy the security rules from `firestore.rules` so each user can only access their own `users/{uid}` documents.
4. **Register a Web App**:
   - Go to **Project Settings -> General -> Your apps -> Add app (Web)**.
   - Copy the Firebase config values into `nova-ai/.env`:
     ```env
     FIREBASE_PROJECT_ID=your_project_id
     VITE_FIREBASE_API_KEY=your_web_api_key
     VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
     VITE_FIREBASE_PROJECT_ID=your_project_id
     VITE_FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
     VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
     VITE_FIREBASE_APP_ID=your_app_id
     ```
   - *(Optional for production)* You can also set `FIREBASE_SERVICE_ACCOUNT_JSON` on the server for full Firebase Admin SDK token verification.

### 5. Run the Application Locally

Start the backend server (Terminal 1):

```bash
npm run dev:server
```

Start the frontend dev server (Terminal 2):

```bash
npm run dev:client
```

Open `http://localhost:5173` in your browser.

## Testing the Application

1. Open `http://localhost:5173` and click **Create one** to sign up with Email/Password or **Continue with Google**.
2. Send a message from the Welcome Screen suggestion cards or type your own prompt and press **Enter** (`Shift+Enter` for a new line).
3. Verify streaming responses, syntax-highlighted code blocks with **Copy code**, **Copy**, **Regenerate**, **Clear**, and **Export** (`.md`, `.json`, `.txt`).
4. Rename, search, reload, and delete conversations in the sidebar.
5. Open **AI Studio** (`/tools`) to test Code Explainer, Study Assistant, Content Writer, and Idea Generator, then click **Open in Chat**.
6. Open **Settings** (`/settings`) to verify **System Status** indicators, change models, adjust temperature, and switch between Dark and Light mode.

## Deployment (Vercel — Full-Stack JavaScript)

This project is **100% JavaScript** (`.js` / `.jsx`) and pre-configured for single-project full-stack deployment on **Vercel** via [vercel.json](vercel.json) and [api/index.js](api/index.js):

1. Push the repository to GitHub (`.env` is gitignored).
2. Import `harishbabuchitturi4-maker/AI-Chat-Board` in **Vercel** (root directory is already the repository root).
3. Add the following **Environment Variables** in Vercel Project Settings:
   - `GEMINI_API_KEY` (server-only)
   - `GEMINI_MODEL` (`gemini-3.1-flash-lite`)
   - `CLERK_SECRET_KEY` (server-only, if using Clerk)
   - `VITE_CLERK_PUBLISHABLE_KEY` (if using Clerk)
   - `FIREBASE_PROJECT_ID`, `VITE_FIREBASE_*` (optional, if using Firebase)
   *(Leave `VITE_API_BASE_URL` empty so `/api/*` routes directly to the Vercel Serverless Function in the same origin.)*
4. Click **Deploy** — Vercel builds `client/dist` and serves `/api/*`, `/robots.txt`, and `/sitemap.xml` through `api/index.js` -> `server/app.js`.
5. Add your deployed `*.vercel.app` domain to Clerk / Firebase authorized domains so sign-in works in production.

## Google Search Indexing (SEO)

NOVA AI includes SEO meta tags, Open Graph & Twitter cards, JSON-LD structured data (`SoftwareApplication`, `WebSite`, and Founder **Harish Babu Chitturi**), `/robots.txt`, and a dynamic `/sitemap.xml`.

After deploying to Vercel (or your custom domain):
1. Open [Google Search Console](https://search.google.com/search-console) and add your deployed domain as a property.
2. Verify ownership (HTML tag or DNS/Vercel verification).
3. Submit `https://<your-deployed-domain>/sitemap.xml` under **Sitemaps** and request indexing for `/` so Google indexes **NOVA AI** and **Harish Babu Chitturi**.
