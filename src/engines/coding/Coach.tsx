import React from 'react';
import type {CodingInitialFile} from './types';

const explanations:[RegExp,string][]=[
 [/^#include/, 'Include the declarations for this header. iostream provides cout and cin.'],
 [/^using namespace/, 'This lets you write cout instead of std::cout.'],
 [/^package main/, 'Go looks for a main function in this package when it runs your program.'],
 [/^(from |import |")/, 'Bring library functions into scope. Call them through the imported name.'],
 [/^(int|func) main\(/,'The program starts here. Put the steps to run inside the braces.'],
 [/^(def |func |function |int \w+\()/,'The name before ( identifies your function. Parameters receive a fresh set of values each time it is called.'],
 [/^return /,'Send a value back to the caller and leave the function. Returning 0 from main tells the system it finished normally.'],
 [/^(if |if\()/,'The comparison produces true or false. Only the matching branch runs.'],
 [/^else/,'This branch runs when the preceding condition was false.'],
 [/^for/,'Repeat the body once per item or index. With an exclusive limit of 3 the indices are 0, 1 and 2.'],
 [/^while/,'Repeat while the test stays true. Update a value inside the loop so it can stop.'],
 [/^(print\(|fmt.Print|console.log|cout |printf)/,'Evaluate the expression, then write its value to the console. Quoted text prints literally.'],
 [/\+=/,'Add the right side to the old value and store the new total.'],
 [/:=| = /,'Evaluate the right side first and store it under the name on the left.'],
 [/^}/,'Close the current block.'],
];
const starters={
 python:'Python groups statements by indentation. Use four spaces inside a function or branch and end its header with a colon.',
 go:'Go starts in package main. Declare a local with := and use every import. A function lists its result type after the parameters.',
 cpp:'C++ requires a type for each variable. End statements with a semicolon. Use cout << value to print and return value to answer a function call.',
 javascript:'JavaScript uses const for fixed bindings and let for values you reassign. Braces group the body of a function or branch.',
 typescript:'Types describe which values a function accepts. In x: number the name is x and the type is number. The runtime executes the JavaScript produced from your code.',
 html:'HTML builds the page. CSS selects elements to style them. JavaScript listens for events and changes the page. Use Preview to try your controls before checking.',
 css:'A selector chooses elements. Inside braces each property changes one part of their appearance.'
};
export default function Coach({file,code}:{file:CodingInitialFile;code:string}){
 const tests=file.runCases;
 const example=file.example||code;
 const sample=tests?.find(t=>t.expected!==0)??tests?.[0];
 return <details className="kc-coach">
  <summary>How it works <span>{file.language} · {tests?'Function lab':file.site!==undefined?'Website':'Full program'}</span></summary>
  <div>
   <p>{starters[file.language]}</p>
   {tests&&<p><b>1 · Define the function</b> Use the signature from the task. Studio calls your function with different inputs and supplies the entry point. Leave out main and printing.</p>}
   {file.guide&&<p><b>{tests?'2 · Reason through the rule':'What to try'}</b> {file.guide}</p>}
   {sample&&<p><b>3 · Trace one call</b> For <code>{sample.label}</code> the return value should be <code>{sample.expected}</code>. Run code to compare all {tests?.length} results.</p>}
   {file.output!==undefined&&<p><b>Target output</b> Print the following text, matching capitalization and line breaks.</p>}
   {file.output!==undefined&&<pre>{file.output}</pre>}
   {example&&<><b>{file.example?'Worked example · different inputs':'Your code · line by line'}</b>
    {example.split('\n').slice(0,50).map((line,i)=>line.trim()&&<div className="kc-line" key={i}><code>{line}</code>
       <span>{explanations.find(([re])=>re.test(line.trim()))?.[1]}</span></div>)}</>}
  </div>
 </details>
}
