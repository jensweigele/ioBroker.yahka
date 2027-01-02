// A selectable entry of the grouped menu, with its description behind an "i".
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { Box, IconButton, MenuItem, Tooltip } from "@mui/material";
import { InfoIcon } from "../icons";
import { EntryText } from "./EntryText";
import type { GroupedMenuItem } from "./GroupedMenu";

/** Space between the row content and the trailing icon ("i", "›"). */
export const TRAILING_GAP = 3;

interface EntryItemProps extends Omit<React.ComponentProps<typeof MenuItem>, "onClick"> {
    item: GroupedMenuItem;
    checked: boolean;
    testIdPrefix: string;
    onPick: () => void;
}

/** One entry of the menu. Its explanation is behind the info icon, which never selects the entry. */
export function EntryItem(props: EntryItemProps): React.JSX.Element {
    const { item, checked, onPick, testIdPrefix, ...rest } = props;
    const [hover, setHover] = useState(false);
    const [pinned, setPinned] = useState(false);
    const open = hover || pinned;
    const button = useRef<HTMLButtonElement | null>(null);
    useEffect(() => {
        if (!open) {
            return undefined;
        }
        const close = (): void => {
            setHover(false);
            setPinned(false);
        };
        const onKey = (event: KeyboardEvent): void => {
            if (event.key === "Escape") {
                // closes the description only; the menu stays open
                event.stopPropagation();
                close();
            }
        };
        const onDown = (event: MouseEvent | TouchEvent): void => {
            if (!button.current?.contains(event.target as Node)) {
                close();
            }
        };
        document.addEventListener("keydown", onKey, true);
        document.addEventListener("mousedown", onDown, true);
        document.addEventListener("touchstart", onDown, true);
        return () => {
            document.removeEventListener("keydown", onKey, true);
            document.removeEventListener("mousedown", onDown, true);
            document.removeEventListener("touchstart", onDown, true);
        };
    }, [open]);
    return (
        <MenuItem
            {...rest}
            role="menuitemradio"
            aria-checked={checked}
            aria-description={item.help}
            selected={checked}
            onClick={onPick}
            sx={{ whiteSpace: "normal", alignItems: "center", columnGap: TRAILING_GAP }}
        >
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <EntryText
                    item={item}
                    testIdPrefix={testIdPrefix}
                />
            </Box>
            {item.help ? (
                <Tooltip
                    title={item.help}
                    placement="right"
                    arrow
                    open={open}
                    slotProps={{ popper: { sx: { maxWidth: 320 } } }}
                >
                    <IconButton
                        size="small"
                        tabIndex={-1}
                        aria-hidden
                        ref={button}
                        data-yahka-info=""
                        data-testid={`${testIdPrefix}-info-${item.id || "none"}`}
                        sx={{ color: "text.secondary", p: 0.5, flexShrink: 0 }}
                        onMouseEnter={() => setHover(true)}
                        onMouseLeave={() => setHover(false)}
                        onMouseDown={event => event.stopPropagation()}
                        onClick={event => {
                            // never picks the row
                            event.stopPropagation();
                            event.preventDefault();
                            setPinned(value => !value);
                        }}
                    >
                        <InfoIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            ) : null}
        </MenuItem>
    );
}
