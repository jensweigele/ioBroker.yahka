import { fireEvent, screen, within } from "@testing-library/react";
import { entry } from "./harness";

export const folderRow = (id: string): HTMLElement => {
    const found = screen.getAllByTestId("yahka-group").find(el => el.getAttribute("data-group") === id);
    if (!found) {
        throw new Error(`no folder row ${id}`);
    }
    return found;
};

/** Opens the ⋯ menu of an item row and clicks the menu entry. */
export function rowAction(name: string, action: string | RegExp): void {
    fireEvent.click(within(entry(name)).getByRole("button", { name: /^Actions for / }));
    fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: action }));
}

/** Opens the ⋯ menu of a folder row (by its lower-cased path id) and clicks the menu entry. */
export function folderAction(id: string, action: string | RegExp): void {
    const row = folderRow(id);
    fireEvent.click(within(row).getByRole("button", { name: /^Actions for / }));
    fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: action }));
}

/** The names of the visible rows in order: folders as `[name]`, items as their name. */
export const visibleRows = (): string[] =>
    screen
        .getAllByRole("treeitem")
        .map(el =>
            el.getAttribute("data-testid") === "yahka-group"
                ? `[${el.getAttribute("data-group")}]`
                : (el.querySelector("span")?.textContent ?? ""),
        );

/** The drag handle at the far right of a tree row (the only place a drag starts). */
export const grip = (row: HTMLElement): HTMLElement => within(row).getByTestId("yahka-drag-handle");
