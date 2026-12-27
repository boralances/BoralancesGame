/** Lets plain Node load the app's TypeScript and "@/" imports. Required by every suite that is run on its own. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');

const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, ...args) {
  return resolve.call(this, name.startsWith('@/') ? path.join(__dirname, name.slice(2)) : name, ...args);
};
const options = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true };
for (const extension of ['.ts', '.tsx'])
  require.extensions[extension] = (module, file) =>
    module._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: options, fileName: file }).outputText, file);

/** Runs a suite and reports it through the exit code. */
exports.run = async (suite) => {
  try {
    await suite();
    process.exit(0);
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};
