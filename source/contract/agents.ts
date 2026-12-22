import { z } from "zod"
import { invalid_refusal, not_found_refusal, refusal } from "./errors.js"
import { user_id } from "./people.js"
import { key_mode } from "./project.js"

// Claude logging in to an app's own MCP, through Infra, under
// `/v1/agents`: Infra is the OAuth server every app shares, so the app
// never builds one. Claude only ever talks to the app; the app's server
// passes its OAuth calls on to `/v1/agents/oauth/*`, its Allow page and
// account page call the rest, and it checks the tokens Infra signs with
// Infra's public keys, without calling Infra. Infra's README, "Claude",
// has the flow.

/** What someone on the app's team lets Claude do through its MCP */
export const AGENT_SCOPES = ["read", "act"] as const
export const agent_scope = z.enum(AGENT_SCOPES)
export type AgentScope = z.infer<typeof agent_scope>

/**
 * Scopes as an answer carries them: whatever Infra says, keeping the ones
 * this release knows, as the token check does. Infra may add a scope, and
 * a release that can't read it would find the whole answer unreadable.
 */
const known_scopes = z
    .array(z.string())
    .transform((scopes) =>
        AGENT_SCOPES.filter((scope) => scopes.includes(scope))
    )

/**
 * The header the app's server sends Claude's OAuth calls on with: where
 * Claude reached the app, `https://example.com`, its tokens' issuer.
 * Only a header can carry it, since the call's body and query are Claude's.
 */
export const APP_ORIGIN_HEADER = "App-Origin"

/**
 * The header an app says its Allow page is ready for an unchecked client
 * with (`agent_request`'s `client_checked`), and what it sends in it, which
 * the client sends once the app turns `unchecked_clients` on. Without it
 * Infra refuses an unchecked client, so a copy that takes a release of the
 * package and keeps its old Allow page is never asked for one.
 */
export const ALLOW_PAGE_HEADER = "App-Allow-Page"
export const WARNS_OF_UNCHECKED = "unchecked-clients"

/**
 * Where the app answers Claude's login, which its OAuth metadata names and
 * its authorize call sends the browser to: its OAuth calls (`/oauth`, then
 * `/authorize`, `/token`, `/register` and `/revoke`), and its Allow page
 * (`/connect`, then the request's ID). An app with others gives its own to
 * `chooseInfra`; Infra keeps none.
 */
export type AppPaths = { oauth: string; allow: string }
export const APP_PATHS: AppPaths = { oauth: "/oauth", allow: "/connect" }

/**
 * An ID Infra makes for a request or a connection, as the app puts it in a
 * path: letters, digits, `_` and `-`, so it can't reach another address
 */
export const AGENT_ID = /^[\w-]{1,128}$/
export const agent_id = z.string().regex(AGENT_ID)

/** The OAuth calls Claude makes, which the app passes on */
export const OAUTH_CALLS = ["authorize", "token", "register", "revoke"] as const
export type OAuthCall = (typeof OAUTH_CALLS)[number]

/**
 * What `GET /v1/agents/oauth/authorize` answers the app: the request Claude
 * made, for the browser to go to the app's Allow page with, or where it
 * goes back to Claude with an error
 */
export const agent_authorized = z.union([
    z.object({ request: z.object({ id: agent_id }) }),
    z.object({ redirect_to: z.url({ protocol: /^https?$/ }) })
])

/** Why authorize sends nothing back to Claude: answered as plain words */
export const authorize_refused = z.union([
    refusal("unknown-client", {}),
    refusal("unknown-origin", {}),
    invalid_refusal
])

/** `GET /v1/agents/requests/:request_id`: what the Allow page shows */
export const agent_request = z.object({
    request: z.object({
        id: z.string(),
        // Who's asking. Unless `client_checked`, it's what they call
        // themselves, cleaned: a stranger's text, which proves nothing.
        client_name: z.string(),
        // Whether Infra knows who's asking, by the exact address access is
        // sent to. Taken as not, should Infra not say.
        client_checked: z.boolean().default(false),
        // The host access is sent to, with its port if it has one, like
        // `claude.ai`, to show beside a warning for an unchecked client.
        // Empty should Infra not say.
        client_host: z.string().default(""),
        scopes: known_scopes,
        // The address Claude asked to use, which its tokens are good for:
        // the app's MCP
        resource: z.string(),
        expires_at: z.iso
            .datetime({ offset: true })
            .transform((value) => new Date(value))
    })
})
export type AgentRequest = z.output<typeof agent_request>["request"]

/** `POST /v1/agents/requests/:request_id/allow`: who allowed what */
export const agent_allow = z.object({
    user_id,
    scopes: z.array(agent_scope).min(1),
    // That they chose, apart from allowing it in, to let an unchecked
    // client change things: without it, Infra leaves `act` out for one. A
    // checked client needs none.
    act_confirmed: z.boolean().optional()
})
export type AgentAllow = z.input<typeof agent_allow>

/** What allowing or denying answers: where the browser goes back to Claude */
export const agent_redirect = z.object({
    redirect_to: z.url({ protocol: /^https?$/ })
})

/** `GET` and `DELETE /v1/agents/connections?user_id=…`: whose */
export const connections_query = z.object({ user_id })

/** One of Claude's connections, as the app's Connected list shows it */
export const agent_connection = z.object({
    id: z.string(),
    user_id: z.string(),
    client_name: z.string(),
    // As its request had them: null for a host Infra didn't keep, on a
    // connection from before it did
    client_checked: z.boolean().default(false),
    client_host: z.string().nullable().default(null),
    scopes: known_scopes,
    resource: z.string(),
    // When Claude last refreshed it, to within about ten minutes
    last_used_at: z.iso
        .datetime({ offset: true })
        .transform((value) => new Date(value)),
    created_at: z.iso
        .datetime({ offset: true })
        .transform((value) => new Date(value))
})
export type AgentConnection = z.output<typeof agent_connection>

/** `GET /v1/agents/connections?user_id=…`: theirs, oldest first */
export const agent_connections = z.object({
    connections: z.array(agent_connection)
})

/** What ending connections answers: how many it ended */
export const agent_ended = z.object({ ended: z.number().int() })

/** Why Infra refused a call about a request or a connection */
export const agent_refused = z.union([
    not_found_refusal,
    refusal("not-asked", {}),
    refusal("act-not-confirmed", {})
])
export type AgentRefused = z.output<typeof agent_refused>

/**
 * What an access token Infra signs says, beyond its issuer (the app's
 * origin), audience (the address it's for), and expiry: whom Claude acts as
 * (`sub`, the app's user ID), what they allowed (`scope`, space-separated),
 * the project and mode, and the connection it's from
 */
export const agent_claims = z.object({
    sub: z.string(),
    scope: z.string(),
    project: z.string(),
    mode: key_mode,
    connection: z.string()
})
