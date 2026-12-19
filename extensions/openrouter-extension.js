
(async function(Scratch) {
    if (!Scratch.extensions.unsandboxed) {
        alert("This extension needs to be unsandboxed to run!");
        return;
    }

    const state = {
        apikey: null,
        systemPrompt: "You are a helpful assistant.",
        history: [],
        model: "",
        temperature: 1,
        maxTokens: 2048,
        topP: 1,
        effort: "medium",
        jsonMode: false,
        maxHistory: 20,
        latest: "",
        lastError: "",
        lastTokens: 0,
        busy: false,
        lastUserMessage: ""
    };

    async function callOpenRouter(messages) {
        if (!state.apikey) throw new Error("set your API key first");
        if (!state.model) throw new Error("set a model first");

        const body = {
            messages,
            model: state.model,
            temperature: state.temperature,
            max_tokens: state.maxTokens,
            top_p: state.topP,
            stream: false
        };

        if (state.model.includes("gpt-oss")) {
            body.reasoning = { effort: state.effort };
        }

        if (state.jsonMode) {
            body.response_format = { type: "json_object" };
        }

        const response = await fetch(
            "https://openrouter.ai/api/v1/chat/completions",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${state.apikey}`
                },
                body: JSON.stringify(body)
            }
        );

        const data = await response.json();

        if (!response.ok || !data.choices?.[0]?.message) {
            throw new Error(data.error?.message || JSON.stringify(data));
        }

        state.lastTokens = data.usage?.total_tokens ?? 0;
        return data.choices[0].message.content || "";
    }

    function buildMessages(extra) {
        const messages = [];

        if (state.systemPrompt) {
            messages.push({
                role: "system",
                content: state.systemPrompt
            });
        }

        for (const m of state.history) {
            messages.push({
                role: m.role === "model" ? "assistant" : m.role,
                content: m.content || m.parts?.[0]?.text || ""
            });
        }

        if (extra) messages.push(extra);

        return messages;
    }

    function trimHistory() {
        if (state.maxHistory > 0 && state.history.length > state.maxHistory) {
            state.history = state.history.slice(-state.maxHistory);
        }
    }

    class Extension {
        getInfo() {
            return {
                id: "sopenre",
                name: "Smatik's OpenRouter Extension",
                color1: "#202540",

                blocks: [
                    { blockType: "label", text: "Setup" },

                    {
                        opcode: "block_ff159a6d6763cb12",
                        text: "set API key: [KEY]",
                        blockType: "command",
                        arguments: {
                            KEY: { type: "string" }
                        }
                    },

                    {
                        opcode: "setModel",
                        text: "set model to [MODEL]",
                        blockType: "command",
                        arguments: {
                            MODEL: {
                                type: "string",
                                defaultValue: ""
                            }
                        }
                    },

                    {
                        opcode: "block_set_system_prompt",
                        text: "Set OpenRouter System Prompt: [PROMPT]",
                        blockType: "command",
                        arguments: {
                            PROMPT: {
                                type: "string",
                                defaultValue: "You are a helpful assistant."
                            }
                        }
                    },

                    {
                        opcode: "setTemperature",
                        text: "set temperature to [N]",
                        blockType: "command",
                        arguments: {
                            N: { type: "number", defaultValue: 1 }
                        }
                    },

                    {
                        opcode: "setMaxTokens",
                        text: "set max tokens to [N]",
                        blockType: "command",
                        arguments: {
                            N: { type: "number", defaultValue: 2048 }
                        }
                    },

                    {
                        opcode: "setTopP",
                        text: "set top p to [N]",
                        blockType: "command",
                        arguments: {
                            N: { type: "number", defaultValue: 1 }
                        }
                    },

                    {
                        opcode: "setEffort",
                        text: "set reasoning effort to [EFFORT]",
                        blockType: "command",
                        arguments: {
                            EFFORT: {
                                type: "string",
                                menu: "efforts",
                                defaultValue: "medium"
                            }
                        }
                    },

                    {
                        opcode: "setJsonMode",
                        text: "set JSON mode [ONOFF]",
                        blockType: "command",
                        arguments: {
                            ONOFF: {
                                type: "string",
                                menu: "onoff",
                                defaultValue: "off"
                            }
                        }
                    },

                    {
                        opcode: "setMaxHistory",
                        text: "keep last [N] messages in memory (0 = all)",
                        blockType: "command",
                        arguments: {
                            N: { type: "number", defaultValue: 20 }
                        }
                    },

                    { blockType: "label", text: "Chat" },

                    {
                        opcode: "block_5e57cf9d81072d1b",
                        text: "Ask OpenRouter: [PROMPT]",
                        blockType: "reporter",
                        arguments: {
                            PROMPT: { type: "string" }
                        }
                    },

                    {
                        opcode: "askNoMemory",
                        text: "Ask OpenRouter (no memory): [PROMPT]",
                        blockType: "reporter",
                        arguments: {
                            PROMPT: { type: "string" }
                        }
                    },

                    {
                        opcode: "askWithSystem",
                        text: "Ask OpenRouter [PROMPT] with system [SYSTEM] (no memory)",
                        blockType: "reporter",
                        arguments: {
                            PROMPT: { type: "string" },
                            SYSTEM: {
                                type: "string",
                                defaultValue: "Answer in one sentence."
                            }
                        }
                    },

                    {
                        opcode: "retry",
                        text: "retry last question",
                        blockType: "reporter"
                    },

                    { blockType: "label", text: "Memory" },

                    {
                        opcode: "addMessage",
                        text: "add [ROLE] message [TEXT] to memory",
                        blockType: "command",
                        arguments: {
                            ROLE: {
                                type: "string",
                                menu: "roles",
                                defaultValue: "user"
                            },
                            TEXT: {
                                type: "string",
                                defaultValue: "hello"
                            }
                        }
                    },

                    {
                        opcode: "removeLast",
                        text: "remove last message from memory",
                        blockType: "command"
                    },

                    {
                        opcode: "block_clear_memory",
                        text: "Clear OpenRouter Memory",
                        blockType: "command"
                    },

                    {
                        opcode: "messageCount",
                        text: "memory message count",
                        blockType: "reporter"
                    },

                    {
                        opcode: "historyJson",
                        text: "memory as JSON",
                        blockType: "reporter"
                    },

                    {
                        opcode: "loadHistory",
                        text: "load memory from JSON [JSON]",
                        blockType: "command",
                        arguments: {
                            JSON: {
                                type: "string",
                                defaultValue: "[]"
                            }
                        }
                    },

                    { blockType: "label", text: "Info" },

                    {
                        opcode: "block_788944bdafad134b",
                        text: "latest response",
                        blockType: "reporter"
                    },

                    {
                        opcode: "lastError",
                        text: "last error",
                        blockType: "reporter"
                    },

                    {
                        opcode: "lastTokens",
                        text: "tokens used (last request)",
                        blockType: "reporter"
                    },

                    {
                        opcode: "isBusy",
                        text: "is OpenRouter thinking?",
                        blockType: "Boolean"
                    },

                    {
                        opcode: "block_4acfbd4167f0698d",
                        text: "API key",
                        blockType: "reporter"
                    },

                    {
                        opcode: "currentModel",
                        text: "current model",
                        blockType: "reporter"
                    }
                ],

                menus: {
                    models: {
                        acceptReporters: true,
                        items: []
                    },

                    efforts: {
                        acceptReporters: false,
                        items: ["low", "medium", "high"]
                    },

                    onoff: {
                        acceptReporters: false,
                        items: ["on", "off"]
                    },

                    roles: {
                        acceptReporters: false,
                        items: ["user", "assistant", "system"]
                    }
                }
            };
        }

        // ---- setup ----

        async block_ff159a6d6763cb12(args) {
            state.apikey = args.KEY;
        }

        async setModel(args) {
            state.model = String(args.MODEL);
        }

        async block_set_system_prompt(args) {
            state.systemPrompt = args.PROMPT;
            state.history = [];
        }

        setTemperature(args) {
            state.temperature = Math.min(2, Math.max(0, Number(args.N)));
        }

        setMaxTokens(args) {
            state.maxTokens = Math.max(1, Math.floor(Number(args.N)));
        }

        setTopP(args) {
            state.topP = Math.min(1, Math.max(0, Number(args.N)));
        }

        setEffort(args) {
            state.effort = args.EFFORT;
        }

        setJsonMode(args) {
            state.jsonMode = args.ONOFF === "on";
        }

        setMaxHistory(args) {
            state.maxHistory = Math.max(0, Math.floor(Number(args.N)));
            trimHistory();
        }

        // ---- chat ----

        async block_5e57cf9d81072d1b(args) {
            return this._askWithMemory(String(args.PROMPT));
        }

        async _askWithMemory(text) {
            state.busy = true;
            state.lastUserMessage = text;

            try {
                state.history.push({
                    role: "user",
                    content: text
                });

                trimHistory();

                const reply = await callOpenRouter(buildMessages());

                state.history.push({
                    role: "assistant",
                    content: reply
                });

                trimHistory();

                state.latest = reply;
                state.lastError = "";

                return reply;

            } catch (e) {
                state.history.pop();
                state.lastError = e.message;
                state.latest = "Error: " + e.message;

                console.error("OpenRouter error:", e);

                return state.latest;

            } finally {
                state.busy = false;
            }
        }

        async askNoMemory(args) {
            state.busy = true;

            try {
                const messages = [];

                if (state.systemPrompt) {
                    messages.push({
                        role: "system",
                        content: state.systemPrompt
                    });
                }

                messages.push({
                    role: "user",
                    content: String(args.PROMPT)
                });

                const reply = await callOpenRouter(messages);

                state.latest = reply;
                state.lastError = "";

                return reply;

            } catch (e) {
                state.lastError = e.message;
                state.latest = "Error: " + e.message;

                return state.latest;

            } finally {
                state.busy = false;
            }
        }

        async askWithSystem(args) {
            state.busy = true;

            try {
                const reply = await callOpenRouter([
                    {
                        role: "system",
                        content: String(args.SYSTEM)
                    },
                    {
                        role: "user",
                        content: String(args.PROMPT)
                    }
                ]);

                state.latest = reply;
                state.lastError = "";

                return reply;

            } catch (e) {
                state.lastError = e.message;
                state.latest = "Error: " + e.message;

                return state.latest;

            } finally {
                state.busy = false;
            }
        }

        async retry() {
            if (!state.lastUserMessage) {
                return "Error: nothing to retry";
            }

            if (state.history.at(-1)?.role === "assistant") {
                state.history.pop();
            }

            if (state.history.at(-1)?.role === "user") {
                state.history.pop();
            }

            return this._askWithMemory(state.lastUserMessage);
        }

        // ---- memory ----

        addMessage(args) {
            state.history.push({
                role: args.ROLE,
                content: String(args.TEXT)
            });

            trimHistory();
        }

        removeLast() {
            state.history.pop();
        }

        async block_clear_memory() {
            state.history = [];
            console.log("OpenRouter conversation memory cleared");
        }

        messageCount() {
            return state.history.length;
        }

        historyJson() {
            return JSON.stringify(state.history);
        }

        loadHistory(args) {
            try {
                const parsed = JSON.parse(args.JSON);

                if (Array.isArray(parsed)) {
                    state.history = parsed.filter(
                        m => m && m.role && (m.content ?? m.parts)
                    );

                    trimHistory();
                }

            } catch (e) {
                state.lastError = "Bad JSON: " + e.message;
            }
        }

        // ---- info ----

        async block_788944bdafad134b() {
            return state.latest;
        }

        lastError() {
            return state.lastError;
        }

        lastTokens() {
            return state.lastTokens;
        }

        isBusy() {
            return state.busy;
        }

        async block_4acfbd4167f0698d() {
            return state.apikey ?? "";
        }

        currentModel() {
            return state.model;
        }
    }

    Scratch.extensions.register(new Extension());

})(Scratch);
