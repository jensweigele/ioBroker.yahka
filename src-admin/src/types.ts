import type { Connection, IobTheme } from "@iobroker/gui-components";

/** Props of the tabs and fields of the settings page. */
export interface CustomItemProps {
    /** the whole `native` object of the instance */
    data: Record<string, any>;

    /** the `native` as loaded or last saved */
    originalData?: Record<string, any>;

    /** attribute of the part, possibly dotted (`bridge.devices`) */
    attr: string;

    /** REPLACES `data`: always pass the FULL native object (see `writeAttr`), never a part of it. */
    onChange: (data: Record<string, unknown>) => void;

    /** `onError(attr, text)` blocks saving until `onError(attr)` clears it */
    onError?: (attr: string, error?: string) => void;
    instance?: number;
    adapterName?: string;
    themeType?: string;
    theme?: IobTheme;
    socket?: Connection;
}

/** Reads a value by its path, for example `bridge.devices`. */
export function getByPath(data: Record<string, any> | undefined | null, attr: string): unknown {
    let cur: any = data;
    for (const part of attr.split(".")) {
        if (cur === null || cur === undefined || typeof cur !== "object") {
            return undefined;
        }
        cur = cur[part];
    }
    return cur;
}
