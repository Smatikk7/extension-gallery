// Remove Extension - TurboWarp custom extension
// block: "remove extension [dropdown]"
// if the extension has at least 1 block used in the project, it asks first.
// load: turbowarp.org -> extensions button -> Custom Extension -> File -> pick this -> tick "Run without sandbox"

(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('Remove Extension must run unsandboxed');
  }

  const vm = Scratch.vm;
  const runtime = vm.runtime;
  const SELF_ID = 'removeextension';

  const loadedExtensions = () =>
    (runtime._blockInfo || []).filter((info) => info && info.id !== SELF_ID);

  // find an extension by id or (case-insensitive) display name
  const resolveExtension = (value) => {
    const wanted = String(value).trim().toLowerCase();
    return loadedExtensions().find(
      (info) =>
        String(info.id).toLowerCase() === wanted ||
        String(info.name).toLowerCase() === wanted
    );
  };

  // every real (non-shadow) block in the project belonging to this extension
  const findBlocks = (extId) => {
    const found = [];
    for (const target of runtime.targets) {
      const blocks = target.blocks._blocks;
      for (const id of Object.keys(blocks)) {
        const block = blocks[id];
        if (block && !block.shadow && String(block.opcode).startsWith(extId + '_')) {
          found.push({ target, id });
        }
      }
    }
    return found;
  };

  // pull a block out of its stack/input without taking its neighbors with it, then delete it
  const removeBlock = (target, id) => {
    const container = target.blocks;
    const blocks = container._blocks;
    const block = blocks[id];
    if (!block) return; // already removed as part of another block

    const parent = block.parent ? blocks[block.parent] : null;
    const next = block.next ? blocks[block.next] : null;

    if (next) {
      if (parent && parent.next === id) {
        // stitch the stack back together around the removed block
        parent.next = block.next;
        next.parent = block.parent;
      } else {
        // removed block was a stack head or sat inside an input: next becomes its own script
        next.parent = null;
        next.topLevel = true;
        next.x = block.x || 0;
        next.y = block.y || 0;
      }
    } else if (parent && parent.next === id) {
      parent.next = null;
    }

    if (parent) {
      for (const name of Object.keys(parent.inputs || {})) {
        const input = parent.inputs[name];
        if (input.block === id) {
          // fall back to the shadow (the empty slot) if there is one
          input.block = input.shadow && input.shadow !== id ? input.shadow : null;
        }
      }
    }

    block.next = null;
    container.deleteBlock(id);
  };

  const forgetExtension = (extId) => {
    const em = vm.extensionManager;

    // drop it from the palette
    runtime._blockInfo = (runtime._blockInfo || []).filter((info) => info.id !== extId);

    // drop it from the extension manager's records (so it doesn't get saved with the project)
    if (em) {
      for (const key of Object.keys(em)) {
        const value = em[key];
        try {
          if (value instanceof Map) {
            value.delete(extId);
          } else if (value instanceof Set) {
            value.delete(extId);
          } else if (value && typeof value === 'object' && !Array.isArray(value) && extId in value) {
            delete value[extId];
          }
        } catch (e) {
          // not something we can edit, skip it
        }
      }
    }

    // make the editor rebuild its toolbox + workspace
    try { runtime.emit('BLOCKSINFO_UPDATE'); } catch (e) {}
    try { runtime.emit('TOOLBOX_EXTENSIONS_NEED_UPDATE'); } catch (e) {}
    try { vm.emitWorkspaceUpdate(); } catch (e) {}
  };

  class RemoveExtension {
    getInfo() {
      return {
        id: SELF_ID,
        name: 'Remove Extension',
        color1: '#e63946',
        color2: '#b5232f',
        blocks: [
          {
            opcode: 'removeExtension',
            blockType: Scratch.BlockType.COMMAND,
            text: 'remove extension [EXT]',
            arguments: {
              EXT: { type: Scratch.ArgumentType.STRING, menu: 'extensions' }
            }
          },
          {
            opcode: 'blockCount',
            blockType: Scratch.BlockType.REPORTER,
            text: 'blocks used from extension [EXT]',
            arguments: {
              EXT: { type: Scratch.ArgumentType.STRING, menu: 'extensions' }
            }
          }
        ],
        menus: {
          extensions: {
            acceptReporters: true,
            items: 'getExtensionMenu'
          }
        }
      };
    }

    getExtensionMenu() {
      const items = loadedExtensions().map((info) => ({
        text: String(info.name || info.id),
        value: String(info.id)
      }));
      return items.length ? items : [{ text: '(no extensions)', value: '' }];
    }

    blockCount(args) {
      const info = resolveExtension(args.EXT);
      return info ? findBlocks(info.id).length : 0;
    }

    removeExtension(args) {
      const info = resolveExtension(args.EXT);
      if (!info) return; // nothing by that name, do nothing

      const used = findBlocks(info.id);

      if (used.length > 0) {
        const ok = confirm(
          'u sure u wanna delete this extension??\n\n' +
          '"' + (info.name || info.id) + '" has ' + used.length +
          ' block(s) in your project. they will be deleted too.'
        );
        if (!ok) return;
        for (const { target, id } of used) {
          removeBlock(target, id);
        }
      }

      forgetExtension(info.id);
    }
  }

  Scratch.extensions.register(new RemoveExtension());
})(Scratch);