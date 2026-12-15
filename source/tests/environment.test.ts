import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { beforeEach, expect, test, vi } from "vitest"
import { serverEnvironment } from "../environment.js"

// The variables a server is given: a build's as they are, and a dev
// server's with its checkout's `.env` beneath them, or its main
// checkout's in a worktree with no `.env` of its own

const OPENROUTER_KEY = "openrouter-key-for-the-tests"
const RESEND_KEY = "resend-key-for-the-tests"

let logged: ReturnType<typeof vi.spyOn>[] = []

beforeEach(() => {
    logged = (["debug", "info", "warn", "error", "log"] as const).map((level) =>
        vi.spyOn(console, level).mockImplementation(() => {})
    )
})

// Whether anything logged carries one of the keys, anywhere in what it
// was given
function printedKey() {
    const printed = JSON.stringify(
        logged.flatMap((spy) => spy.mock.calls),
        (_key, value: unknown) =>
            value instanceof Error ? `${value.message} ${value.stack}` : value
    )
    return printed.includes(OPENROUTER_KEY) || printed.includes(RESEND_KEY)
}

// A folder for a checkout of the test's own, with no `.env`
function emptyCheckout() {
    return mkdtempSync(join(tmpdir(), "app-environment-"))
}

// A main checkout and a worktree of it, as git lays them out: the
// worktree's .git a file naming its folder in the main's .git, whose
// `commondir` names the main's .git
function mainAndWorktree() {
    const main = emptyCheckout()
    const worktree_git = join(main, ".git", "worktrees", "feature")
    mkdirSync(worktree_git, { recursive: true })
    writeFileSync(join(worktree_git, "commondir"), "../..\n")
    const worktree = join(main, ".claude", "worktrees", "feature")
    mkdirSync(worktree, { recursive: true })
    writeFileSync(join(worktree, ".git"), `gitdir: ${worktree_git}\n`)
    return { main, worktree }
}

test("a build's variables are the process's, whatever .env says", () => {
    const checkout = emptyCheckout()
    writeFileSync(
        join(checkout, ".env"),
        `OPENROUTER_API_KEY=${OPENROUTER_KEY}\n`
    )
    const environment = { NODE_ENV: "production" }

    const built = serverEnvironment(false, { environment, checkout })
    expect(built).toBe(environment)
    expect(built.OPENROUTER_API_KEY).toBeUndefined()
    expect(serverEnvironment(false)).toBe(process.env)
})

test("a dev server has its checkout's .env beneath the shell's variables", () => {
    const checkout = emptyCheckout()
    writeFileSync(
        join(checkout, ".env"),
        `OPENROUTER_API_KEY=${OPENROUTER_KEY}\nRESEND_API_KEY="${RESEND_KEY}"\nPORT=4000\n`
    )
    const environment = { PORT: "5173" }

    const dev = serverEnvironment(true, { environment, checkout })
    expect(dev.OPENROUTER_API_KEY).toBe(OPENROUTER_KEY)
    expect(dev.RESEND_API_KEY).toBe(RESEND_KEY)
    // What the shell sets wins, and the process's own is left as it was
    expect(dev.PORT).toBe("5173")
    expect(environment).toEqual({ PORT: "5173" })
    expect(printedKey()).toBe(false)
})

test("a worktree with no .env of its own reads its main checkout's", () => {
    const { main, worktree } = mainAndWorktree()
    writeFileSync(join(main, ".env"), `OPENROUTER_API_KEY=${OPENROUTER_KEY}\n`)

    const dev = serverEnvironment(true, { environment: {}, checkout: worktree })
    expect(dev.OPENROUTER_API_KEY).toBe(OPENROUTER_KEY)
    expect(printedKey()).toBe(false)
})

test("a worktree with a .env of its own reads that one alone", () => {
    const { main, worktree } = mainAndWorktree()
    writeFileSync(join(main, ".env"), `OPENROUTER_API_KEY=${OPENROUTER_KEY}\n`)
    writeFileSync(join(worktree, ".env"), `RESEND_API_KEY=${RESEND_KEY}\n`)

    const dev = serverEnvironment(true, { environment: {}, checkout: worktree })
    expect(dev.RESEND_API_KEY).toBe(RESEND_KEY)
    expect(dev.OPENROUTER_API_KEY).toBeUndefined()
})

test("a dev server with no .env has the shell's variables alone", () => {
    expect(
        serverEnvironment(true, {
            environment: { PORT: "5173" },
            checkout: emptyCheckout()
        })
    ).toEqual({ PORT: "5173" })

    // A worktree whose main checkout has no .env either
    const { worktree } = mainAndWorktree()
    expect(
        serverEnvironment(true, { environment: {}, checkout: worktree })
    ).toEqual({})

    // A checkout that's no folder at all
    expect(
        serverEnvironment(true, {
            environment: {},
            checkout: join(emptyCheckout(), "missing")
        })
    ).toEqual({})
})

test("a worktree whose main checkout can't be found has the shell's variables, and says so", () => {
    const checkout = emptyCheckout()
    writeFileSync(join(checkout, ".git"), "gitdir: /nowhere/.git/worktrees/x\n")

    expect(
        serverEnvironment(true, { environment: { PORT: "5173" }, checkout })
    ).toEqual({ PORT: "5173" })
    expect(console.warn).toHaveBeenCalledWith(
        "A worktree's main checkout couldn't be found",
        expect.objectContaining({ checkout })
    )
    expect(printedKey()).toBe(false)
})
