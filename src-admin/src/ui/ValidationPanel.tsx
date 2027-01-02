import type React from "react";
import { Alert, AlertTitle, Box, Button } from "@mui/material";
import type { IValidationIssue } from "@yahka/shared-config";
import { t } from "../i18n";
import { alertSx } from "./contrast";
import { issueMessage, issueTitle } from "../lib/validation";

export interface ValidationPanelProps {
    issues: readonly IValidationIssue[];

    /** the config the issues come from: names that are not unique get their folder */
    native?: Record<string, any>;

    /** the list this panel's editor owns; targets in it get a "Show" link, other targets name their tab */
    list?: "devices" | "cameras";
    onShow?: (issue: IValidationIssue) => void;
}

/** Lists the problems of the config, with a button that jumps to the field. */
export function ValidationPanel(props: ValidationPanelProps): React.JSX.Element | null {
    const { issues, list, onShow } = props;
    if (issues.length === 0) {
        return null;
    }
    return (
        <Box
            sx={{ mb: 2, display: "flex", flexDirection: "column", gap: 1 }}
            data-testid="yahka-validation"
        >
            {issues.map((issue, index) => {
                const target = issue.target;
                const own =
                    Boolean(onShow) && target !== undefined && target.list === list && target.index !== undefined;
                return (
                    <Alert
                        key={`${issue.code}-${issue.path}-${index}`}
                        severity={issue.severity === "error" ? "error" : issue.severity === "warn" ? "warning" : "info"}
                        sx={alertSx(issue.severity === "warn" ? "warning" : "info")}
                        data-severity={issue.severity}
                        data-code={issue.code}
                        action={
                            own ? (
                                <Button
                                    color="inherit"
                                    size="small"
                                    aria-label={`${t("yahka.validation.show")}: ${issueTitle(issue)}`}
                                    data-testid="yahka-validation-show"
                                    onClick={() => onShow?.(issue)}
                                >
                                    {t("yahka.validation.show")}
                                </Button>
                            ) : undefined
                        }
                    >
                        <AlertTitle>{issueTitle(issue)}</AlertTitle>
                        {issueMessage(issue, props.native)}
                        {target !== undefined && !own && target.list !== list ? (
                            <Box
                                component="span"
                                sx={{ display: "block", mt: 0.5, fontStyle: "italic" }}
                                data-testid="yahka-validation-other-tab"
                            >
                                {t(`yahka.validation.otherTab.${target.list}`)}
                            </Box>
                        ) : null}
                        <Box
                            component="span"
                            sx={{ ml: 1, fontFamily: "monospace", fontSize: "0.8em" }}
                        >
                            {issue.path}
                        </Box>
                    </Alert>
                );
            })}
            {issues.some(issue => issue.severity === "error") ? (
                <Alert
                    severity="error"
                    variant="outlined"
                >
                    {t("yahka.validation.blocked")}
                </Alert>
            ) : null}
        </Box>
    );
}
