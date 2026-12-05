<!--
Sync Impact Report
- Version change: 1.0.0 → 1.1.0
- Modified principles:
  I. Modern Fullstack Stack (NestJS + React) → I. Modern Fullstack Stack (Nx + NestJS + React)
- Modified sections: Technology & Engineering Standards (repo layout now Nx workspace);
  Development Workflow & Quality Gates (gates run through Nx)
- Added sections: none
- Removed sections: none
- Templates: plan/spec/tasks templates read this file at runtime; not modified
- Follow-up TODOs: none
-->

# Bill Reader Constitution

## Core Principles

### I. Modern Fullstack Stack (Nx + NestJS + React)

- Frontend and backend MUST live in a single Nx monorepo workspace.
- The backend MUST be built with NestJS; the frontend MUST be built with React.
- Both MUST use the latest stable (non-beta, non-RC) release at the time a dependency is
  added or upgraded; versions MUST be pinned via the committed lockfile.
- All code MUST be TypeScript with `strict` mode enabled; `any` requires an inline
  justification.
- Each framework MUST be used according to its official best practices: NestJS modules,
  providers, DTOs with validation pipes, and dependency injection; React function
  components, hooks, and composition over inheritance.

Rationale: one typed language end to end and idiomatic framework usage keep the codebase
predictable and maintainable.

### II. Ponytail Code Discipline

- All AI-assisted and human-written code MUST follow the Ponytail ruleset
  (github.com/DietrichGebert/ponytail): write only what the task needs.
- Before writing new code, stop at the first rung that holds: (1) does it need to exist,
  (2) already in this codebase, (3) standard library, (4) native platform feature,
  (5) already-installed dependency, (6) one line, (7) only then the minimum that works.
- Validation at trust boundaries, data-loss handling, security, and accessibility MUST
  NEVER be cut for brevity.
- Deliberate shortcuts MUST be marked with a `shortcut:` comment stating when to revisit.
- New dependencies MUST be justified in the plan (why rungs 1–5 did not suffice).

Rationale: less code means fewer bugs and a smaller surface to test, review, and secure.

### III. Tested by Default: Unit + E2E (NON-NEGOTIABLE)

- Every logic path with a branch, loop, parser, money calculation, or security check MUST
  have unit tests.
- Every user-facing feature MUST have at least one end-to-end test covering its primary
  flow and its most important failure path.
- Backend: unit tests per service/provider; e2e tests against the HTTP API.
- Frontend: component/hook unit tests; browser e2e tests for user journeys.
- Identified edge cases (Principle IV) MUST each map to at least one test.
- A feature is not done until all unit and e2e tests pass locally and in CI.

Rationale: tests are the only proof that edge-case handling actually works.

### IV. Edge-Case-First Feature Design

- Every feature MUST begin with a brainstorm of what could go wrong before
  implementation starts, recorded in the feature spec.
- The brainstorm MUST consider at minimum: invalid/malformed/empty input, oversized input,
  unsupported formats, partial or failed external calls, timeouts, concurrency and
  duplicate submissions, and security abuse (injection, path traversal, unauthorized
  access).
- Each identified edge case MUST have a decided handling strategy (reject with a clear
  error, degrade gracefully, retry, or explicitly out of scope with reason).
- Errors shown to users MUST be actionable; errors MUST NOT leak internals or secrets.

Rationale: bill inputs (images, scans, varied provider layouts) are messy; robustness is
designed in, not patched later.

### V. Deliberate Optimization & Fit

No one-size-fits-all solutions. Every feature's plan MUST explicitly answer:

1. Is this the best and most efficient way to implement it, or can it be improved?
   (Consider correctness, performance, cost, and simplicity; note alternatives rejected.)
2. How does it affect the bigger picture and fit into the app?
   (Consider shared contracts, data flow, existing modules, and future features.)

- Answers MUST be recorded in the plan and revisited during review.
- Optimizations MUST be driven by a stated need or measurement, not speculation.

Rationale: forcing both questions per feature keeps solutions efficient locally and
coherent globally.

## Technology & Engineering Standards

- Repository layout: Nx workspace with `apps/backend` (NestJS, via `@nx/nest`) and
  `apps/frontend` (React, via `@nx/react`); shared code goes in `libs/`.
- Projects MUST be created with official Nx generators/plugins, not hand-rolled config.
- Code shared by frontend and backend (e.g. API contract types) MUST live in a `libs/`
  library and be imported via its workspace path alias, never by relative paths across
  projects. A library is created only when code is actually shared (Principle II).
- Nx module boundary rules MUST be enforced via lint: apps MUST NOT import from other apps.
- A single root `package.json` and lockfile manage dependencies for all projects.
- Request/response contracts MUST be defined as typed DTOs and validated at the API
  boundary; the frontend MUST NOT trust unvalidated server or user data.
- Secrets and API keys MUST come from environment configuration, never from source code.
- Uploaded files MUST be validated for type and size before processing.
- Linting and formatting MUST be configured for both projects and pass with zero errors.
- Security practices MUST follow the OWASP Top 10.

## Development Workflow & Quality Gates

Each feature follows: specify → edge-case brainstorm → plan (answering Principle V's two
questions) → tasks → implement → review.

A change MUST NOT merge unless:

- Edge cases from the spec are handled and each has a test.
- Unit and e2e tests pass; lint and type-check pass, run through Nx targets
  (`nx affected -t lint test build e2e` in CI).
- The plan records the efficiency and bigger-picture answers.
- A Ponytail-style review has checked for bugs, security, missing tests, slow paths, and
  code that can be cut.

## Governance

- This constitution supersedes all other project practices; conflicts resolve in its favor.
- Amendments MUST be documented in this file with a Sync Impact Report and a version bump.
- Versioning follows semantic versioning: MAJOR for removed or redefined principles,
  MINOR for added principles or materially expanded guidance, PATCH for clarifications.
- Every plan MUST include a Constitution Check; violations MUST be justified in the plan's
  complexity tracking or the design changed.
- Compliance is verified at plan review and at code review for every feature.

**Version**: 1.1.0 | **Ratified**: 2026-12-05 | **Last Amended**: 2026-12-05
