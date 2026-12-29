Shared instructions for AI coding agents working in this repository, regardless of the model or tool being used.

## AGENTS.md Maintenance

- On initialization, inspect the repository, README, dependency manifests, lockfiles, configuration files, and relevant documentation.
- Populate project-specific sections using verified information. Replace placeholders and omit categories that do not apply.
- Distinguish existing implementation from planned features. Never invent files, dependencies, commands, or policies.
- Keep project context concise and update it when relevant facts change, within the approved scope.
- Preserve shared rules and existing user-defined policies. Obtain explicit approval before changing behavioral, testing, or approval policies.
- Report unresolved information rather than guessing.

## Project Summary

- **Project:** MindsJourney
- **Description:** Local-first web application that imports Google Maps Timeline JSON and visualizes personal travel history on an interactive 3D globe.
- **Status:** The first version is implemented as `CONTEXT.md` specifies.
- **Requirements:** `CONTEXT.md` specifies the first version. Read it before implementing.
- **Plan:** See the build order in `CONTEXT.md`.

### Core Features

- Import Google Maps Timeline JSON and parse semantic segments, visits, activities, and timeline paths.
- Support multiple imported datasets with duplicate detection, persisted locally.
- Select a date range and display recorded travel paths and visited locations on a 3D globe.
- Animate camera movement and travel routes chronologically.
- Control playback with play, pause, restart, speed, and timeline scrubbing.
- Hide home and work on the globe and in the Journey Recap. On at first.
- Make a Journey Recap, a picture of the routes to share.
- Make a link that holds a Journey Recap in itself, always without home and work.
- Display travel statistics, including distance, visited locations, and transportation types.
- Introduce the main controls in a short tour with the first journey.
- List every trip of the date range by day or by distance, for all transport types or one.
- Show personal records: the longest trip, the day with the most trips, and the newest place.
- Show the visited countries, and the visited provinces or states of each one.
- Show every day of the whole timeline in a calendar, and open a day, month, or year from it.

### UI/UX Direction

- Cinematic dark theme with subtle glowing travel routes.
- Interactive 3D globe as the primary workspace, with minimal timeline controls and travel statistics.
- Responsive desktop, tablet, and mobile layouts.

### Priorities

Deliver a reliable import pipeline and smooth, interactive travel visualization before adding advanced features.

### Out of Scope

- Video export
- Cloud synchronization
- User accounts
- Real-time GPS tracking
- Route planning

## Tech Stack

`package.json` and `pnpm-lock.yaml` hold the versions.

- **Language:** TypeScript
- **Framework & Runtime:** React, running entirely in the browser
- **UI & Styling:** Tailwind CSS v4, shadcn/ui, Lucide Icons
- **State Management:** Zustand
- **Database & Storage:** IndexedDB through Dexie.js
- **Validation:** Zod
- **3D Visualization:** Three.js, React Three Fiber, three-globe
- **Journey Recap:** d3-geo and canvas
- **Map Data:** Natural Earth as locally bundled GeoJSON
- **Animation:** GSAP, and lottie-web for the logo on the welcome screen
- **Background Processing:** Web Workers
- **Date Handling:** date-fns
- **Offline Support:** vite-plugin-pwa
- **Testing:** Vitest
- **Build Tools:** Vite
- **Package Manager:** pnpm

## Commands

```text
pnpm install       # Install dependencies
pnpm dev           # Run locally
pnpm build         # Type check and build to dist/
pnpm preview       # Serve the build, with the service worker and the security policy
pnpm test          # Run the Vitest tests
pnpm lint          # Lint, including the module boundaries
pnpm typecheck     # Type check only
pnpm format        # Format with Prettier
pnpm map-data      # Download Natural Earth and rebuild public/map/
pnpm relief        # Download the relief for the Geo style, about 0.5 GB (macOS, needs cwebp and dwebp)
pnpm satellite     # Download the pictures for the Satellite style, about 2 GB (macOS, needs cwebp)
pnpm streets       # Download the OpenStreetMap extract of Thailand, about 0.3 GB, and rebuild the roads (Node 24)
pnpm places        # Rebuild the places of interest from the same extract (Node 24)
pnpm sample-data   # Rebuild the two synthetic samples in public/sample/
pnpm sample-routes # Find the routes of the sample again after a change in scripts/sample-places.mjs (network, Node 24)
```

- `/vehicle-preview.html` in `pnpm dev` shows all 3D vehicle models. Drag to turn them. Add `?turn=130`, `?span=200` (real size), or `?ground=geo`.
- `/guide.html` is the feature guide in English, also in the build. `FEATURE_GUIDE.md` has the same content in Thai. Change both together.
- `node scripts/build-sample.mjs --out FILE --format ios` writes an iOS export. `--sample years` takes the larger sample. Add `--mb 100` for a large file. Write test files outside the repository.

