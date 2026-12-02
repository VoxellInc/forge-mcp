#!/usr/bin/env node
// Bin entrypoint kept separate from index.ts so main() runs unconditionally even when
// invoked through a symlinked npx or node_modules/.bin shim.
import { main } from "./index.js";

main();
