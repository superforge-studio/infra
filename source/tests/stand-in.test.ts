import { afterEach, expect, test, vi } from "vitest"
import { MINUTE } from "../primitives.js"
import { standInInfra } from "../stand-in.js"

// The stand-in treats a code and a link as Infra's test mode does, so what
// the tests and a dev server without a test key see is what a test key
// gets from the real one

const EMAIL = "ada@example.com"
const LINK_TO = "http://localhost:3000/login"

afterEach(() => {
    vi.useRealTimers()
})

// A login started on a new stand-in: its code, and its link's token
async function started(link_to: string | null = LINK_TO) {
    const infra = standInInfra()
    const sent = await infra.startLogin({
        channel: "email",
        address: EMAIL,
        ip: "::1",
        link_to: link_to ?? undefined
    })
    if (!sent.ok || sent.data.test === null) {
        throw new Error("The stand-in didn't start a login")
    }
    const { code, link } = sent.data.test
    return { infra, sent: sent.data, code, token: link?.split("#")[1] }
}

test("starting answers the code, and a link to the page the app names", async () => {
    const { sent, code } = await started()
    expect(sent.address).toBe(EMAIL)
    expect(sent.with_link).toBe(true)
    expect(code).toMatch(/^\d{6}$/)
    expect(sent.test?.link).toMatch(
        /^http:\/\/localhost:3000\/login#[\w-]{43}$/
    )
})

test("a link goes only to this computer and the project's domains, over https", async () => {
    const infra = standInInfra({ domains: ["example.com"] })
    const link = async (link_to: string) => {
        const sent = await infra.startLogin({
            channel: "email",
            address: EMAIL,
            ip: "::1",
            link_to
        })
        if (!sent.ok) {
            throw new Error("The stand-in didn't start a login")
        }
        return {
            with_link: sent.data.with_link,
            page: sent.data.test?.link?.split("#")[0] ?? null
        }
    }
    expect(await link("http://example.com:8080/login?next=/a")).toEqual({
        with_link: true,
        page: "https://example.com/login?next=/a"
    })
    expect(await link("http://[::1]:3000/login")).toEqual({
        with_link: true,
        page: "http://[::1]:3000/login"
    })
    expect(await link("https://other.com/login")).toEqual({
        with_link: false,
        page: null
    })
})

test("without link_to, there's a code but no link", async () => {
    const { sent } = await started(null)
    expect(sent.with_link).toBe(false)
    expect(sent.test?.link).toBeNull()
})

test("the code logs in once", async () => {
    const { infra, code } = await started()
    expect(
        await infra.verifyLogin({ channel: "email", address: EMAIL, code })
    ).toEqual({
        ok: true,
        data: { channel: "email", address: EMAIL }
    })
    expect(
        await infra.verifyLogin({ channel: "email", address: EMAIL, code })
    ).toEqual({
        ok: false,
        error: {
            reason: "no-code",
            message: expect.stringContaining("No code is waiting")
        }
    })
})

test("the link logs in once, and spends the code with it", async () => {
    const { infra, code, token = "" } = await started()
    expect(await infra.verifyLogin({ token })).toEqual({
        ok: true,
        data: { channel: "email", address: EMAIL }
    })
    expect(await infra.verifyLogin({ token })).toEqual({
        ok: false,
        error: {
            reason: "no-link",
            message: expect.stringContaining("That link has been used")
        }
    })
    expect(
        (await infra.verifyLogin({ channel: "email", address: EMAIL, code })).ok
    ).toBe(false)
})

test("five wrong guesses stop the code, the right one after them too", async () => {
    const { infra, code } = await started()
    const wrong = code === "000000" ? "111111" : "000000"
    for (const attempts_left of [4, 3, 2, 1]) {
        expect(
            await infra.verifyLogin({
                channel: "email",
                address: EMAIL,
                code: wrong
            })
        ).toEqual({
            ok: false,
            error: {
                reason: "wrong-code",
                attempts_left,
                message: expect.stringContaining("isn't the code")
            }
        })
    }
    expect(
        await infra.verifyLogin({
            channel: "email",
            address: EMAIL,
            code: wrong
        })
    ).toEqual({
        ok: false,
        error: {
            reason: "no-code",
            message: expect.stringContaining("No code is waiting")
        }
    })
    expect(
        await infra.verifyLogin({ channel: "email", address: EMAIL, code })
    ).toEqual({
        ok: false,
        error: {
            reason: "no-code",
            message: expect.stringContaining("No code is waiting")
        }
    })
})

