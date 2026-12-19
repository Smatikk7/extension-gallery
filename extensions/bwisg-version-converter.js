
(function (Scratch) {
    "use strict";

    class BWISGVersionConverter {
        getInfo() {
            return {
                id: "bwisgversionconverter",
                name: "BWISG Version Converter",
                color1: "#22b14c",
                color2: "#198c3b",
                color3: "#126b2d",
                blocks: [
                    {
                        opcode: "convertToBWISG",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "convert internal version [VERSION] to BWISG version",
                        arguments: {
                            VERSION: {
                                type: Scratch.ArgumentType.STRING,
                                defaultValue: "1.64.0"
                            }
                        }
                    },
                    {
                        opcode: "convertToInternal",
                        blockType: Scratch.BlockType.REPORTER,
                        text: "convert BWISG version [VERSION] to internal version",
                        arguments: {
                            VERSION: {
                                type: Scratch.ArgumentType.STRING,
                                defaultValue: "V7.4"
                            }
                        }
                    }
                ]
            };
        }

        convertToBWISG(args) {
            const match = String(args.VERSION).trim()
                .match(/^v?(\d+)\.(\d+)(?:\.(\d+))?$/i);

            if (!match) return "Invalid version";

            const major = Number(match[1]);
            const minor = Number(match[2]);

            if (!Number.isSafeInteger(major) ||
                !Number.isSafeInteger(minor)) {
                return "Invalid version";
            }

            return `V${major + Math.floor(minor / 10)}.${minor % 10}`;
        }

        convertToInternal(args) {
            const match = String(args.VERSION).trim()
                .match(/^v?(\d+)\.(\d+)$/i);

            if (!match) return "Invalid version";

            const major = Number(match[1]);
            const minor = Number(match[2]);

            if (!Number.isSafeInteger(major) ||
                !Number.isSafeInteger(minor) ||
                major < 1 || minor < 0 || minor > 9) {
                return "Invalid version";
            }

            const internalMinor = (major - 1) * 10 + minor;

            return `1.${internalMinor}.0`;
        }
    }

    Scratch.extensions.register(new BWISGVersionConverter());
})(Scratch);
