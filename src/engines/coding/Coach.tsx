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
const Title=({children}:{children:React.ReactNode})=><b className="mr-1.5 font-semibold text-ink">{children}</b>;
/** The page behind the "How it works" tab. */
export default function Coach({file,code}:{file:CodingInitialFile;code:string}){
 const tests=file.runCases;
 const example=file.example||code;
 const sample=tests?.find(t=>t.expected!==0)??tests?.[0];
 return <div className="ui-body max-w-[90ch] space-y-3 p-3">
  <p>{starters[file.language]}</p>
  {tests&&<p><Title>1. Define the function</Title>Use the signature from the task. Studio calls your function with different inputs and supplies the entry point. Leave out main and printing.</p>}
  {file.guide&&<p><Title>{tests?'2. Reason through the rule':'What to try'}</Title>{file.guide}</p>}
  {sample&&<p><Title>3. Trace one call</Title>For <code className="text-ink">{sample.label}</code> the return value should be <code className="text-ink">{sample.expected}</code>. Run code to compare all {tests?.length} results.</p>}
  {file.output!==undefined&&<><p><Title>Target output</Title>Print the following text, matching capitalization and line breaks.</p><pre className="ui-well px-2.5 py-1.5 text-[13px] break-words whitespace-pre-wrap text-ink">{file.output}</pre></>}
  {example&&<div>
   <Title>{file.example?'Worked example with different inputs':'Your code, line by line'}</Title>
   <ul className="mt-1.5 divide-y divide-line-subtle border-y border-line-subtle">
    {example.split('\n').slice(0,50).map((line,i)=>line.trim()&&<li className="grid items-center gap-x-4 gap-y-1 py-1.5 @xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" key={i}>
     <code className="text-[13px] break-words whitespace-pre-wrap text-ink">{line}</code>
     <span className="text-[13px]">{explanations.find(([re])=>re.test(line.trim()))?.[1]}</span>
    </li>)}
   </ul>
  </div>}
 </div>
}
