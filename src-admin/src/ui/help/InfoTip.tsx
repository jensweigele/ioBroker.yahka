import type React from "react";
import { useState } from "react";
import { IconButton, Tooltip } from "@mui/material";
import { t } from "../../i18n";
import { InfoIcon } from "../icons";
import { InfoDialog } from "./InfoDialog";

export interface InfoTipProps {
    /** short text of the tooltip (shown on hover and keyboard focus, announced as the description) */
    text: string;

    /** with `details`, a click opens a dialog with this title */
    title?: string;

    /** the long text; without it the icon only carries the tooltip */
    details?: React.ReactNode;

    /** `data-testid` of the button */
    testId?: string;
}

/** Info icon with a tooltip. With `details`, a click opens a longer explanation. */
export function InfoTip(props: InfoTipProps): React.JSX.Element {
    const { text, title, details, testId } = props;
    const [open, setOpen] = useState(false);
    return (
        <>
            <Tooltip
                title={text}
                describeChild
                arrow
            >
                <IconButton
                    size="small"
                    aria-label={title ? `${t("yahka.help.info")}: ${title}` : t("yahka.help.info")}
                    data-testid={testId}
                    sx={{ color: "text.secondary", p: 0.5 }}
                    onClick={event => {
                        // usable inside accordion headers and labels without toggling them
                        event.stopPropagation();
                        event.preventDefault();
                        if (details) {
                            setOpen(true);
                        }
                    }}
                    onFocus={event => event.stopPropagation()}
                >
                    <InfoIcon fontSize="small" />
                </IconButton>
            </Tooltip>
            {details ? (
                <InfoDialog
                    open={open}
                    title={title ?? text}
                    onClose={() => setOpen(false)}
                >
                    {details}
                </InfoDialog>
            ) : null}
        </>
    );
}
