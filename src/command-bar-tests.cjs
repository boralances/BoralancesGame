// Render the actual React palette for every map and exercise.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const tsx = require('typescript');
eval(fs.readFileSync(__dirname+'/project-tests.cjs','utf8').split('const {functionLabs}')[0]);
require.extensions['.tsx'] = (m, file) => m._compile(tsx.transpileModule(fs.readFileSync(file,'utf8'), {
  compilerOptions: { module: tsx.ModuleKind.CommonJS, target: tsx.ScriptTarget.ES2022, jsx: tsx.JsxEmit.ReactJSX }
}).outputText, file);
const { LevelCommandBar } = require('./components/world3d/LevelCommandBar');
const { exerciseLevel } = require('./engines/world3d/exercises');
const { getWorld3DLevel } = require('./data/world3dLevels');
const { routePlan } = require('./data/lessons/coachSteps');
for (let n=1; n<=2000; n++) {
  const base = getWorld3DLevel(n);
  for (const i of [0,1,2]) {
    const plan = routePlan(exerciseLevel(base,i),i);
    const html = renderToStaticMarkup(React.createElement(LevelCommandBar, {
      plan, actions:plan.slice(0,3), onAdd() {}, onRepeat() {}
    }));
    const actual = Array.from(html.matchAll(/data-guide="cmd-([^"]+)"/g), m=>m[1]);
    assert.deepEqual(actual.sort(), [...new Set(plan)].sort(), 'Palette for '+n+'/'+i);
    if (i===2) assert(!actual.includes('move') && actual.includes('survey'));
  }
}
console.log('Command buttons match all 6000 routes.');
