(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('This extension must run unsandboxed!');
  }

  class ChangeDetector {
    constructor() {
      // Tracks the frame count so we know when a block is newly executed
      this.currentFrame = 0;
      this.watchers = new Map();

      if (Scratch.vm && Scratch.vm.runtime) {
        Scratch.vm.runtime.on('BEFORE_EXECUTE', () => {
          this.currentFrame++;
        });
      }
    }

    getInfo() {
      return {
        id: 'changedetector',
        name: 'Change Detector',
        color1: '#ff6680',
        color2: '#e64c66',
        color3: '#cc334d',
        blocks: [
          {
            opcode: 'hasChanged',
            blockType: Scratch.BlockType.BOOLEAN,
            text: '[VALUE] has changed?',
            arguments: {
              VALUE: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: 'apple'
              }
            }
          },
          {
            opcode: 'waitForVar',
            blockType: Scratch.BlockType.COMMAND,
            text: 'wait until variable [VAR] changes',
            arguments: {
              VAR: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: 'my variable'
              }
            }
          },
          {
            opcode: 'resetDetector',
            blockType: Scratch.BlockType.COMMAND,
            text: 'reset change detector',
          }
        ]
      };
    }

    // Hexagonal block: place inside "wait until < >"
    hasChanged(args, util) {
      const val = String(args.VALUE);
      // Generate a unique ID per block instance & target
      const blockId = (util && util.thread && util.thread.peekStack) 
        ? util.thread.peekStack() 
        : 'default';
      const targetId = util.target ? util.target.id : 'stage';
      const key = `${targetId}_${blockId}`;

      const watcher = this.watchers.get(key);

      // If more than 2 frames passed since this block was checked,
      // it means this is a FRESH "wait until" encounter!
      if (!watcher || (this.currentFrame - watcher.lastFrame > 2)) {
        this.watchers.set(key, {
          initialValue: val,
          lastFrame: this.currentFrame
        });
        return false; // Just started waiting, so it hasn't changed yet
      }

      // Update the frame stamp
      watcher.lastFrame = this.currentFrame;

      // Has the value changed compared to when we started waiting?
      if (val !== watcher.initialValue) {
        // Update to the new value so it doesn't trigger infinitely
        watcher.initialValue = val;
        return true; // IT CHANGED! 🎉
      }

      return false; // Still waiting...
    }

    // Direct command block for variables
    waitForVar(args, util) {
      const varName = args.VAR;
      const variable = util.target.lookupVariableByNameAndType(varName, '');

      if (!variable) return; // Variable doesn't exist, don't freeze

      // First tick of the block
      if (typeof util.stackFrame.initialValue === 'undefined') {
        util.stackFrame.initialValue = variable.value;
        util.yield();
        return;
      }

      // Check if it's still the old value
      if (variable.value === util.stackFrame.initialValue) {
        util.yield(); // Pause and check again next tick
      }
      // Once it's different, the block naturally finishes and moves on!
    }

    resetDetector() {
      this.watchers.clear();
    }
  }

  Scratch.extensions.register(new ChangeDetector());
})(Scratch);