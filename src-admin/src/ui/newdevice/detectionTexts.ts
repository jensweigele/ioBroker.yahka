// What the New device modal says about a detection.
import type { IProposal } from "@yahka/autoconfig";
import { t } from "../../i18n";
import type { IDetection } from "../../lib/detect";
import { noteText } from "./ProposalPreview";

/** Explains why nothing is suggested for the picked object. */
export function nothingReason(proposals: readonly IProposal[], detection: IDetection | undefined): string {
    const reasons = proposals.flatMap(p => p.notes.filter(n => !n.startsWith("unsupported-type:")));
    if (reasons.length > 0) {
        return [...new Set(reasons)].map(noteText).join(" ");
    }
    const types = [...new Set([...(detection?.unsupportedTypes ?? []), ...proposals.flatMap(p => p.detectedTypes)])];
    return types.length > 0 ? t("yahka.newdevice.unsupported", { types: types.join(", ") }) : "";
}

export function problemText(problem: IDetection["problem"]): string | undefined {
    switch (problem) {
        case "no-object":
            return t("yahka.newdevice.notFound");
        case "unsupported-object-type":
            return t("yahka.newdevice.badType");
        case "detector-failed":
            return t("yahka.newdevice.failed");
        default:
            return undefined;
    }
}
