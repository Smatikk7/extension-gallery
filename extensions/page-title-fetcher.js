// Name: Page Title Fetcher
// ID: pagetitlefetch
// Description: Get the title of a web page from its link. Works best inside NW.js, where websites can't block it.
// License: MPL-2.0

(function (Scratch) {
    "use strict";

    const isUnsandboxed = !!Scratch.extensions.unsandboxed;

    const MAX_REDIRECTS = 5;
    const TIMEOUT_MS = 8000;
    const MAX_BYTES = 1024 * 1024; // stop reading after 1 MB, titles are at the top

    let lastError = "";

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    function toStr(value) {
        return value === undefined || value === null ? "" : String(value);
    }

    function findRequire() {
        const nwAPI = globalThis.nw || (globalThis.window && globalThis.window.nw);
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

    const NAMED_ENTITIES = {
        amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
        ndash: "–", mdash: "—", hellip: "…",
        lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
        copy: "©", reg: "®", trade: "™", bull: "•"
    };

    function decodeEntities(text) {
        return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body) => {
            try {
                if (body[0] === "#") {
                    const code =
                        body[1].toLowerCase() === "x"
                            ? parseInt(body.slice(2), 16)
                            : parseInt(body.slice(1), 10);
                    return String.fromCodePoint(code);
                }
            } catch {
                return whole;
            }
            const named = NAMED_ENTITIES[body.toLowerCase()];
            return named === undefined ? whole : named;
        });
    }

    // Finds <title>...</title> in the html. Falls back to og:title.
    function extractTitle(html) {
        const match = /<title[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
        if (match) {
            return decodeEntities(match[1]).replace(/\s+/g, " ").trim();
        }
        const og =
            /<meta[^>]+property\s*=\s*["']og:title["'][^>]*content\s*=\s*["']([^"']*)["']/i.exec(html) ||
            /<meta[^>]+content\s*=\s*["']([^"']*)["'][^>]*property\s*=\s*["']og:title["']/i.exec(html);
        if (og) {
            return decodeEntities(og[1]).replace(/\s+/g, " ").trim();
        }
        return "";
    }

    function checkUrl(input) {
        let url;
        try {
            url = new URL(input);
        } catch {
            throw new Error("That isn't a valid link!");
        }
        if (url.protocol !== "http:" && url.protocol !== "https:") {
            throw new Error("Only http and https links work!");
        }
        return url;
    }

    // ------------------------------------------------------------------
    // Fetching: node (NW.js) first, normal fetch as a fallback
    // ------------------------------------------------------------------

    function fetchWithNode(nodeRequire, startUrl) {
        const http = nodeRequire("http");
        const https = nodeRequire("https");

        return new Promise((resolve, reject) => {
            const visit = (url, redirectsLeft) => {
                const client = url.protocol === "https:" ? https : http;

                const request = client.get(
                    url,
                    {
                        headers: {
                            // identity = no gzip, so we can read the html directly
                            "Accept-Encoding": "identity",
                            "Accept": "text/html,application/xhtml+xml",
                            "User-Agent": "Mozilla/5.0 (compatible; PageTitleFetcher)"
                        },
                        timeout: TIMEOUT_MS
                    },
                    (response) => {
                        const status = response.statusCode || 0;

                        if (status >= 300 && status < 400 && response.headers.location) {
                            response.resume();
                            if (redirectsLeft <= 0) {
                                reject(new Error("Too many redirects!"));
                                return;
                            }
                            try {
                                visit(checkUrl(new URL(response.headers.location, url).href), redirectsLeft - 1);
                            } catch (error) {
                                reject(error);
                            }
                            return;
                        }

                        if (status < 200 || status >= 300) {
                            response.resume();
                            reject(new Error("The website answered with error " + status + "!"));
                            return;
                        }

                        const chunks = [];
                        let size = 0;
                        let finished = false;

                        const finish = () => {
                            if (finished) return;
                            finished = true;
                            resolve(Buffer.concat(chunks).toString("utf8"));
                        };

                        response.on("data", (chunk) => {
                            chunks.push(chunk);
                            size += chunk.length;
                            // Stop early once the title (or the end of <head>) is in.
                            const soFar = Buffer.concat(chunks).toString("utf8");
                            if (/<\/title\s*>/i.test(soFar) || /<\/head\s*>/i.test(soFar) || size > MAX_BYTES) {
                                response.destroy();
                                finish();
                            }
                        });
                        response.on("end", finish);
                        response.on("close", finish);
                        response.on("error", (error) => {
                            if (!finished) reject(error);
                        });
                    }
                );

                request.on("timeout", () => {
                    request.destroy(new Error("The website took too long to answer!"));
                });
                request.on("error", reject);
            };

            visit(startUrl, MAX_REDIRECTS);
        });
    }

    async function fetchWithBrowser(url) {
        const response = await Scratch.fetch(url.href);
        if (!response.ok) {
            throw new Error("The website answered with error " + response.status + "!");
        }
        return await response.text();
    }

    async function getHtml(url) {
        const nodeRequire = isUnsandboxed ? findRequire() : null;
        if (nodeRequire) {
            return fetchWithNode(nodeRequire, url);
        }
        // Not in NW.js: websites may block this (CORS). Nothing we can do about that.
        try {
            return await fetchWithBrowser(url);
        } catch (error) {
            throw new Error(
                "Couldn't fetch the page. Outside NW.js most websites block this! (" +
                (error && error.message ? error.message : error) + ")"
            );
        }
    }

    // ------------------------------------------------------------------
    // Extension
    // ------------------------------------------------------------------

    class PageTitleFetcher {
        getInfo() {
            return {
                id: "pagetitlefetch",
                name: "Page Title Fetcher",

                color1: "#16a085",
                color2: "#12806b",
                color3: "#0f6a59",

                blocks: [
                    {
                        opcode: "fetchTitle",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "fetch page title of [URL]",
                        arguments: {
                            URL: {
                                type: Scratch.ArgumentType.STRING,
                                defaultValue: "https://example.com"
                            }
                        }
                    },
                    "---",
                    {
                        opcode: "lastSucceeded",
                        blockType: Scratch.BlockType.BOOLEAN,
                        text: "last fetch worked?"
                    },
                    {
                        opcode: "getLastError",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "last fetch error"
                    }
                ]
            };
        }

        async fetchTitle(args) {
            try {
                const url = checkUrl(toStr(args.URL).trim());
                const html = await getHtml(url);
                const title = extractTitle(html);
                if (!title) {
                    throw new Error("That page doesn't have a title!");
                }
                lastError = "";
                return title;
            } catch (error) {
                lastError = error && error.message ? error.message : String(error);
                console.error("[Page Title Fetcher]", error);
                return "";
            }
        }

        lastSucceeded() {
            return lastError === "";
        }

        getLastError() {
            return lastError;
        }
    }

    Scratch.extensions.register(new PageTitleFetcher());
})(Scratch);