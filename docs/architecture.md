# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Keep React components focused on rendering and interaction. Fetch through the shared API client using relative `/api` paths and show accessible loading, error, success, and empty states.
- Logic tier decision: Keep Express routes as thin HTTP adapters and put validation and business rules in the service layer. Return deliberate 4xx responses for invalid input or missing records and let unexpected failures reach the error handler.
- Data tier decision: Use Mongoose schemas for required fields, references, and safe defaults. Seed fixtures idempotently with upserts and preserve unrelated records.
- Activity tracking approach: Validate submitted user and team IDs and existence before writing. Store the references, activity type, and minutes; calculate one point per minute and set the occurrence time on the server.
- Team management approach: Require a name and mascot, default omitted members to an empty list, and preserve the submitted name and mascot in create and list responses.
- Leaderboard approach: Sum activity points by team, sort by total descending with team name as a stable tie-breaker, and assign 1-based ranks.
- Workout suggestions approach: Find the user by email, prefer workouts matching their fitness goal, otherwise use recent activity as the focus, include a human-readable reason, and return a deliberate 4xx when the user does not exist.

## Test plan

Run focused tests from data to presentation, then build both applications:

1. `npm run test:data --prefix octofit-tracker/backend` — schema validation, defaults, and idempotent seed failures indicate a data-tier contract problem.
2. `npm run test:api --prefix octofit-tracker/backend` — activity/team status or payload failures, incorrect leaderboard totals/ranks, or mismatched suggestions indicate a route/service contract problem. A 5xx for invalid or missing input indicates missing deliberate validation.
3. `npm test --prefix octofit-tracker/frontend` — rendered content or API request failures indicate a presentation/data-integration problem; missing status, empty-state, or alert assertions indicate an accessibility/state-handling problem.
4. `npm run build --prefix octofit-tracker/backend` — failures indicate backend TypeScript or build configuration errors.
5. `npm run build --prefix octofit-tracker/frontend` — failures indicate frontend TypeScript or Vite build errors.

Last observed test baseline: data tests had 4 failures (the seed test passed), API tests had 4 failures, and frontend tests had 15 failures. During plan validation, the backend and frontend build commands both passed.
