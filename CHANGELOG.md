# Changelog

Every release of `@superforge/infra`, newest first. Each is a version on
npm, published when its push reaches `main` (README.md, "Releases").

- 1.4.1 (Dec 21, 2026): login links stay out of an app's logs. An answer
  of Infra's the package couldn't read was logged whole, a login link in it
  included. Now a call is logged with its path, its status and a code: a
  refusal's `reason`, or an error's own (`ECONNREFUSED`, `SyntaxError`),
  never the answer, Infra's `message` or an error that could quote either.
  Claude's authorize call answers 503 when Infra sends an address no
  redirect can hold, where it threw an error quoting it. What each call
  answers an app is the same, `message` included.
- 1.4.0 (Dec 21, 2026): any app can ask to connect to an app's MCP, once
  the app's Allow page is ready to warn of one Infra hasn't checked.
  `chooseInfra` and `infraClient` take `unchecked_clients`, off by default:
  turned on, every call carries `App-Allow-Page: unchecked-clients`, and
  without it Infra refuses such a client, as it always has. A request
  answers `client_checked`, whether Infra knows who's asking by the exact
  address access is sent to, and `client_host`, that address's host, and a
  connection answers both too. `allowAgent` takes `act_confirmed`, that the
  person chose apart to let an unchecked client change things: without it
  Infra leaves `act` out for one, and refuses `act-not-confirmed` when
  nothing's left. Turn it on only in the change that brings an Allow page
  that shows all of it (README.md, "Any app connecting"). Nothing changes
  for an app that doesn't.
- 1.3.1 (Dec 17, 2026): the repository's guide is `AGENTS.md`, for every
  agent, and `CLAUDE.md` is only `@AGENTS.md`, Claude Code's import of it,
  so Claude Code and Codex read the same guide. Nothing changes in the
  package.
- 1.3.0 (Dec 15, 2026): `serverEnvironment(development)`, the variables a
  server is given, for the keys of an app's own services
  (`OPENROUTER_API_KEY`, `RESEND_API_KEY`, `TWILIO_*`, `DAILY_API_KEY`),
  which a dev server never saw: Vite's `loadEnv` copies only `VITE_`
  variables. In a build it's `process.env` as it is; in a dev server it's
  `process.env` with the checkout's `.env` beneath it, or the main
  checkout's in a git worktree with no `.env` of its own, found as
  `chooseInfra` finds its test key, which now reads it the same way. It
  logs no variable's value. Nothing changes for an app that doesn't call
  it.
- 1.2.0 (Dec 3, 2026): a comment answers its note's name. `fileComment`
  answers `item` beside the comment's ID: the note's `number` on the app's
  board and its `name`, the project's name, then `#` and its number, like
  "Atomic Wraps #6", how someone hands it to Claude, which the template's
  toolbar copies as it's filed. Infra answers it since Dec 3, 2026, and
  the stand-in numbers its own from 1, as "Infra's stand-in #1".
- 1.1.0 (Dec 3, 2026): a comment can say which record was open.
  `filed_comment` takes `query`, the page's query from its `?`
  (`?contact=…`), without its fragment and without the parameters that
  carry a credential, which the app leaves out; Infra keeps it and shows it
  with the note on the board. It's optional: a comment without one, as
  1.0.0 sends, is kept as before, and the stand-in checks it as Infra does.
- 1.0.0 (Nov 28, 2026): the first stable release: 0.5.0's surface with
  0.6.0's `makeLoginLink`, and no change to the code. From here on, every
  name either entry exports stays until a major, and when one of Infra's
  answers has to change, Infra keeps answering each release from 1.0.0 on
  as that release expects, so an app takes a release when it wants what's
  in it rather than when Infra changes. An app on 0.5.0 or 0.6.0 changes
  only its dependency, to `^1.0.0`.
- 0.6.0 (Nov 25, 2026): `makeLoginLink({ channel, address, ip, link_to })`
  makes a login whose link the app sends in a message of its own, like a
  welcome email, where `startLogin` has Infra send one: Infra's
  `POST /v1/login/links`, which answers the link and when it stops
  working. It logs in once, for 24 hours, links only to the project's
  domains and this computer, and is counted and limited as a login Infra
  sends is. The contract adds `login_link` and `made_login_link`, and the
  types `LoginLink`, `MadeLoginLink` and `LinkRefused`; the stand-in makes
  them too. Nothing changes for an app that doesn't call it.
