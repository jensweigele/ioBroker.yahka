import { useState } from "react";

/**
 * Keeps the page fast: a closed card is not drawn until it is opened for the first time, and keeps its content
 * afterwards.
 */
export function useOpenedOnce(open: boolean): boolean {
    const [opened, setOpened] = useState(open);
    if (open && !opened) {
        setOpened(true);
    }
    return opened || open;
}
