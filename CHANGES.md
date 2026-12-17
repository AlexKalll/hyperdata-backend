# Changes
This file documents modifications made to the upstream project in compliance with
Section 4(b) of the Apache License, Version 2.0.

## Upstream

- **Original project:** [Dave-lab12/leyu-backend](https://github.com/Dave-lab12/leyu-backend)
- **License:** Apache License 2.0
- **Fork:** [iCog-Labs-Dev/hyperdata-backend](https://github.com/iCog-Labs-Dev/hyperdata-backend)

The upstream `LICENSE` file is retained unmodified in the repository root.
Any copyright headers present in upstream source files are preserved.

## 2026-12-17: Configurable application email delivery

- Default application email to Resend's HTTPS API; retain the existing `@nestjs-modules/mailer` Gmail SMTP transport through `EMAIL_PROVIDER=smtp`, loading SMTP and validating its credentials only when selected.
- Reuse the existing HTML/plain-text templates, with configurable sender/reply-to addresses, bounded network timeouts and safe provider-error messages.
- Preserve managed-account failure/rollback behavior and expose notification warnings when an existing account's assignment/update succeeds but its email fails.
- Keep current database records and schema; update email transport checks and environment examples.

## 2026-12-10: Evaluation submission oversight and long text

- Remove the per-question/answer import character cap; retain whole-file and identifier validation.
- Add creator/admin-only, paginated submission status and read-only named-model rating detail endpoints using existing records, including historical submissions from inactive evaluators.
- Keep draft scores out of management submission details and avoid changing evaluator review state during management reads.
- Add full-text CSV ratings export and a clear CSV recommendation when text cannot fit in an Excel export cell.

## 2026-12-05: Multi-metric model evaluation

- Added creator-selected, task-fixed rubric snapshots with six available metrics and independent integer 1–5 scores per model/metric; retain the original scale and records for existing evaluations.
- Allow active assigned contributors as well as reviewers to evaluate, and provide a paginated anonymous-safe assigned-evaluation list.
- Validate positive whole-number imported question IDs; simplify CSV/Excel messages and aggregate/export each metric separately with its rating scale.
- Added an incremental nullable rubric column; retained the two evaluation tables and existing membership structure.

## 2026-12-04: Anonymous model evaluation

- Added the `model-evaluation` task type, two evaluation tables, and a private task-local model-name/version map through an incremental migration preserving existing task-type IDs and data.
- Added validated UTF-8 CSV/Excel preview and append-only import, stable model keys, immutable original responses, and duplicate-safe transactional imports.
- Reused active reviewer memberships for independent question reviews; added anonymous shuffled answer tokens, editable drafts, stale-tab/version checks, integer 1–10 ratings, and final/idempotent submissions.
- Restricted named-model summaries and detailed XLSX exports to the task creator or administrators; aggregate submitted reviews in the database and report rating counts and two-reviewer coverage.
- Serialize task edits with imports before checking task-type/language immutability.

## 2026-11-19: Duplicate-safe image uploads

- Added persisted upload identifiers scoped to the task and uploader, with a unique index and transaction-scoped locking to prevent duplicates during concurrent retries.
- Return the existing microtask for matching retries without uploading another object or repeating its activity log; reject identifier reuse with changed content or settings.
- Added an incremental migration with nullable fields, preserving existing microtasks and datasets.

## 2026-11-12: Image-to-text collection

- Added the `image-text` task type with a transactional migration preserving existing task-type IDs and tasks.
- Added scoped image-prompt uploads with 10 MB limits, decoded JPEG/PNG/WebP validation, private object storage, transactional activity logs, and failure cleanup.
- Reused text contribution, reviewer assignment, retry, and payment processing for image prompts; enforced task character limits and task-language labeling.
- Added signed source-image URLs to contributor, manager, reviewer, and history responses, with idempotent URL signing.

## 2026-10-29: Admin role consolidation

- Standardized authorization, role initialization, seeds, bootstrap tooling, and statistics routes on the single `Admin` role.
- Added a migration that renames the existing administrator role in place and consolidates duplicate role assignments, permission links, and notification references.
- Included administrators in role selection and user-management queries so existing and newly created administrator accounts can be managed.

## Modifications

All changes made in this fork relative to the upstream `mahder-backend` are
tracked in the Git history of this repository. The list below summarizes the
notable categories of modification; consult `git log` for the authoritative
record.

### Bootstrap, error handling, and configuration safety

- Removed a duplicate `ProjectModule` registration from `AppModule`.
- Registered `AllExceptionsFilter` globally and added consistent formatting for
  array-style validation errors.
- Sanitized credential-bearing URLs (Database, Redis, RabbitMQ) in startup logs.
- Blocked wildcard `CORS_ORIGIN` in production and tightened CORS configuration
  (explicit methods, allowed headers, credentials).
- Removed a stray `console.log` of the database URL from `src/database/data-source.ts`.
- Expanded `.env.example` with previously undocumented variables
  (`NODE_ENV`, `AFRO_SMS_API_KEY`, `AFRO_SMS_API_SECRET`, `CORS_ORIGIN`,
  `LOG_LEVEL`).

### Documentation

- Updated `README.md` to reflect the Apache 2.0 license and upstream attribution.
- Added this `CHANGES.md` file.

## 2026-10-11: Documentation accuracy

- Corrected clone instructions, API documentation URL, and Docker Compose exposure details.
- Replaced the deleted `SECURITY.md` references with the private GitHub Security Advisory reporting path.
- Updated Redis guidance for password-authenticated Compose configuration and health checks.
- Corrected RabbitMQ local access guidance to match the Compose network and loopback-only standalone examples.
- Removed the obsolete standalone unit-test and security-policy documents as requested.

## 2026-08-10

## 2026-09-22: Netcup production deployment baseline

- Promoted the tested backend changes to the default `main` branch.
- Added separate private and public MinIO S3 clients so generated signed URLs can use a public HTTPS storage hostname while uploads remain internal.
- Added the guarded `bootstrap-admin` command for creating or updating the first SuperAdmin without enabling demo-user seeding.
- Added the production deployment baseline and isolated Compose/Caddy integration files under `deploy/`.

## 2026-09-23: Host Caddy integration

- Published the frontend, backend API, and MinIO API only on loopback ports so the
  existing host-level Caddy service can proxy them without exposing internal
  services directly.
- Updated the Caddy route example to target those loopback ports while preserving
  the existing HRM and iCog-Labs routes.

### Authorization hardening
- Restricted blog mutations and contact-submission staff access to administrators,
  while retaining public contact form submission and blog reads.
- Restricted reference-data administration to authenticated administrators.
- Scoped contributor dataset deletion to its owner and restricted review decisions
  to assigned, unexpired reviewer work items.
- Enforced project-manager ownership for project operations and task-derived
  management routes, and limited manager reassignment to super-administrators.
- Bound text and audio submissions to microtasks from the requested task and to
  the contributor's assigned work list.
- Updated dataset service test doubles for reviewer-assignment enforcement.

### Authentication hardening
- Rejected inactive accounts during JWT and refresh-token authentication.
- Added rotating, revocable opaque refresh sessions backed by persistent storage.
- Replaced predictable OTPs with CSPRNG-generated, HMAC-protected, single-use
  codes with transactional attempt exhaustion.
- Enabled strict request property whitelisting and replaced self-service profile
  mass assignment with an explicit update allowlist.
- Added fail-closed Redis throttling for authentication, signup, and verification
  endpoints, with explicit trusted-proxy hop configuration.
- Added atomic refresh rotation, password-reset revocation, and cleanup of expired
  or old revoked sessions.
- Added short-lived onboarding-only tokens and revoked active sessions when
  passwords change or accounts are disabled.
### Production containment and infrastructure access
- Disabled test event endpoints and the Bull Board queue administration UI in production.
- Restricted task redistribution to platform administrators.
- Disabled withdrawals by default and introduced configuration validation for the
  withdrawal and payment-provider settings.
- Removed public Docker port mappings for PostgreSQL, Redis, RabbitMQ, and the
  RabbitMQ management UI; added Redis authentication and non-default RabbitMQ
  credentials for the private application network.
- Added a credential-rotation runbook for local infrastructure and external
  payment, SMS, and email providers.

### Financial integrity
- Added validated withdrawal amounts, atomic wallet reservations, payout state
  tracking, ES256 Santim Pay request signing, and scheduled provider-status
  reconciliation.
- Added migration-level constraints for valid ledger signs, non-negative wallet
  balances, non-negative task payment rates, and unique provider references.
- Prevented task payment-rate changes after task distribution starts.
- Made dataset wallet credits idempotent by locking the dataset row and recording
  contributor/reviewer payment completion in the same transaction as the ledger
  credit.
- Added unit coverage for payout signing and withdrawal reservation validation.

### CI / deployment pipeline
- Replaced placeholder unit-test and lint jobs in `.gitlab-ci.yml` with real
  `npm ci` + `npm run test` / `npm run lint` invocations.
- Fixed the `push_image` job name typo to `push_image`.
- Parameterized the deploy SSH target via `DEPLOY_HOST` / `DEPLOY_USER`
  environment variables instead of a hard-coded IP.
- Added a post-deploy `/api/health` smoke-test job.
- Added full-project typecheck gate to the CI pipeline.
- Pinned npm to v10 in CI workflows and via packageManager.
- Synced npm lockfile with package manifest for CI compatibility.
- Enabled manual triggering of CI workflow with `workflow_dispatch`.
- Fixed CI environment variables and references from Leyu to Mahder.

* **PR #1**: Added unit tests for auth and dataset flows
  - Added unit coverage for auth and dataset flows
  - Added unit test summary for reviewers
  - Fixed test import and e2e spec targets
* **PR #2**: Fixed codebase issues phase 1
  - Optimized Dockerfile with cache mount for npm installs
  - Updated cmd so app starts even if migrations fails
  - Fixed Docker compose file syntax
* **PR #3**: Fixed GitLab CI cleanup
  - Replaced GitLab CI jobs with GitHub Actions equivalents
  - Added npm ci and test/lint invocations
* **PR #5**: Added GitHub Actions CI pipeline, fixed lint problems and hardened checks
  - Migrated from `.gitlab-ci.yml` to GitHub Actions workflow (`/.github/workflows/ci.yml`)
  - Added CI workflow configuration with typecheck, test, and lint gates
  - Updated environment variables and references from Leyu to Mahder
  - Added seed data for roles, countries, regions, rejection types, and test users
* **PR #6**: Fixed lock-file, lint and typecheck failures from latest dev changes
  - Updated `package-lock.json` and `package.json` for npm v10 compatibility
  - Fixed various service module imports and specifications
  - Resolved lint and typecheck errors across auth, cache, data_set, task_distribution modules
* **PR #7**: Fixed backend docker setup reliably, fixed login, and seed demo users
  - Optimized Dockerfile with cache mount for npm installs
  - Fixed app service startup even if migrations fail
  - Changed RabbitMQ condition from `service_healthy` to `service_started`
  - Added audio duration registering for speech datasets in seconds
* **PR #11**: Rebranded to Mahder across all modules
  - Updated `.env.example`, `README.md`, `docker-compose.yaml`, `package-lock.json`, `package.json`
  - Renamed Swagger title from Leyu to Mahder
  - Updated `src/app.module.ts` and package configuration
* **PR #12**: Fixed Docker API access
  - Fixed Docker Compose API access configuration
* **PR #13**: Fixed Redis health check
  - Improved Redis and health check reliability

### Docker and infrastructure
- Hardened Dockerfile for production with security improvements.
- Fixed compose orchestration and blocked secret exposure.
- Produced clean prod image via Dockerfile (instead of pulling image).
- Fixed Dockerfile command syntax to use `&&` for chaining commands.
- Enabled MinIO compose service with bucket initialization.
- Configured manual triggering of CI workflow with `workflow_dispatch`.

### Seed and test data
- Removed 'Admin' users from test data in seeder.
- Updated default system admin credentials.
- Added test account section to README.
- Simplified error handling and improved code readability across services and controllers.
- Updated seed scripts to use upsert method and cleaned up hardcoded super admin creation logic.

### TypeScript and configuration
- Replaced deprecated `baseUrl` with `paths` and pinned global type packages.
- Simplified type assertions and fixed lint errors.
- Regenerated lockfile with npm 10 for CI compatibility.
- Updated project statistics service to return default values instead of throwing
  exceptions for missing projects.

### Code quality and readability
- Improved code formatting across multiple files.
- Simplified error handling in various services and controllers.
- Cleaned up GitLab CI configuration and added GitHub Actions CI pipeline.
- Ran checks and parameterized deploy host.
- Optimized Dockerfile with cache mount for npm installs.

### Branding
- Renamed from Leyu and/or hyperdata to Mahder.

## 2026-08-19 - File upload integration
- Replaced `multer-s3` (incompatible with `@aws-sdk/client-s3` v3) with a custom
  `S3Storage` class that uses `@aws-sdk/lib-storage` `Upload` for multipart-aware
  streaming uploads to MinIO/S3.
- Fixed `forcePathStyle` configuration: the environment string `"true"` was passed
  directly to `S3Client` (expected boolean), causing DNS resolution against virtual-host
  style endpoints (`bucket.minio`) instead of path-style (`minio/bucket`).
- Removed spurious `'error'` event listener on the `Upload` object that fired
  non-fatal streaming warnings, which prematurely rejected the multer callback with
  an `undefined` error.
- Wrapped non-critical side-effects (`emailService.sendEmail`,
  `activityLogService.create`) in `.catch()` handlers inside the project creation
  transactional flow to prevent email failures from aborting the transaction.

## 2026-08-26 - ProjectManager tasks access fix & local DB tooling from docker-containers

### Authorization fix (`ProjectScopeGuard`)
- Fixed the guard resolving the generic `:id` route param as a **task ID** on
  project-scoped routes (`GET /project-mgmt/task/project/:id`, `/all`,
  `/archived/:id`), where `:id` is actually a **project UUID**.
- Previously this caused every Project Manager request for their project's task
  list to fail with `403 "Task is not available"` (tasks could be created but never listed).
- The guard now only falls back to `:id` when the request path is not a
  `/project/…` route; explicit `task_id` params and true task routes
  (`/:id`, `/:id/members`, …) still enforce manager ownership as before.

### Docker / infrastructure
- Added an `adminer` service to `docker-compose.yaml` (port `5555:8080`) for local database management; waits on the `postgres` healthcheck and joins the private application network.
- Simply it added adminer container to docker-compose for DB inspection

## 2026-09-06 - Complete demo user profiles

### Seed and test data

- Expanded the existing test-user seed with complete Amharic profiles, Ethiopian location data, unique phone numbers, and active states for new and existing demo users.
- Ensure contributor/reviewer wallets and linked scores exist without resetting earned balances or scores on reruns. Projects, tasks, assignments, and submissions remain manual UI operations.

## 2026-09-07 - End-to-end workflow corrections

### Validation and submissions

- Added strict nested validation for text submission attempts and compatible validation metadata for annotation/rejection reference-data DTOs.
- Validate prior submissions per microtask with their statuses so rejected work can be retried without accepting duplicate pending/approved work.
- Advance contributor progress by newly submitted microtasks rather than configured batch size; retries do not increment progress or renew deadlines. Added text/audio regression coverage.

### Finance

- Corrected two-decimal withdrawal validation to accept legitimate floating-point amounts such as 0.29.
- Added mocked-provider coverage for reservation, settlement, ambiguous transport errors, insufficient balance, and idempotent failure reversal. Real payouts remain disabled during E2E verification.

## 2026-09-09 - Test submission benchmark fix

### Validation and submissions

- Added the required `Contributor` role and `Pending` status when a contributor
  submits a test text dataset, preventing the `UserTask` insert from failing on
  its non-null role column.
- Added focused regression coverage for the test text submission path.

## 2026-10-06 - Reviewer retry continuity

### Task distribution

- Automatically attach contributor retry submissions to the active reviewer
  assignment that handled the previous rejected attempt, avoiding a second
  project-manager distribution for normal retries.
- Preserve empty active reviewer assignment records so they remain available
  for future retries; expired or unavailable assignments still fall back to
  the existing manual reviewer distribution flow.

## 2026-09-23 - Showcase seed identity alignment

### Seed and test data

- Aligned the guarded demo-user seed with the six current showcase accounts:
  `admin@gmail.com`, `pm@gmail.com`, `faci@gmail.com`, `rev@gmail.com`,
  `cont1@gmail.com`, and `cont2@gmail.com`.
- Removed obsolete showcase email and phone definitions from the seed while
  retaining the existing wallet/score preservation behavior for contributors
  and reviewers.
- Added a stable-national-ID email migration so rerunning the seed across the
  old-to-new showcase naming change preserves existing demo user IDs.
- Removed the hard-coded demo password and require the server/local environment
  to provide `DEMO_USERS_PASSWORD` when guarded demo seeding is enabled.

## 2026-09-24 - Redistribution cache consistency

### Task distribution

- Clear affected contributors' task-list and task-detail Redis entries only
  after a redistribution transaction commits, so reassigned microtasks appear
  immediately without exposing rolled-back data.
- Added regression coverage proving cache invalidation follows commits and is
  skipped after transaction rollbacks.
- Preserve dialect and region descriptions in paginated reference-data
  responses so frontend edit forms can repopulate all supported DTO fields.

## 2026-09-24 - Reviewer assignment recovery

### Task distribution

- Load active task members with the `Reviewer` membership directly before
  distributing pending submissions.
- Reclaim submissions from active reviewer-assignment rows owned by users who
  are not eligible reviewers for the task, then assign them to valid reviewers.
- Corrected the multi-reviewer distribution cursor so no pending submissions
  are skipped, and notify reviewers even when the final assignment consumes the
  remaining submissions.
- Added focused regression coverage for reviewer selection, stale-assignment
  recovery, complete multi-reviewer allocation, and final-batch notifications.

### Documentation

- Added an illustrated E2E stabilization report, copy-ready PR details, and the
  credential-free Netcup showcase operations runbook.

## 2026-09-24 - Facilitator submissions and retry recovery

- Accepted class-validator metadata for facilitator contributor-submission
  pagination queries so the global strict validation pipe no longer rejects
  valid `page`, `limit`, and `contributor_id` parameters.
- Preserved the contributor's recorded attempt count when a reviewer rejects a
  cached submission, keeping a task with available retries recordable again.

## 2026-09-25 - Administration workflow fixes

- Added class-validator metadata for country, dialect, and sector request DTOs
  so valid fields survive the global strict validation pipe.
- Seeded six default African countries through an idempotent migration and
  corrected the corresponding ISO alpha-3 codes in the reusable seed.
- Excluded existing task members from every branch of unassigned-user searches.
- Resolved task instruction deletion by the task ID used in the public route.
- Sanitized password-only Redis URLs in startup logs.

## 2026-09-27 - Reference-data administration fixes

- Added global-validation allowlist metadata to organization and zone Zod DTOs so
  valid create/update fields reach their route-level Zod validation.
- Included sector descriptions in sanitized list responses for the admin table.

## 2026-09-27 - Contributor retry recovery

- Marked a rejected submission retryable when the contributor still has the
  configured retry available, including the one-retry configuration.
- Kept Redis retry metadata consistent with the database submission limit.
- Aligned the contributor submission detail response with the same retry-count
  semantics.

## 2026-10-06 - MinIO container compatibility

- Replaced unavailable Docker Hub/Quay MinIO image references with pinned
  Bitnami Legacy MinIO and MinIO Client images that retain the existing S3 and
  admin APIs.
- Kept the image references in reviewed Compose files instead of environment
  files, preventing accidental storage-image overrides.
- Preserved the existing `/data` volume layout and ran MinIO as root to retain
  access to data owned by the previous container image.

## 2026-10-09 - SMS OTP provider setup

- Configured the ignored local environment for AfroMessage's API and the
  subscribed identifier; the account has no approved sender name yet.
- Removed plaintext OTP logging and encoded SMS parameters with Axios.
- Classified provider errors without logging raw responses, OTPs or API tokens.
- Made the optional sender name conditional and allowed a blank sender in
  backend configuration.

## 2026-10-10 - SMS Ethiopia OTP provider

- Added a selectable SMS Ethiopia adapter using its HTTPS send API and private
  `KEY` header, normalizing local mobile signup numbers while keeping
  AfroMessage as the default provider.
- Required the selected provider's credentials at startup and accepted OTP
  issuance only when the selected provider confirms the send request.
- Prevented failed password-reset SMS requests from issuing unusable OTPs.

## 2026-10-10 - Contributor onboarding reference data

- Allowed verified, inactive contributors to read only the language and dialect
  lists using their short-lived onboarding token; other protected endpoints keep
  their existing active-user requirement.
- Added an idempotent Ethiopian-language seed with dialect choices for all five
  onboarding languages, without overwriting existing admin-managed entries.

## 2026-10-10 - Language administration validation

- Allowed the Zod-backed language name/code fields through the global DTO
  whitelist and validated language edits with the same Zod schema as creates.

## 2026-10-10 - Transactional email quality

- Added branded HTML and plain-text templates for password-reset codes, project
  and task assignments, and task-flag notices.
- Configured the Gmail sender from `EMAIL_USER` and made frontend sign-in links
  use the required `FRONTEND_URL` environment variable.
- Replaced predictable temporary assignment passwords with cryptographically
  generated values and prevented duplicate assignment notices.
- Fixed task flagging to persist the inactive/flagged state and send its notice.

## 2026-10-11 - Data Mahder email branding

- Updated the sender display, email headers, subjects, message headings, calls to
  action, and closing to use “Data Mahder”.
- Added the selected low-resource-language subtitle beneath the email wordmark
  and removed the redundant content heading above the greeting.
- Removed the automated/no-reply footer from transactional email templates.

## 2026-10-11 - Profile update compatibility

- Accepted optional email addresses on self-service profile updates and aligned
  profile clients with the strict DTO field allowlist.

## 2026-10-11 - Invitation, reviewer statistics and email diagnostics

- Allowed invitation fields through the global whitelist while retaining Zod
  validation, including facilitator invitations and positive integer limits.
- Count reviewer assignments using unique, unexpired pending datasets; exclude
  stale references from summary cards and reviewer progress counts.
- Bound SMTP connection timeouts and return a clear temporary-unavailable error
  for failed delivery, with credential-free SMTP diagnostics.

## 2026-10-23 - Deployment example cleanup

- Remove the tracked Caddy route example from the repository.

## 2026-10-23 - Production frontend domain

- Set the VPS email-link frontend URL to `https://portal.mahder.ai` and add it to
  the CORS allowlist alongside the existing frontend domain.

## 2026-10-23 - Backend disk health threshold

- Raise the disk-usage health-check threshold from 50% to 90% so normal shared-VPS
  storage usage does not incorrectly mark the backend unhealthy.
- Apply the health-check correction to the deployed backend and verify database
  and storage health through the live health endpoint.

## 2026-10-26 - Flexible microtask imports

- Accept case-insensitive CSV/XLSX headers, headerless text or numbered rows, and
  TXT files with one microtask per non-empty line, generating row numbers as needed.
- Preserve UTF-8 text when reading CSV files and skip blank rows during imports.

## 2026-10-18 - Optional invitation expiry

- Accept omitted or null invitation expiry dates and store them as no expiration,
  with a migration that makes the existing expiry column nullable.
- Check expiry and invitation capacity only when the corresponding limit is set;
  existing dated invitations and positive invitation limits remain enforced.

## 2026-10-11 - Dataset processing retry-loop hotfix

- Settle zero-reward reviews without creating zero-value financial transactions;
  reject invalid credit values before touching wallet or ledger data.
- Limit dataset processing to three delayed attempts per delivery on a dedicated
  prefetch-one channel. Preserve exhausted or malformed messages in a durable
  `.failed` queue using publisher confirms before acknowledging the original.
- Keep originals on failure-queue publishing errors with a 30-second backoff.
- Make post-review assignment cleanup idempotent even after assignment expiry,
  while retaining assignment authorization at the review endpoint.

## 2026-10-11 - Administrator-created accounts

- Generate and email a random temporary password instead of accepting an
  administrator-supplied password; roll back account creation on mail failure.
- Add a first-login password-change flag with a non-destructive migration.
  Temporary-password sessions expire after 15 minutes, cannot refresh, and can
  access only profile/password-change endpoints until the user signs in again.
- Apply the same first-login requirement to accounts created by project/task
  assignment, and exclude password hashes from password-change responses.
- Validate invitation registration against the global DTO contract and expose
  only registration reference fields through a valid, unexpired invitation.

## 2026-10-12 - Account provisioning reliability

- Treat invitation phone numbers as optional, as the registration form does.
- Roll back project/task assignments that generated new credentials when their
  credential email cannot be delivered, preventing inaccessible accounts.
- Limit the backend CI deployment target to the backend container so an API fix
  does not rebuild or recreate the frontend and notification service.

## 2026-10-12 - Assignment onboarding guidance

- Tell task reviewers and facilitators to complete their name and remaining
  profile details in Account Setting after signing in.

## 2026-10-12 - Contributor qualification test gating

- Keep exam-required tasks of either visibility in the test flow while
  submissions are pending, let contributors continue partially completed
  exams, and activate contributors only after every test item is approved.

## How to record future changes

When making non-trivial modifications, add a short entry under a new dated
section below (or extend an existing category) so downstream users can identify
what diverges from upstream.

## Commit policy

- Before committing implementation changes, record a concise, dated summary in
  this file.
- Split commits by cohesive behavior or deployable concern, and use Conventional
  Commit messages such as `fix(finance): reserve payout funds atomically`.
- Do not include documentation-only files in implementation commits. The sole
  exception is this file, which may be committed separately to record the
  corresponding modifications.
<!--
## YYYY-MM-DD - 
- description of change
-->