test("a new email replaces the last, whose code and link stop working", async () => {
    const { infra, code, token = "" } = await started()
    const again = await infra.startLogin({
        channel: "email",
        address: EMAIL,
        ip: "::1",
        link_to: LINK_TO
    })
    expect(again.ok).toBe(true)
    expect(await infra.verifyLogin({ token })).toEqual({
        ok: false,
        error: {
            reason: "no-link",
            message: expect.stringContaining("That link has been used")
        }
    })
    const old = await infra.verifyLogin({
        channel: "email",
        address: EMAIL,
        code
    })
    // The old code is wrong for the new one, unless they happen to match
    if (again.ok && again.data.test?.code !== code) {
        expect(old).toEqual({
            ok: false,
            error: {
                reason: "wrong-code",
                attempts_left: 4,
                message: expect.stringContaining("4 more times")
            }
        })
    }
})

test("the code and the link stop after 15 minutes", async () => {
    vi.useFakeTimers()
    const { infra, code, token = "" } = await started()
    vi.advanceTimersByTime(15 * MINUTE)
    expect(
        await infra.verifyLogin({ channel: "email", address: EMAIL, code })
    ).toEqual({
        ok: false,
        error: {
            reason: "no-code",
            message: expect.stringContaining("No code is waiting")
        }
    })
    expect(await infra.verifyLogin({ token })).toEqual({
        ok: false,
        error: {
            reason: "no-link",
            message: expect.stringContaining("That link has been used")
        }
    })
})

// A link made for the app's own message, to `link_to`
async function madeLink(link_to: string) {
    const infra = standInInfra({ domains: ["example.com"] })
    const made = await infra.makeLoginLink({
        channel: "email",
        address: EMAIL,
        ip: "::1",
        link_to
    })
    return { infra, made }
}

test("a link the app sends itself logs in once, for 24 hours", async () => {
    vi.useFakeTimers()
    const { infra, made } = await madeLink(
        "http://example.com:8080/login?for=build-kit"
    )
    if (!made.ok) {
        throw new Error("The stand-in didn't make a link")
    }
    expect(made.data.link).toMatch(
        /^https:\/\/example\.com\/login\?for=build-kit#[\w-]{43}$/
    )
    expect(made.data.expires_at.getTime() - Date.now()).toBe(24 * 60 * MINUTE)
    const token = made.data.link.split("#")[1] ?? ""
    vi.advanceTimersByTime(23 * 60 * MINUTE)
    expect(await infra.verifyLogin({ token })).toEqual({
        ok: true,
        data: { channel: "email", address: EMAIL }
    })
    expect((await infra.verifyLogin({ token })).ok).toBe(false)
})

test("a link the app sends itself stops after 24 hours", async () => {
    vi.useFakeTimers()
    const { infra, made } = await madeLink("https://example.com/login")
    const token = made.ok ? (made.data.link.split("#")[1] ?? "") : ""
    vi.advanceTimersByTime(24 * 60 * MINUTE)
    expect((await infra.verifyLogin({ token })).ok).toBe(false)
})

test("a link the app sends itself goes only to its own pages", async () => {
    const { made } = await madeLink("https://example.org/login")
    expect(made).toEqual({
        ok: false,
        error: {
            reason: "unavailable",
            message: expect.stringContaining("isn't on one of the project's")
        }
    })
})

// A comment as the toolbar files one, on the page someone had open
const COMMENT = {
    body: "Show his last message here",
    path: "/admin/conversations",
    title: "Conversations",
    element: null,
    viewport: { width: 1440, height: 900 },
    user_id: "5f0c1a2b-3d4e-4f60-8a9b-0c1d2e3f4a5b",
    user_name: "Jess",
    user_agent: null
}

test("a comment keeps its page's query, or has none", async () => {
    const infra = standInInfra()
    for (const query of ["?contact=ctc_123&tab=messages", null, undefined]) {
        expect((await infra.fileComment({ ...COMMENT, query })).ok).toBe(true)
    }
})

test("a query is from its ?, without a fragment", async () => {
    const infra = standInInfra()
    for (const query of ["contact=ctc_123", "?", "?contact=1#top", "?a b"]) {
        expect(await infra.fileComment({ ...COMMENT, query })).toEqual({
            ok: false,
            error: expect.objectContaining({
                reason: "invalid",
                issues: [expect.objectContaining({ path: "query" })]
            })
        })
    }
})

test("each comment's note is numbered, as a board's next would be", async () => {
    const infra = standInInfra()
    const items = []
    for (const body of ["One", "Two"]) {
        const filed = await infra.fileComment({ ...COMMENT, body })
        items.push(filed.ok ? filed.data.item : null)
    }
    expect(items).toEqual([
        { number: 1, name: "Infra's stand-in #1" },
        { number: 2, name: "Infra's stand-in #2" }
    ])
})