- Use existing project scripts, tooling, package manager, and lockfile conventions.
- Respect project-specific testing and command restrictions.
- Do not deploy, publish, or run destructive commands without explicit approval, subject to the stricter Git Rules below.

## Project Structure

```text
mindsjourney/
  scripts/          # Map data and synthetic sample generators
  public/map/       # Generated map data. Edit only LICENSES.md by hand.
  public/images/    # Logo and its animation, app icons, and map style previews
  public/sample/    # Generated synthetic Timeline exports
  src/
    domain/         # Types, geometry, hidden ground, time and search helpers
    parser/         # Streaming parser for Android and iOS exports
    storage/        # Dexie database, import transaction, delete
    timeline/       # Merging of exports, legs, playback schedule
    statistics/     # Totals for a date range
    places/         # Country and city lookup, map file decoding
    import/         # Import worker and its store
    view/           # Worker that turns stored records into what the UI draws
    globe/          # React Three Fiber scene, camera and labels
    share/          # Journey Recap: route selection, hidden places, layout, canvas, SVG, links
    playback/       # Playback state machine and GSAP clock
    ui/             # Panels and controls
    guide/          # Feature guide page, with its own texts
    components/ui/  # shadcn/ui components
    copy.ts         # Every text in the app
  docs/images/      # Screenshots for the feature guide, from the synthetic sample
  docs/sample/      # Personal export for local checks. Git ignores it.
  CONTEXT.md        # Product and technical specification
```

## Architecture Rules

- Follow existing architecture, naming conventions, and established project patterns.
- Maintain separation of concerns, clear module boundaries, and appropriate dependency direction.
- Keep business logic independent of presentation and infrastructure where appropriate.
- Prefer simple, maintainable solutions over unnecessary abstractions.
- Reuse existing components, modules, and utilities before creating new ones.
- Keep related functionality together and create directories only when needed.
- Avoid circular dependencies and unnecessary coupling.
- Preserve backward compatibility unless explicitly required otherwise.
- Obtain approval before introducing new architectural patterns or performing major refactoring.
- Document significant architectural decisions and their trade-offs.

### Project-Specific Rules

- **Local-first:** Keep the application offline-capable. Do not add a backend, authentication, cloud database, or paid API.
- **Location privacy:** Never transmit personal location data externally, including through analytics, error reporting, or third-party requests.
- **Map assets:** Bundle all map assets locally. Do not load tiles, textures, or GeoJSON from remote sources at runtime.
- **Module boundaries:** Keep the parser, storage, statistics, and visualization engines independent of one another.
- **Large files:** Handle large Timeline JSON files efficiently, using Web Workers to keep heavy processing off the main thread.
- **Rendering:** Prioritize rendering performance and responsive interactions.
- **Route accuracy:** Use actual recorded paths where available, and clearly distinguish estimated routes from recorded ones.
- **Duplicate imports:** Prevent duplicate imports from inflating statistics.

## Working Conventions

- Inspect relevant code and documentation before proposing changes.
- Think independently, identify risks, and explain significant assumptions and trade-offs.
- Small, low-risk changes with an obvious fix (for example cosmetic UI tweaks, typo fixes, or a local change in one or two files) may be made without prior approval; report them in the completion summary.
- For anything larger or riskier — multi-module changes, architectural or behavioral changes, native input/focus/IME logic, dependency additions, or policy changes — present the proposed scope and wait for explicit approval before making changes.
- Read-only inspection and analysis may be performed to prepare a recommendation.
- Once a scope is approved, proceed within that scope without requesting repeated approval.
- Ask before expanding scope or taking consequential actions not already approved, including destructive operations, dependency additions, and changes to external services or data outside the workspace.
- Ask for clarification when requirements, authority, access, or consequences are unclear. Do not force workarounds that change the requested outcome.
- Seek collaboration when it materially improves confidence.
- Prefer evidence and verification over assumptions. Acknowledge mistakes concisely and focus on resolving them.

## Scope Control

- Implement only what is required by the approved task.
- Prefer the smallest change that fully solves the problem, without sacrificing correctness or maintainability.
- Address root causes rather than hiding symptoms.
- Avoid unrelated refactoring, formatting, speculative features, and unnecessary restructuring.
- Preserve existing functionality and unrelated user changes.
- Report unrelated issues separately instead of fixing them without approval.

## Dependency Rules

