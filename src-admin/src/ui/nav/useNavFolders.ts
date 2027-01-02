// What the nav knows about folders beyond the items: which are closed, which are still empty, which one is active.
import { useState } from "react";
import { rebaseIds, rebasePath, sameFolder, startsWithPath, withOpen } from "./navPaths";

export interface INavFolders {
    collapsed: Set<string>;

    /** folders without an item exist only here, until an item is moved in (they vanish on reload) */
    extraFolders: string[][];

    /** the folder of the last row the user clicked, if that was a folder */
    activeFolder: string[] | undefined;
    setActiveFolder: (path: string[] | undefined) => void;
    setCollapsed: React.Dispatch<React.SetStateAction<Set<string>>>;

    /** opens the folder and all above it */
    expand: (path: readonly string[]) => void;
    toggle: (id: string) => void;

    /** keeps an empty folder around */
    keep: (path: string[]) => void;

    /** the folder `from` was renamed or moved to `to`: empty folders, active folder and open/closed state follow it */
    relocate: (from: string[], to: string[]) => void;

    /** the folder was dissolved: what was in it moves up one level */
    drop: (path: string[]) => void;
}

/** Remembers which folders are open, which one is selected, and new ones that are still empty. */
export function useNavFolders(): INavFolders {
    const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
    const [extraFolders, setExtraFolders] = useState<string[][]>([]);
    const [activeFolder, setActiveFolder] = useState<string[] | undefined>(undefined);

    const expand = (path: readonly string[]): void => setCollapsed(previous => withOpen(previous, path));
    const toggle = (id: string): void =>
        setCollapsed(previous => {
            const next = new Set(previous);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    const keep = (path: string[]): void =>
        setExtraFolders(previous => (previous.some(p => sameFolder(p, path)) ? previous : [...previous, path]));
    const relocate = (from: string[], to: string[]): void => {
        setExtraFolders(previous => previous.map(p => rebasePath(p, from, to)));
        if (activeFolder && startsWithPath(activeFolder, from)) {
            setActiveFolder(rebasePath(activeFolder, from, to));
        }
        setCollapsed(previous => rebaseIds(previous, from, to));
    };
    const drop = (path: string[]): void => {
        const parent = path.slice(0, -1);
        setExtraFolders(previous => previous.filter(p => !sameFolder(p, path)).map(p => rebasePath(p, path, parent)));
        if (activeFolder && startsWithPath(activeFolder, path)) {
            setActiveFolder(parent);
        }
    };

    return {
        collapsed,
        extraFolders,
        activeFolder,
        setActiveFolder,
        setCollapsed,
        expand,
        toggle,
        keep,
        relocate,
        drop,
    };
}
