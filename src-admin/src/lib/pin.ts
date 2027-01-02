/** Number of digits in a HomeKit PIN. */
const DIGITS = 8;

/** Puts the dashes into a PIN: "12345" becomes "123-45". */
export function dashPin(digits: string): string {
    const d = digits.slice(0, DIGITS);
    return [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8)].filter(part => part !== "").join("-");
}

const digitsOf = (text: string): string => text.replace(/\D/g, "");

/** Where the cursor belongs after a number of digits. */
function caretAfterDigits(text: string, count: number): number {
    if (count <= 0) {
        return 0;
    }
    let seen = 0;
    for (let i = 0; i < text.length; i += 1) {
        if (/\d/.test(text[i])) {
            seen += 1;
            if (seen === count) {
                return i + 1;
            }
        }
    }
    return text.length;
}

/**
 * Keeps a PIN in the right format while the user types, pastes or deletes, and says where the cursor belongs. `forward`
 * is true for the Delete key.
 */
export function formatPinInput(
    next: string,
    previous = "",
    caret = next.length,
    forward = false,
): { value: string; caret: number } {
    // a single typed character into a full code is rejected like `maxLength` would (a paste is not): at the caret, or
    // over a selected dash
    const single =
        (next.length === previous.length || next.length === previous.length + 1) &&
        previous.startsWith(next.slice(0, caret - 1)) &&
        previous.endsWith(next.slice(caret));
    if (single && digitsOf(previous).length === DIGITS && digitsOf(next).length > DIGITS) {
        return { value: previous, caret: Math.max(0, caret - 1) };
    }
    let digits = digitsOf(next);
    let before = digitsOf(next.slice(0, caret)).length;
    // deleting only a dash between digits would be undone by re-dashing: take the neighbouring digit with it
    const removedDash =
        previous[caret] === "-" &&
        /\d/.test(previous.slice(caret + 1)) &&
        previous.slice(0, caret) + previous.slice(caret + 1) === next;
    if (removedDash && forward) {
        digits = digits.slice(0, before) + digits.slice(before + 1);
    } else if (removedDash && before > 0) {
        digits = digits.slice(0, before - 1) + digits.slice(before);
        before -= 1;
    }
    digits = digits.slice(0, DIGITS);
    before = Math.min(before, digits.length);
    const value = dashPin(digits);
    let position = caretAfterDigits(value, before);
    // the caret was behind a dash and stays there: a dash typed by hand where one belongs, or Delete right after one
    const typed = next.length === previous.length + 1;
    if ((typed || forward) && next[caret - 1] === "-" && value[position] === "-") {
        position += 1;
    }
    return { value, caret: position };
}
