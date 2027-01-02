import type { IConvertedState } from "../lib/interfaces";

/**
 * Turns a value into a number where possible, so that the functions can calculate with it: "21.5" becomes 21.5, true
 * becomes 1. Returns a copy, because the sender may reuse the state.
 */
export function convertStateValueToNumber(
    state: ioBroker.State | null | undefined,
): IConvertedState | null | undefined {
    if (state?.val != null) {
        const numValue = Number(state.val);
        if (!isNaN(numValue)) {
            return { ...state, val: numValue, unconvertedVal: state.val };
        }
    }
    return state;
}
