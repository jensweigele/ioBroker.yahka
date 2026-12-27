// Everything that changes or relies on the behaviour of GenericApp (@iobroker/gui-components, pinned to the exact
// version in package.json). genericAppOverrides.test.tsx runs these against the real class of the installed library.
import type React from "react";
import {
    GenericApp,
    I18n,
    SaveCloseButtons,
    type GenericAppProps,
    type GenericAppSettings,
} from "@iobroker/gui-components";
import { getByPath } from "../types";
import { equal, merge } from "./merge";
import { writeAttr } from "./native";

export type Native = Record<string, any>;

/** Unsaved changes that survive a reload of the page. They are kept on the iframe element of admin. */
interface IDraft {
    instanceId: string;

    /** unsaved changes and the native they were made on */
    base: string;
    native: string;
}
type DraftFrame = Element & { yahkaDraft?: IDraft };

const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Adapts ioBroker's `GenericApp` where it would lose data or not refresh, for example when the config changes while the
 * page is open.
 */
export class YahkaGenericApp extends GenericApp {
    /** the native and the dictionaries are there: the page can be shown */
    protected ready = false;

    /** the native as loaded or last saved: what "changed" is measured against */
    protected loadedNative: Native = {};
    private dirty = false;
    private readonly errors = new Map<string, string>();

    constructor(props: GenericAppProps, settings: GenericAppSettings) {
        super(props, settings);
        // Override: GenericApp switches the language when the system setting changes, but does not render again.
        const changed = this.onSystemConfigChanged;
        this.onSystemConfigChanged = (id, obj) => {
            const before = I18n.getLanguage();
            changed(id, obj);
            if (I18n.getLanguage() !== before) {
                this.forceUpdate();
            }
        };
    }

    /** Keeps unsaved changes when the user switches the theme, because admin then loads the page again. */
    onConnectionReady(): void {
        this.loadedNative = copy(this.state.native);
        this.restoreDraft();
        window.addEventListener("pagehide", this.keepDraft);
        this.ready = true;
        this.forceUpdate();
    }

    componentWillUnmount(): void {
        window.removeEventListener("pagehide", this.keepDraft);
        super.componentWillUnmount();
    }

    private restoreDraft(): void {
        const frame: DraftFrame | null = window.frameElement;
        const draft = frame?.yahkaDraft;
        if (frame) {
            delete frame.yahkaDraft;
        }
        if (draft?.instanceId !== this.instanceId) {
            return;
        }
        // changes made on another native than the stored one would undo what happened in between: they are dropped
        if (draft.base === JSON.stringify(this.state.native)) {
            this.writeNative(JSON.parse(draft.native) as Native);
        }
    }

    private readonly keepDraft = (): void => {
        const frame: DraftFrame | null = window.frameElement;
        if (frame && this.dirty) {
            frame.yahkaDraft = {
                instanceId: this.instanceId,
                base: JSON.stringify(this.loadedNative),
                native: JSON.stringify(this.state.native),
            };
        }
    };

    /**
     * Takes over a change of the user. Unlike GenericApp, it does not copy the whole config, which would draw every
     * card again.
     */
    protected readonly writeNative = (native: Native): void => {
        this.markChanged(native);
        this.setState({ native });
    };

    /**
     * Blocks saving while a field has an error; `reportError(attr)` clears it. Does not use `setConfigurationError`,
     * which can lose the second of two errors.
     */
    protected readonly reportError = (attr: string, error?: string): void => {
        if (error === undefined) {
            this.errors.delete(attr);
        } else {
            this.errors.set(attr, error);
        }
        this.setState({ isConfigurationError: [...this.errors.values()].join("\n") });
    };

    /** Tells admin and the save buttons whether there is something to save. */
    private markChanged(native: Native): void {
        const dirty = !equal(native, this.loadedNative);
        if (dirty !== this.dirty) {
            this.dirty = dirty;
            window.parent.postMessage(dirty ? "change" : "nochange", "*");
        }
        globalThis.changed = dirty;
        this.setState({ changed: dirty });
    }

    /**
     * Saves only what the user changed, so that changes made elsewhere in the meantime are not lost, and shows when
     * saving fails.
     */
    onSave(isClose?: boolean): void {
        void this.store().then(
            stored => {
                if (stored && isClose) {
                    GenericApp.onClose();
                }
            },
            (error: unknown) => this.showError(`${I18n.t("Cannot save the settings")}: ${String(error)}`),
        );
    }

    /** false when nothing was written, because it would overwrite changes made elsewhere */
    private async store(): Promise<boolean> {
        const sent = this.state.native as Native;
        const obj = await this.socket.getObject(this.instanceId);
        if (!obj) {
            throw new Error(`${this.instanceId} not found`);
        }
        const { value, conflicts } = merge(this.loadedNative, sent, obj.native as Native);
        if (conflicts.length) {
            this.showError(
                `${I18n.t("Cannot save the settings")}: ${I18n.t("Devices or cameras were changed elsewhere in the meantime, so nothing was saved. Close the settings and open them again; your changes here will be lost.")}`,
            );
            return false;
        }
        obj.native = copy(value);
        await this.socket.setObject(this.instanceId, obj);

        const stored = copy(obj.native as Native);
        // show what is stored now, but keep what was edited while saving
        const shown = merge(sent, this.state.native as Native, stored);
        // the page has not seen what is stored in such a list, so the next save still has to refuse it
        this.loadedNative = shown.conflicts.reduce(
            (loaded, path) => writeAttr(loaded, path, getByPath(sent, path)),
            stored,
        );
        this.writeNative(shown.value);
        return true;
    }

    /** Asks only once before closing with unsaved changes; GenericApp and admin would both ask. */
    renderSaveCloseButtons(): React.JSX.Element {
        const { theme, width, changed, isConfigurationError } = this.state;
        return (
            <SaveCloseButtons
                theme={theme}
                newReact={this.newReact}
                noTextOnButtons={width === "xs" || width === "sm" || width === "md"}
                changed={changed}
                error={!!isConfigurationError}
                onSave={isClose => this.onSave(isClose)}
                onClose={() => GenericApp.onClose()}
            />
        );
    }
}
