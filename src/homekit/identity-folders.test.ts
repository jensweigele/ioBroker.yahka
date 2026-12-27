import { expect } from "chai";
import * as sinon from "sinon";
import debug from "debug";
import {
    applyItemPatches,
    buildFolderTree,
    dissolveFolder,
    migrateNative,
    moveFolder,
    moveItem,
    renameFolder,
    validateNative,
} from "../shared/config";
import type { IFolderInput, IFolderNode, IItemPatch } from "../shared/config";
import {
    THomeKitBridge,
    THomeKitIPCamera,
    createFakeFactory,
    createFakeLogger,
    expectGolden,
    loadFixture,
    snapshotPublished,
    stubHap,
} from "../../test/helpers/helpers";

const FIXTURES = ["b-typical-bridge", "c-camera", "d-legacy-edge"];
const strip = (item: any) => {
    const { groupString: _g, treeOrder: _t, ...rest } = item ?? {};
    return rest;
};

function mulberry32(seed: number) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function allFolders(node: IFolderNode, out: IFolderNode[] = []): IFolderNode[] {
    for (const f of node.folders) {
        out.push(f);
        allFolders(f, out);
    }
    return out;
}

describe("identity: folder moves, folder drags, reorders and renames never change an identity", () => {
    let sandbox: sinon.SinonSandbox;
    let originalDebugLog: any;
    beforeEach(() => {
        sandbox = sinon.createSandbox();
        originalDebugLog = (debug as any).log;
    });
    afterEach(() => {
        sandbox.restore();
        (debug as any).log = originalDebugLog;
    });

    function build(config: any) {
        sandbox.restore();
        sandbox = sinon.createSandbox();
        const hap = stubHap(sandbox);
        const logger = createFakeLogger();
        const factory = createFakeFactory();
        new THomeKitBridge(config.bridge, factory, logger);
        for (const cam of config.cameras ?? []) {
            new THomeKitIPCamera(cam, factory, logger);
        }
        return {
            published: hap.published.map(snapshotPublished),
            warnings: logger.messages.warn,
            errors: logger.messages.error,
        };
    }

    const inputs = (arr: any[]): IFolderInput[] => arr.map((item, i) => ({ key: String(i), item }));
    const apply = (arr: any[], patches: IItemPatch[]): any[] => applyItemPatches(inputs(arr), patches).map(x => x.item);

    for (const name of FIXTURES) {
        it(`${name}: 40 random operations (item and folder moves, renames, dissolves) keep golden identity, array order and all other fields`, () => {
            const original = loadFixture(name, "v1.expected");
            const config = loadFixture(name, "v1.expected");
            const random = mulberry32(name.length * 7919 + 11);
            const names = ["EG", "og", "Küche", "Bad", "Keller", "x y", "Z10", "Z2"];
            const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)];
            let written = 0;

            for (let step = 0; step < 40; step++) {
                const list: any[] = random() < 0.7 || !config.cameras?.length ? config.bridge.devices : config.cameras;
                if (list.length === 0) {
                    continue;
                }
                const tree = buildFolderTree(inputs(list));
                const folders = allFolders(tree);
                const op = random();
                let patches: IItemPatch[];
                if (op < 0.5) {
                    const key = String(Math.floor(random() * list.length));
                    const target =
                        random() < 0.4 || folders.length === 0
                            ? [pick(names), ...(random() < 0.4 ? [pick(names)] : [])]
                            : pick(folders).path;
                    const peers = list.map((_x, i) => String(i)).filter(k => k !== key);
                    patches = moveItem(
                        inputs(list),
                        key,
                        random() < 0.1 ? [] : target,
                        random() < 0.7 ? pick(peers) : undefined,
                    );
                } else if (op < 0.7 && folders.length > 0) {
                    patches = renameFolder(inputs(list), pick(folders).path, pick(names));
                } else if (op < 0.85 && folders.length > 0) {
                    const r = random();
                    const target = r < 0.3 ? [] : r < 0.65 ? pick(folders).path : [pick(names)];
                    patches = moveFolder(inputs(list), pick(folders).path, target);
                } else if (folders.length > 0) {
                    patches = dissolveFolder(inputs(list), pick(folders).path);
                } else {
                    patches = [];
                }
                // only the two display fields may ever be written
                for (const p of patches) {
                    expect(Object.keys(p.patch).every(k => k === "groupString" || k === "treeOrder")).to.equal(true);
                }
                written += patches.length;
                const next = apply(list, patches);
                list.splice(0, list.length, ...next);

                const sameList = (a: any[], b: any[]) => expect(a.map(strip)).to.deep.equal(b.map(strip));
                sameList(config.bridge.devices, original.bridge.devices);
                sameList(config.cameras ?? [], original.cameras ?? []);
                if (step % 5 === 4) {
                    expectGolden(name, build(config));
                }
            }
            expectGolden(name, build(config));
            expect(written, "the random run must actually write patches").to.be.greaterThan(3);
            // the passive display fields do not make the config invalid
            expect(
                validateNative(config).filter((i: any) => /treeOrder|groupString/.test(JSON.stringify(i))),
            ).to.deep.equal([]);
        });
    }

    describe("old configs without treeOrder load unchanged", () => {
        for (const name of FIXTURES) {
            it(`${name}: migrate(v1.expected) is the very same object; reading the tree writes nothing`, () => {
                const v1 = loadFixture(name, "v1.expected");
                const copy = JSON.parse(JSON.stringify(v1));
                const out = migrateNative(v1, { isFreshInstall: false });
                expect(out.changed).to.equal(false);
                expect(out.native).to.equal(v1);
                buildFolderTree(inputs(v1.bridge.devices));
                buildFolderTree(inputs(v1.cameras ?? []));
                expect(v1).to.deep.equal(copy);
            });
        }
    });
});
