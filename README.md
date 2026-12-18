# SaaS Development Control Board

A collaborative, real-time Kanban development whiteboard built for educational SaaS teams (coaching institutes, tutoring centres, and universities) using **React, TypeScript, Vite, Tailwind CSS, dnd-kit, and Convex**.

## Key Features

- **Frictionless & Verified Identity**: First-time visitors enter a display name ("What should we call you?") backed by persistent Convex sessions. Team members can upgrade or sign in via email/password for verified roles (`owner`, `developer`, `collaborator`).
- **Kanban Development Board**: Drag-and-drop cards across **Not Started**, **In Progress**, and **Done** with `@dnd-kit/core`, plus a status dropdown fallback in the detail drawer and quick-add buttons per column.
- **Cross-Category Global Urgent Panel**: Critical and High priority issues remain prominently visible in a collapsible global urgent panel and header counters regardless of which category filter is selected.
- **6 Project Categories**: `General / UI`, `Additions`, `Teacher Portal`, `Admin Portal`, `Uni Portal`, `Others`.
- **Advanced Priority Management**: `Critical`, `High`, `Medium`, `Low` with multi-select filtering, sorting, clickable priority summary cards, escalation history, and priority analytics.
- **Attachments & Screenshots**: Multi-file upload to **Convex File Storage** (`JPG`, `JPEG`, `PNG`, `WEBP`, `PDF`, `DOCX`, `XLSX`, `TXT`, max 10 MB) with image previews and download links.
- **Permanent Activity History**: Convex mutations atomically record every creation, edit, status move, priority escalation, assignment, comment, attachment upload/removal, and soft-delete/restore with `usernameSnapshot`.
- **Real-Time Collaboration**: Automatic reactive live updates across all connected browsers via Convex queries.

---

## Setup & Deployment Guide (No Credit Card Required)

### 1. Create a Convex Deployment
1. Sign in to [dashboard.convex.dev](https://dashboard.convex.dev) with GitHub.
2. Create a new project & deployment (pick **EU (Ireland)** or **US East** to avoid regional surcharges).

### 2. Push the Convex Schema & Functions
In your project folder (`saas-dev-control-board`):
```bash
npm install
npx convex dev
```
This links your local project to your Convex deployment, pushes `convex/schema.ts`, `convex/auth.ts`, and `convex/board.ts`, and automatically creates `.env.local` with `VITE_CONVEX_URL`.

> **Note on Board Owner**: The very first user who joins on a fresh deployment is automatically assigned the `owner` role. All subsequent guest users default to `collaborator`, while invited emails automatically receive their invited role.

### 3. Local Development & Verification
```bash
npm run dev
```
Run typechecking, unit tests, and production build:
```bash
npm run typecheck
npm test
npm run build
```

### 4. Deploy Backend to Production & Frontend to GitHub Pages
1. Deploy your Convex functions to production:
   ```bash
   npx convex deploy
   ```
   Copy the **Production Deployment URL** (`https://xxxx.convex.cloud`).
2. Push this repository to GitHub (`main` branch).
3. In your GitHub repository, go to **Settings → Secrets and variables → Actions** and add:
   - `VITE_CONVEX_URL` = your Convex production URL
4. Go to **Settings → Pages** and set **Source** to **GitHub Actions**.
5. Push to `main` (or trigger the workflow manually) and share your `https://<your-username>.github.io/<repo-name>/` URL with your colleagues!