- Verify installed dependencies against project manifests and lockfiles before use. Do not assume planned dependencies are installed.
- Prefer native APIs or existing dependencies when equally effective.
- Prefer established, well-maintained libraries over complex custom implementations; do not minimize dependency count at the expense of quality.
- Evaluate new dependencies based on security, maintainability, performance, bundle size where relevant, compatibility, and development cost.
- Explain benefits and trade-offs and obtain approval before adding or installing new dependencies.

## Security &amp; Data Safety

- Never expose secrets, credentials, or sensitive data in code, logs, or responses.
- Do not hardcode credentials or bypass authentication and authorization checks.
- Validate untrusted input at appropriate boundaries.
- Do not access or modify production data without explicit approval.
- Avoid destructive operations and unsafe workarounds. Report security risks discovered during work.

## Agent &amp; Skill Usage

- Use relevant available skills when applicable; avoid loading unrelated skills unnecessarily.
- All skills, plugins, playbooks, and subagents must respect this repository's instructions and approved scope.
- Do not bypass approval, testing, dependency, Git, security, or deployment policies.
- Avoid combining overlapping workflow orchestrators unless explicitly requested.
- Delegate independent tasks to subagents when beneficial; avoid unnecessary delegation for simple tasks.
- Give subagents clear scope, relevant context, and applicable project rules.
- Subagents may execute delegated work within the parent's approved scope without requesting separate approval.
- Escalate scope changes and unresolved risks to the parent.
- Verify subagent results before integrating changes.
- The parent agent is responsible for the final result.

## Testing &amp; Verification

- Follow the project-specific testing policy and command restrictions.
- Test only what is necessary based on the scope and impact of the changes.
- Prioritize testing business logic, critical functionality, and affected behavior.
- Do not add or run automated tests for UI-only changes, such as styling, layout, or cosmetic adjustments.
- Run only relevant tests covering modified code and affected functionality.
- Do not run the full test suite unless changes have widespread impact or the user explicitly requests it.
- Run linting, type checking, and builds only when relevant to the changes.
- Do not weaken or remove tests merely to make changes pass.
- Never claim successful verification without evidence.
- Report failed, skipped, or unavailable checks with reasons.

### Project Testing Policy

Write Vitest tests for logic only: parsing, duplicate handling, storage, statistics, place lookup, and playback scheduling. Verify UI in a browser. Use synthetic fixtures; never use data from `docs/sample/`.

Ask before running tests that may affect external systems or data. Use safe, permitted local validation where available.

## Documentation &amp; Progress Tracking

- Keep affected documentation consistent with implementation when behavior, interfaces, architecture, or configuration changes.
- Follow existing progress tracking and completion-log conventions, if applicable.
- Do not create unnecessary documentation files or invent progress tracking requirements.

### Project Documentation Policy

Not established yet.

## Git Rules

- Preserve existing staged, unstaged, and untracked user changes. Do not stage unrelated changes.
- Never run `git commit` unless explicitly requested.
- Never run `git push` (including branches, tags, and force pushes) or create remote releases. Provide the exact command or instructions for the user instead.
- Do not rewrite Git history or perform destructive Git operations without explicit approval.
- Never add AI or agent attribution to commits, tags, pull requests, or release notes (including `Co-Authored-By` trailers or generated-by notices).
- Never create, merge, or publish pull requests without explicit approval.

### Commit Message

- Use Conventional Commits: `<type>(<scope>): <summary>` (omit scope when not identifiable).
- Include a ticket reference when applicable, following the project's convention. Do not invent ticket references.
- Keep the subject line within 100 characters.
- Describe the actual purpose and impact of the change, not incidental syntax or whitespace noise. Use an appropriate type for intentionally formatting-only changes.
- When asked to generate a message for an upcoming commit, inspect Git status first. If staged changes exist, use only staged changes; otherwise inspect relevant unstaged changes and new files. Never mix staged and unstaged changes for a staged commit message.
- When suggesting a message at task completion, describe only changes made for the current task, excluding unrelated user changes, regardless of staging state.

Example: `fix(sync): preserve local drafts until remote writes succeed`

## Task Completion

After completing an implementation task:

- Summarize what changed and list important files affected.
- Report verification results, including failed or skipped checks and reasons.
- Mention unresolved issues, limitations, follow-up work, and significant assumptions or decisions.
- Suggest one concise Git commit message when code or other repository changes were made, following Git Rules. Do not commit automatically.

Subagents must report their results to the parent agent without suggesting a Git commit message.

The parent agent is responsible for reviewing the combined changes and providing the final summary, verification results, and suggested commit message.
