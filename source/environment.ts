import { existsSync, readFileSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { parseEnv } from "node:util"

// The variables a server is given. A build has Railway's, in
// `process.env`, and nothing else. A dev server has those of the shell it
// runs in and its checkout's `.env` beneath them, which Vite doesn't give
// the server (its `loadEnv` copies only `VITE_` variables, for the
// browser): so a dev server finds the keys of the app's own services,
// `OPENROUTER_API_KEY`, `RESEND_API_KEY` and the like, where `chooseInfra`
// finds its test key. A git worktree with no `.env` of its own reads its
// main checkout's, so a key is set once on a computer and every worktree
// of the checkout has it.
//
// Nothing here logs a variable's value: what's logged names the file.

/** A server's variables, as `process.env` has them. */
export type ServerEnvironment = Record<string, string | undefined>

/**
 * The variables a server is given: in a build, `environment` as it is; in
 * a dev server, `environment` with the checkout's `.env` beneath it, or its
 * main checkout's in a git worktree with no `.env` of its own, so a
 * variable the shell sets wins over the file's. A dev server's is a copy,
 * read again at each call, so an edit to `.env` needs no restart.
 */
export function serverEnvironment(
    // Whether this is a dev server rather than a build: in an app,
    // `import.meta.env.DEV`
    development: boolean,
    {
        environment = process.env,
        checkout = process.cwd()
    }: {
        // The process's environment
        environment?: ServerEnvironment
        // The checkout a dev server runs in, whose `.env` it reads
        checkout?: string
    } = {}
): ServerEnvironment {
    if (!development) {
        return environment
    } else {
        return { ...checkoutVariables(checkout), ...environment }
    }
}

// The variables in `checkout`'s `.env`, or, in a git worktree with no
// `.env` of its own, in its main checkout's
function checkoutVariables(checkout: string): ServerEnvironment {
    const own = envFile(join(checkout, ".env"))
    if (own !== undefined) {
        return own
    }
    const main = mainCheckout(checkout)
    if (main === null) {
        return {}
    } else {
        return envFile(join(main, ".env")) ?? {}
    }
}

// What a `.env` file sets, or undefined when there's no such file
function envFile(path: string): ServerEnvironment | undefined {
    if (!existsSync(path)) {
        return undefined
    }
    try {
        return parseEnv(readFileSync(path, "utf8"))
    } catch (error) {
        console.warn("A .env file couldn't be read", { path, error })
        return undefined
    }
}

// The main checkout of a git worktree, or null for a checkout that isn't
// one. A worktree's `.git` is a file naming its folder in the main
// checkout's `.git` (`gitdir: …/.git/worktrees/<name>`), whose `commondir`
// names that `.git`.
function mainCheckout(checkout: string) {
    const dot_git = join(checkout, ".git")
    try {
        if (!existsSync(dot_git) || statSync(dot_git).isDirectory()) {
            return null
        }
        const pointer = /^gitdir:\s*(.+)$/m.exec(readFileSync(dot_git, "utf8"))
        if (pointer?.[1] === undefined) {
            return null
        }
        const worktree_git = resolve(checkout, pointer[1].trim())
        const common = readFileSync(join(worktree_git, "commondir"), "utf8")
        return dirname(resolve(worktree_git, common.trim()))
    } catch (error) {
        console.warn("A worktree's main checkout couldn't be found", {
            checkout,
            error
        })
        return null
    }
}
