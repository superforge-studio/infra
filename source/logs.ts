import { infra_failure } from "./contract/all.js"

// What the package logs of a call that went wrong: codes, never words. An
// answer of Infra's can hold a login link, which logs in whoever opens it,
// and an error made reading or sending one can quote it: JSON.parse quotes
// the text it stopped at, and fetch the address or the header it refused.
// So no log has an answer, an error or an error's message, only what these
// two make of them, each held to a shape a login link or its token (43
// characters) can't have.

const LONGEST_CODE = 40
const REASON = /^[a-z]+(-[a-z]+)*$/
const CODE = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/
const NAME = /^[A-Za-z]+$/

/**
 * The reason in a refusal of Infra's, one this release doesn't know too,
 * or `unreadable` for an answer with none
 */
export function refusalReason(json: unknown) {
    const failure = infra_failure.safeParse(json)
    return failure.success && fits(REASON, failure.data.error.reason)
        ? failure.data.error.reason
        : "unreadable"
}

/**
 * An error's code: its own (`ERR_JWT_EXPIRED`), or its cause's, where
 * fetch says why it failed (`ECONNREFUSED`), or else its name
 * (`TimeoutError`)
 */
export function errorCode(error: unknown) {
    if (!(error instanceof Error)) {
        return "unknown"
    }
    for (const each of [error, error.cause]) {
        if (
            each instanceof Error &&
            "code" in each &&
            typeof each.code === "string" &&
            fits(CODE, each.code)
        ) {
            return each.code
        }
    }
    return fits(NAME, error.name) ? error.name : "unknown"
}

function fits(shape: RegExp, value: string) {
    return value.length <= LONGEST_CODE && shape.test(value)
}
