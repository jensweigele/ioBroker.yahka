// "Show" of a validation issue: selects its item; the editor opens the sections and the field gets the focus.
import type React from "react";
import { useEffect, useRef, useState } from "react";
import type { IValidationIssue } from "@yahka/shared-config";
import { focusField, type IShowRequest } from "../show";

/** Handles "Show" in the problem list: selects the device, then jumps to the field. */
export function useShowIssue(
    keys: readonly string[],
    select: (key: string) => void,
    editorCard: React.RefObject<HTMLDivElement | null>,
): { show: IShowRequest | undefined; onShow: (issue: IValidationIssue) => void } {
    const [show, setShow] = useState<IShowRequest | undefined>(undefined);
    const showCounter = useRef(0);

    const onShow = (issue: IValidationIssue): void => {
        const target = issue.target;
        const key = target?.index === undefined ? undefined : keys[target.index];
        if (target === undefined || key === undefined) {
            return;
        }
        select(key);
        showCounter.current += 1;
        setShow({ id: showCounter.current, target });
    };
    useEffect(() => {
        if (show === undefined || editorCard.current === null) {
            return undefined;
        }
        return focusField(editorCard.current, show.target, () =>
            setShow(current => (current === show ? undefined : current)),
        );
    }, [show, editorCard]);

    return { show, onShow };
}
