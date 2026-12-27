// "Show" for validation issues: one mechanism.
//  - The panel asks EntityTree to select the item; EntityTree publishes a request through ShowContext.
//  - Collapsed parts (service panel, characteristic row, camera Advanced Settings) open themselves for a matching request.
//  - The editors mark fields with data-yahka-field="<id>" (see fieldAnchor in lib/validation.ts); focusField finds it,
//    scrolls to it and focuses it, retrying while an accordion is still opening.
import { createContext, useContext } from "react";
import type { IValidationTarget } from "@yahka/shared-config";
import { fieldAnchor } from "../lib/validation";

export interface IShowRequest {
    /** changes with every click on a Show link, so that the same target can be shown again */
    id: number;
    target: IValidationTarget;
}

export const ShowContext = createContext<IShowRequest | undefined>(undefined);

/** The field a "Show" button wants to jump to, for the sections that have to open for it. */
export const useShowRequest = (): IShowRequest | undefined => useContext(ShowContext);

/** Marks a field so that "Show" can find it. */
export const fieldAttr = (id: string): { "data-yahka-field": string } => ({ "data-yahka-field": id });

const FOCUSABLE = 'input:not([type="hidden"]), textarea, select, button, [tabindex]:not([tabindex="-1"])';

/** Finds the input to focus for a field. */
function focusableOf(anchor: HTMLElement): HTMLElement {
    if (anchor.matches(FOCUSABLE)) {
        return anchor;
    }
    const inner = anchor.querySelector<HTMLElement>(FOCUSABLE);
    if (inner) {
        return inner;
    }
    anchor.tabIndex = -1;
    return anchor;
}

/**
 * Jumps to a field after "Show". Keeps trying for a moment, because its section may still be opening. Returns a
 * function to stop it.
 */
export function focusField(root: ParentNode, target: IValidationTarget, done: () => void): () => void {
    const id = fieldAnchor(target);
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const attempt = (): void => {
        attempts += 1;
        const anchor =
            id === undefined
                ? undefined
                : Array.from(root.querySelectorAll<HTMLElement>("[data-yahka-field]")).find(
                      element => element.getAttribute("data-yahka-field") === id,
                  );
        const opening = anchor?.closest(".MuiCollapse-root:not(.MuiCollapse-entered)");
        if (anchor && (!opening || attempts >= 20)) {
            const element = focusableOf(anchor);
            element.scrollIntoView?.({ block: "center", behavior: "smooth" });
            element.focus({ preventScroll: true });
            if (document.activeElement === element || element.contains(document.activeElement)) {
                done();
                return;
            }
        }
        if (attempts >= 20) {
            done();
            return;
        }
        timer = setTimeout(attempt, 50);
    };
    timer = setTimeout(attempt, 0);
    return () => timer !== undefined && clearTimeout(timer);
}
