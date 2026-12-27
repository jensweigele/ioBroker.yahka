let evalAllowed: boolean | undefined;

/**
 * Finds typing mistakes in the user's conversion script while they edit it. Only checks the script, never runs it;
 * returns '' when it is fine or the browser does not allow the check.
 */
export function syntaxHint(body: string): string {
    if (evalAllowed === undefined) {
        try {
            new Function("");
            evalAllowed = true;
        } catch {
            evalAllowed = false;
        }
    }
    if (!evalAllowed || !body.trim()) {
        return "";
    }
    try {
        new Function("value", body);
        return "";
    } catch (e) {
        return e instanceof SyntaxError ? e.message : "";
    }
}
