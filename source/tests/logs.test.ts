import { inspect } from "node:util"
import { beforeEach, expect, test, vi } from "vitest"
import { infraClient } from "../client.js"
import { errorCode, refusalReason } from "../logs.js"

// A login link logs in whoever opens it, so none may reach an app's logs,
// or an error thrown to it, whatever Infra answers and however it fails

const KEY = "sf_test_0123456789abcdefghijklmnopqrstuv"
const ORIGIN = "https://example.com"
const TOKEN = "FAKE-login_token-0123456789-abcdefghijklmno"
const LINK = `${ORIGIN}/login#${TOKEN}`
const LEVELS = ["debug", "info", "warn", "error", "log"] as const

beforeEach(() => {
    for (const level of LEVELS) {
        vi.spyOn(console, level).mockImplementation(() => {})
    }
})

// Everything logged, as a console prints it and deeper: an error's message,
// stack, cause and own fields too
function logged() {
    return inspect(
        LEVELS.flatMap((level) => vi.mocked(console[level]).mock.calls),
        { depth: null, showHidden: true, maxStringLength: null }
    )
}

// No part of the token either: a parse error quotes only some of the text
function expectNoLink(text: string) {
    expect(text).not.toContain(`${ORIGIN}/login`)
    for (let at = 0; at + 8 <= TOKEN.length; at += 1) {
        expect(text).not.toContain(TOKEN.slice(at, at + 8))
    }
}

// How Infra can fail with a login link in what it says
const json = (status: number, body: unknown) => async () =>
    Response.json(body, { status })
const FAILURES: [string, typeof fetch][] = [
    ["a success in another shape", json(200, { url: LINK, nested: [LINK] })],
    ["a refusal in another shape", json(500, { link: LINK })],
    [
        "a refusal with the link as its reason",
        json(400, { error: { reason: LINK, message: LINK } })
    ],
    [
        "a refusal with the token as its reason",
        json(400, { error: { reason: TOKEN, message: LINK } })
    ],
    [
        "a refusal quoting it",
        json(400, {
            error: {
                reason: "invalid",
                message: `Not ${LINK}`,
                issues: [{ path: LINK, message: LINK }]
            }
        })
    ],
    ["text that isn't JSON", async () => new Response(LINK)],
    ["the token alone", async () => new Response(TOKEN)],
    ["JSON cut short", async () => new Response(`{"link":"${LINK}`)],
    ["JSON broken after it", async () => new Response(`{"a":"${LINK}"x}`)],
    [
        "a redirect no header can hold",
        json(200, { redirect_to: `https://example.com/login\0#${TOKEN}` })
    ],
    [
        "a fetch that quotes it",
        async () => {
            throw Object.assign(
                new TypeError(`Failed to parse URL from ${LINK}`, {
                    cause: Object.assign(new Error(LINK), {
                        code: "ERR_INVALID_URL",
                        input: LINK
                    })
                }),
                { url: LINK }
            )
        }
    ],
    [
        "an error whose code and name are it",
        async () => {
            throw Object.assign(new Error(LINK), { code: TOKEN, name: LINK })
        }
    ]
]

test.each(FAILURES)(
    "no call logs or throws a login link: %s",
    async (_, send) => {
        const infra = infraClient({
            key: KEY,
            url: "https://infra.test/v1",
            send
        })
        const login = {
            channel: "email" as const,
            address: "ada@example.com",
            ip: "203.0.113.7"
        }
        const oauth = (call: "authorize" | "token") =>
            infra.passOAuth(
                new Request(`${ORIGIN}/oauth/${call}?state=${TOKEN}`),
                call,
                ORIGIN
            )
        const calls: (() => Promise<unknown>)[] = [
            () => infra.project(),
            () => infra.startLogin(login),
            () => infra.makeLoginLink({ ...login, link_to: `${ORIGIN}/login` }),
            () => infra.verifyLogin({ token: TOKEN }),
            () =>
                infra.fileComment({
                    body: "Bigger",
                    path: "/",
                    title: null,
                    element: null,
                    viewport: null,
                    user_id: "u-1",
                    user_name: "Ada",
                    user_agent: null
                }),
            () => infra.agentRequest("r-1"),
            () => infra.allowAgent("r-1", { user_id: "u-1", scopes: ["read"] }),
            () => infra.denyAgent("r-1"),
            () => infra.agentConnections("u-1"),
            () => infra.endAgentConnection("c-1"),
            () => infra.endAgentConnections("u-1"),
            () =>
                infra.checkAgentToken("not.a.token", {
                    origin: ORIGIN,
                    resource: `${ORIGIN}/admin/mcp`
                }),
            () => oauth("authorize"),
            () => oauth("token")
        ]
        for (const call of calls) {
            // Nothing here is a bug of the app's, so nothing throws at all
            await expect(call()).resolves.toBeDefined()
        }
        expect(logged()).toContain("/login/links")
        expectNoLink(logged())
    }
)

test("Infra's public keys, unread, leave no login link in the logs", async () => {
    for (const body of [LINK, JSON.stringify({ keys: LINK })]) {
        const infra = infraClient({
            key: KEY,
            url: "https://infra.test/v1",
            send: async (input) =>
                String(input).endsWith("/project")
                    ? Response.json({
                          project: { id: "p-1", name: "Example", domains: [] },
                          mode: "test"
                      })
                    : new Response(body)
        })
        // A token's header alone is read before the keys are fetched
        const header = btoa(JSON.stringify({ alg: "ES256", typ: "at+jwt" }))
        const checked = await infra.checkAgentToken(
            `${header.replaceAll("=", "")}.e30.AAAA`,
            { origin: ORIGIN, resource: `${ORIGIN}/admin/mcp` }
        )
        expect(checked).toMatchObject({
            ok: false,
            error: { reason: "unavailable" }
        })
    }
    expect(logged()).toContain("Infra's public keys couldn't be fetched")
    expectNoLink(logged())
})

test("a redirect no header can hold is Infra's failure, answered in words", async () => {
    const infra = infraClient({
        key: KEY,
        url: "https://infra.test/v1",
        send: json(200, { redirect_to: `https://example.com/login\0#${TOKEN}` })
    })
    const answer = await infra.passOAuth(
        new Request(`${ORIGIN}/oauth/authorize`),
        "authorize",
        ORIGIN
    )
    expect(answer.status).toBe(503)
    const text = await answer.text()
    expect(text).toContain("temporarily_unavailable")
    expectNoLink(text)
})

test("what's logged still says why: the call, the status and a code", async () => {
    const refused = new TypeError("fetch failed", {
        cause: Object.assign(new Error("connect"), { code: "ECONNREFUSED" })
    })
    expect(errorCode(refused)).toBe("ECONNREFUSED")
    expect(errorCode(new DOMException("Slow", "TimeoutError"))).toBe(
        "TimeoutError"
    )
    expect(errorCode(LINK)).toBe("unknown")
    // A reason newer than this release is logged too
    expect(refusalReason({ error: { reason: "busy", message: "" } })).toBe(
        "busy"
    )

    const infra = infraClient({
        key: KEY,
        url: "https://infra.test/v1",
        send: async () => new Response(LINK, { status: 502 })
    })
    await infra.verifyLogin({ token: TOKEN })
    expect(console.error).toHaveBeenCalledWith("Infra answered without JSON", {
        call: "/login/verify",
        status: 502,
        code: "SyntaxError"
    })
})
