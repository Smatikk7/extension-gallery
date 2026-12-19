// Name: NW.js Filesystem
// ID: nwjsfilesystem
// Description: Create, read, write, copy, move and delete files and folders when your project runs inside NW.js.
// License: MPL-2.0

(function (Scratch) {
    "use strict";

    const isUnsandboxed = !!Scratch.extensions.unsandboxed;

    let lastError = "";
    let storageMode = "user"; // "user" = NW.js user data folder, "game" = next to the game exe
    let appName = ""; // empty = use the name from package.json, or "ScratchGame"

    // ------------------------------------------------------------------
    // Runtime + paths
    // NW.js is only checked when a block actually runs, so the extension
    // still loads fine in a normal browser (blocks just report an error).
    // ------------------------------------------------------------------

    function toStr(value) {
        return value === undefined || value === null ? "" : String(value);
    }

    function sanitizeName(name) {
        return String(name || "")
            .replace(/[^\w\- .]/g, "_")
            .replace(/^\.+/, "")
            .trim();
    }

    function findNW() {
        const places = [
            () => globalThis.nw,
            () => globalThis.window && globalThis.window.nw,
            () => globalThis.parent && globalThis.parent.nw,
            () => globalThis.top && globalThis.top.nw
        ];
        for (const get of places) {
            try {
                const value = get();
                if (value) return value;
            } catch {}
        }
        return null;
    }

    function findRequire(nwAPI) {
        const places = [
            () => globalThis.require,
            () => globalThis.window && globalThis.window.require,
            () => nwAPI && nwAPI.require,
            () => globalThis.process && globalThis.process.mainModule && globalThis.process.mainModule.require,
            () => globalThis.parent && globalThis.parent.require,
            () => globalThis.top && globalThis.top.require
        ];
        for (const get of places) {
            try {
                const value = get();
                if (typeof value === "function") return value;
            } catch {}
        }
        return null;
    }

    function getRuntime() {
        if (!isUnsandboxed) {
            throw new Error("Extension is running sandboxed, it must be loaded unsandboxed!");
        }

        const nwAPI = findNW();
        if (!nwAPI) {
            throw new Error("NW.js is not available (nw object not found)!");
        }

        const nodeRequire = findRequire(nwAPI);
        if (!nodeRequire) {
            throw new Error("NW.js is not available (node require not found)!");
        }

        return {
            nw: nwAPI,
            fs: nodeRequire("fs"),
            path: nodeRequire("path")
        };
    }

    function getRootPath(r) {
        const manifestName = r.nw.App.manifest && r.nw.App.manifest.name;
        const name = appName || sanitizeName(manifestName) || "ScratchGame";
        const base =
            storageMode === "game"
                ? r.path.dirname((globalThis.process || r.nw.process || process).execPath)
                : r.nw.App.dataPath;
        return r.path.join(base, name);
    }

    function ensureRoot(r) {
        r.fs.mkdirSync(getRootPath(r), { recursive: true });
    }

    // Turns a relative path from the project into a real path, and makes
    // sure it can never escape the data folder.
    function getPath(relativePath, r) {
        const root = getRootPath(r);
        const input = String(relativePath || "");

        if (r.path.isAbsolute(input)) {
            throw new Error("Absolute paths are not allowed!");
        }

        const resolved = r.path.resolve(root, input);
        const rel = r.path.relative(root, resolved);

        if (rel.startsWith("..") || r.path.isAbsolute(rel)) {
            throw new Error("Path is outside the data folder!");
        }

        // Reject symbolic links in any part of the path that already exists.
        let current = root;
        for (const part of rel.split(r.path.sep)) {
            if (!part) continue;
            current = r.path.join(current, part);
            if (r.fs.existsSync(current)) {
                if (r.fs.lstatSync(current).isSymbolicLink()) {
                    throw new Error("Symbolic links are not allowed!");
                }
            } else {
                break;
            }
        }

        return resolved;
    }

    // Runs a block's work, remembers any error, never crashes the project.
    function run(operation, fallback = "") {
        try {
            const result = operation();
            lastError = "";
            return result;
        } catch (error) {
            lastError = error && error.message ? error.message : String(error);
            console.error("[NW.js Filesystem]", error);
            return fallback;
        }
    }

    // Same idea but for "exists?" checks, which shouldn't count as errors.
    function quiet(operation) {
        try {
            return operation();
        } catch {
            return false;
        }
    }

    function writeText(target, text, append, r) {
        ensureRoot(r);
        r.fs.mkdirSync(r.path.dirname(target), { recursive: true });

        if (r.fs.existsSync(target) && r.fs.statSync(target).isDirectory()) {
            throw new Error("Target is a folder, not a file!");
        }

        if (append) {
            r.fs.appendFileSync(target, text, "utf8");
            return;
        }

        // Write to a temp file first, then swap it in, so a crash mid-save
        // can't leave you with a half-written save file.
        const tmp = target + ".tmp";
        try {
            r.fs.writeFileSync(tmp, text, "utf8");
            r.fs.renameSync(tmp, target);
        } finally {
            if (r.fs.existsSync(tmp)) r.fs.unlinkSync(tmp);
        }
    }

    const MIME_TYPES = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif",
        ".webp": "image/webp",
        ".svg": "image/svg+xml",
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".ogg": "audio/ogg",
        ".json": "application/json",
        ".txt": "text/plain"
    };

    // Turns "data:image/png;base64,...." back into the raw file bytes.
    function decodeDataURI(uri) {
        const match = /^data:([^,]*?),([\s\S]*)$/i.exec(uri.trim());
        if (!match) {
            throw new Error("Not a valid data URI!");
        }
        const isBase64 = /;base64$/i.test(match[1]);
        return isBase64
            ? Buffer.from(match[2], "base64")
            : Buffer.from(decodeURIComponent(match[2]), "utf8");
    }

    const str = (defaultValue, menu) => {
        const arg = {
            type: Scratch.ArgumentType.STRING,
            defaultValue
        };
        if (menu) arg.menu = menu;
        return arg;
    };

    class NWjsFilesystem {
        getInfo() {
            return {
                id: "nwjsfilesystem",
                name: "NW.js Filesystem",

                color1: "#e67e22",
                color2: "#bf6516",
                color3: "#9a5111",

                blocks: [
                    {
                        opcode: "available",
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: "NW.js available?"
                    },

                    "---",

                    {
                        opcode: "setAppName",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "set game folder name to [NAME]",
                        arguments: { NAME: str("MyGame") }
                    },
                    {
                        opcode: "setStorage",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "store files in [LOCATION]",
                        arguments: { LOCATION: str("user", "storage") }
                    },
                    {
                        opcode: "dataFolder",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "data folder path"
                    },
                    {
                        opcode: "openDataFolder",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "open data folder in file explorer"
                    },

                    "---",

                    {
                        opcode: "createFolder",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "create folder [FOLDER]",
                        arguments: { FOLDER: str("saves") }
                    },
                    {
                        opcode: "deleteFolder",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "delete folder [FOLDER]",
                        arguments: { FOLDER: str("saves") }
                    },
                    {
                        opcode: "folderExists",
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: "folder [FOLDER] exists?",
                        arguments: { FOLDER: str("saves") }
                    },
                    {
                        opcode: "listFolder",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "list [TYPE] in folder [FOLDER]",
                        arguments: {
                            TYPE: str("everything", "listType"),
                            FOLDER: str("saves")
                        }
                    },
                    {
                        opcode: "countFolder",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "number of items in folder [FOLDER]",
                        arguments: { FOLDER: str("saves") }
                    },

                    "---",

                    {
                        opcode: "createFile",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "create empty file [FILE]",
                        arguments: { FILE: str("saves/save.json") }
                    },
                    {
                        opcode: "writeFile",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "write [TEXT] to file [FILE] as [FORMAT] (overwrites)",
                        arguments: {
                            TEXT: str("{}"),
                            FILE: str("saves/save.json"),
                            FORMAT: str("text", "readFormat")
                        }
                    },
                    {
                        opcode: "appendFile",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "append [TEXT] to file [FILE]",
                        arguments: {
                            TEXT: str("hello"),
                            FILE: str("saves/log.txt")
                        }
                    },
                    {
                        opcode: "readFile",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "read file [FILE] as [FORMAT]",
                        arguments: {
                            FILE: str("saves/save.json"),
                            FORMAT: str("text", "readFormat")
                        }
                    },
                    {
                        opcode: "deleteFile",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "delete file [FILE]",
                        arguments: { FILE: str("saves/save.json") }
                    },
                    {
                        opcode: "fileExists",
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: "file [FILE] exists?",
                        arguments: { FILE: str("saves/save.json") }
                    },
                    {
                        opcode: "fileSize",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "size of file [FILE] in bytes",
                        arguments: { FILE: str("saves/save.json") }
                    },

                    "---",

                    {
                        opcode: "copyItem",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "copy [FROM] to [TO]",
                        arguments: {
                            FROM: str("saves/save.json"),
                            TO: str("backups/save.json")
                        }
                    },
                    {
                        opcode: "moveItem",
                        blockType: Scratch.BlockType.COMMAND,
                        text: "move / rename [FROM] to [TO]",
                        arguments: {
                            FROM: str("saves/save.json"),
                            TO: str("saves/old.json")
                        }
                    },

                    "---",

                    {
                        opcode: "diagnostics",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "filesystem diagnostics"
                    },
                    {
                        opcode: "lastSucceeded",
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: "last filesystem action worked?"
                    },
                    {
                        opcode: "getLastError",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "last filesystem error"
                    }
                ],

                menus: {
                    storage: {
                        acceptReporters: false,
                        items: [
                            { text: "user data folder", value: "user" },
                            { text: "game folder", value: "game" }
                        ]
                    },
                    readFormat: {
                        acceptReporters: false,
                        items: [
                            { text: "text", value: "text" },
                            { text: "data URI", value: "datauri" }
                        ]
                    },
                    listType: {
                        acceptReporters: false,
                        items: [
                            { text: "everything", value: "everything" },
                            { text: "files", value: "files" },
                            { text: "folders", value: "folders" }
                        ]
                    }
                }
            };
        }

        // ---------------- setup ----------------

        available() {
            try {
                getRuntime();
                return true;
            } catch {
                return false;
            }
        }

        setAppName(args) {
            appName = sanitizeName(toStr(args.NAME));
        }

        setStorage(args) {
            storageMode = toStr(args.LOCATION) === "game" ? "game" : "user";
        }

        dataFolder() {
            return run(() => getRootPath(getRuntime()));
        }

        openDataFolder() {
            run(() => {
                const r = getRuntime();
                ensureRoot(r);
                r.nw.Shell.openItem(getRootPath(r));
            });
        }

        // ---------------- folders ----------------

        createFolder(args) {
            run(() => {
                const r = getRuntime();
                ensureRoot(r);
                r.fs.mkdirSync(getPath(toStr(args.FOLDER), r), {
                    recursive: true
                });
            });
        }

        deleteFolder(args) {
            run(() => {
                const r = getRuntime();
                const target = getPath(toStr(args.FOLDER), r);

                if (target === getRootPath(r)) {
                    throw new Error("Cannot delete the data folder itself!");
                }
                if (!r.fs.statSync(target).isDirectory()) {
                    throw new Error("Not a folder!");
                }

                r.fs.rmSync(target, { recursive: true, force: false });
            });
        }

        folderExists(args) {
            return quiet(() => {
                const r = getRuntime();
                return r.fs
                    .statSync(getPath(toStr(args.FOLDER), r))
                    .isDirectory();
            });
        }

        listFolder(args) {
            return run(() => {
                const r = getRuntime();
                const entries = r.fs.readdirSync(
                    getPath(toStr(args.FOLDER), r),
                    { withFileTypes: true }
                );
                const type = toStr(args.TYPE);

                return entries
                    .filter((e) => {
                        if (type === "files") return e.isFile();
                        if (type === "folders") return e.isDirectory();
                        return true;
                    })
                    .map((e) => e.name)
                    .join("\n");
            });
        }

        countFolder(args) {
            return run(() => {
                const r = getRuntime();
                return r.fs.readdirSync(
                    getPath(toStr(args.FOLDER), r)
                ).length;
            }, 0);
        }

        // ---------------- files ----------------

        createFile(args) {
            run(() => {
                const r = getRuntime();
                const target = getPath(toStr(args.FILE), r);

                // Doesn't touch the file if it's already there.
                if (!r.fs.existsSync(target)) {
                    writeText(target, "", false, r);
                }
            });
        }

        writeFile(args) {
            run(() => {
                const r = getRuntime();
                const target = getPath(toStr(args.FILE), r);

                // Old blocks saved before the FORMAT dropdown existed have
                // none, so anything that isn't "datauri" is written as text.
                const data =
                    toStr(args.FORMAT) === "datauri"
                        ? decodeDataURI(toStr(args.TEXT))
                        : toStr(args.TEXT);

                writeText(target, data, false, r);
            });
        }

        appendFile(args) {
            run(() => {
                const r = getRuntime();
                const target = getPath(toStr(args.FILE), r);
                writeText(target, toStr(args.TEXT), true, r);
            });
        }

        readFile(args) {
            return run(() => {
                const r = getRuntime();
                const target = getPath(toStr(args.FILE), r);

                // Old blocks saved before this dropdown existed have no
                // FORMAT, so anything that isn't "datauri" reads as text.
                if (toStr(args.FORMAT) === "datauri") {
                    const mime =
                        MIME_TYPES[r.path.extname(target).toLowerCase()] ||
                        "application/octet-stream";
                    return (
                        "data:" + mime + ";base64," +
                        r.fs.readFileSync(target).toString("base64")
                    );
                }

                return r.fs.readFileSync(target, "utf8");
            });
        }

        deleteFile(args) {
            run(() => {
                const r = getRuntime();
                const target = getPath(toStr(args.FILE), r);

                if (!r.fs.statSync(target).isFile()) {
                    throw new Error("Not a file!");
                }

                r.fs.unlinkSync(target);
            });
        }

        fileExists(args) {
            return quiet(() => {
                const r = getRuntime();
                return r.fs
                    .statSync(getPath(toStr(args.FILE), r))
                    .isFile();
            });
        }

        fileSize(args) {
            return run(() => {
                const r = getRuntime();
                return r.fs.statSync(
                    getPath(toStr(args.FILE), r)
                ).size;
            }, 0);
        }

        // ---------------- copy / move ----------------

        copyItem(args) {
            run(() => {
                const r = getRuntime();
                ensureRoot(r);
                const from = getPath(toStr(args.FROM), r);
                const to = getPath(toStr(args.TO), r);

                if (!r.fs.existsSync(from)) throw new Error("Source doesn't exist!");
                if (r.fs.existsSync(to)) throw new Error("Destination already exists!");

                r.fs.mkdirSync(r.path.dirname(to), { recursive: true });
                r.fs.cpSync(from, to, { recursive: true });
            });
        }

        moveItem(args) {
            run(() => {
                const r = getRuntime();
                ensureRoot(r);
                const from = getPath(toStr(args.FROM), r);
                const to = getPath(toStr(args.TO), r);

                if (from === getRootPath(r)) {
                    throw new Error("Cannot move the data folder itself!");
                }
                if (!r.fs.existsSync(from)) throw new Error("Source doesn't exist!");
                if (r.fs.existsSync(to)) throw new Error("Destination already exists!");

                r.fs.mkdirSync(r.path.dirname(to), { recursive: true });
                r.fs.renameSync(from, to);
            });
        }

        // ---------------- errors ----------------

        diagnostics() {
            const nwAPI = findNW();
            const parts = [
                "unsandboxed: " + (isUnsandboxed ? "yes" : "NO"),
                "nw object: " + (nwAPI ? "yes" : "NO"),
                "node require: " + (findRequire(nwAPI) ? "yes" : "NO")
            ];
            try {
                const r = getRuntime();
                parts.push("data path: " + r.nw.App.dataPath);
                parts.push("root folder: " + getRootPath(r));
            } catch (error) {
                parts.push("error: " + error.message);
            }
            return parts.join(" | ");
        }

        lastSucceeded() {
            return lastError === "";
        }

        getLastError() {
            return lastError;
        }
    }

    Scratch.extensions.register(new NWjsFilesystem());
})(Scratch);