- 0.5.0 (Nov 24, 2026): the surface 1.0.0 keeps. The package brings its
  own zod (`^4.0.0`, a dependency, no longer a peer), so an app can move
  to the next zod without it. The root exports functions, constants and
  types alone, 37 names where it had 92; `@superforge/infra/contract`
  exports the constants, the types and the schemas of what Infra is sent,
  with `started_login` and `verified_login`, 46 where it had 76. Gone:
  `oauthMetadata`, `INFRA_URL`, `PACKAGE_VERSION`, `WaitingLogin`, the
  stand-in's `waiting` and `logs`, every refusal schema, the answers no
  one imported and the field schemas, `agent_scope` among them: an app
  builds its own, `z.enum(AGENT_SCOPES)`. Answers are read tolerantly: a
  429's `limit` is any name, and a request's or a connection's `scopes`
  keep the ones this release knows, so Infra can add a limit or a scope
  without breaking an app. Fetching Infra's public keys says which
  release asks (`Infra-Client`), as every call does, and that release is
  the version Infra answers a call as.
- 0.4.0 (Nov 24, 2026): the v1.0.0 review's quick fixes (TASK-1905).
  `checkAgentToken` refuses with `{ reason: "invalid-token", message }`,
  saying why (ran out, another address, app, project or mode), rather than
  a bare string, and with `unavailable` when Infra's public keys can't be
  fetched, rather than calling a good token bad; the package's own reasons
  are `CLIENT_ERRORS`, beside `INFRA_ERRORS`. A token must have `exp` and
  `typ: at+jwt`, with 5 seconds' clock skew allowed. A request or
  connection ID that isn't Infra's shape is refused `not-found` before any
  call, and encoded in the path. Claude's OAuth calls refuse a body over
  16 KB with 413. A dev server with `INFRA_SECRET_KEY`, or on Railway,
  calls nothing rather than the stand-in. The stand-in links only to this
  computer and the project's domains, as Infra does. Keys may be 32 to 128
  letters, digits and underscores after their prefix; a success is any
  2xx; times may carry an offset; a way back to Claude must be http or
  https. `LOOPBACK_HOSTNAMES` and `isLoopbackHost` are this computer's
  names, `[::1]` included. `jose` is `^6.2.15`; `main` and `types` are
  set. `example.com` is every example. An app that compared
  `checkAgentToken`'s error to `"invalid-token"` reads `error.reason`
  instead; the templates check only `ok`, so they change nothing.
- 0.3.0 (Nov 23, 2026): a comment goes to `POST /v1/board/comments`, the
  board's prefix, as Claude's login has `/v1/agents` (TASK-1891), with no
  old path kept, so 0.2.0's comments stop reaching Infra once it deploys:
  take this release in its place. Nothing else changes for an app.
- 0.2.0 (Nov 23, 2026): Infra's API takes its v1 shape, with no
  backward compatibility (TASK-1891), so an app must take this release
  when Infra deploys it. Infra's contract, every call's request and answer
  as zod schemas and every reason it refuses one (`INFRA_ERRORS`), is
  here, exported on its own at `@superforge/infra/contract`, and Infra
  checks what it's sent with it. Every refusal is `{ reason, message, … }`,
  as a template's API answers, passed on as it is. Login takes
  `{ channel: "email", address }` and `link_to`, the page its link opens,
  in place of `email` and `origin`, and answers `{ channel, address }`;
  `too-soon` and `too-many` are one `rate-limited`. A comment carries
  `user_id` and `user_name`. Claude's login is under `/v1/agents`: its
  connections are the app's `user_id`'s, every token is for the address
  Claude asked for (`resource`) rather than `/admin/mcp`, the server's
  metadata is built here, and authorize sends the browser to the app's
  Allow page wherever the app keeps it (`paths`). A build never reads
  `INFRA_URL`.
- 0.1.1 (Nov 23, 2026): every call tells Infra which version of the
  package made it, in an `Infra-Client` header (`@superforge/infra/0.1.1`),
  its OAuth calls passed through included, so Infra can see which version
  each app is on and say when one's out of date.
- 0.1.0 (Nov 23, 2026): the first release. Infra's client, the stand-in
  and the choice between them, moved out of Foundation's and Skylevel's
  `source/backend/infra/`, with Skylevel's `project()` for every app. Every
  refusal carries Infra's `message`, what went wrong and what fixes it,
  and `unavailable` says why too: no key in a build, a key Infra refused,
  an Infra that didn't answer, or an error this version doesn't know, like
  a call Infra retired. Every refusal is logged with its words. The result
  types are the package's own, `OperationResult` and
  `AsyncOperationResult`.
