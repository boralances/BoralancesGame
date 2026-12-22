// Serve the generated test page with the other public assets to check the
// embedded website grader in real sandboxed frames. Do not ship the fixture.
const fs=require('node:fs');
const {html}=require('./offline-execution-tests.cjs');
const start=html.indexOf('function assess(site)');
const assess=html.slice(start,html.indexOf('\n}',start)+2);
new Function(assess);
const fixtures=[
 '<nav><a href="#work">Work</a></nav><section id="work"><article>A</article><article>B</article><article>C</article></section>',
 '<label>Qty<input id="qty" type="number"></label><button id="buy" onclick="total.textContent=Math.max(qty.value,0)*12">Buy</button><output id="total"></output>',
 '<input id="task"><button id="add" onclick="if(task.value.trim()){const li=document.createElement(\'li\');li.textContent=task.value;li.onclick=()=>li.remove();tasks.append(li)}">Add</button><ul id="tasks"></ul>',
 ['tea','mug','bag'].map((id,i)=>'<article><button id="'+id+'" onclick="total.textContent=Number(total.textContent)+'+[4,9,18][i]+'">Add</button></article>').join('')+'<output id="total">0</output><button id="reset" onclick="total.textContent=0">Reset</button>',
 '<label>Search<input id="search" oninput="document.querySelectorAll(\'article\').forEach(a=>a.hidden=!a.textContent.toLowerCase().includes(this.value.toLowerCase()))"></label><article>Apple pie</article><article>Tomato soup</article><article>Apple tart</article>',
 '<section><label>Nights<input id="nights"></label><label>Guests<input id="guests"></label><button id="quote" onclick="total.textContent=nights.value<1||guests.value<1?\'Invalid\':nights.value*guests.value*45">Get quote</button><output id="total"></output></section>',
 '<figure><svg></svg></figure><figure hidden>B</figure><figure hidden>C</figure><button id="prev" onclick="advance(-1)">Prev</button><button id="next" onclick="advance(1)">Next</button><script>let i=0;function advance(n){i=(i+n+3)%3;document.querySelectorAll("figure").forEach((e,j)=>e.hidden=j!==i)}</script>',
 [1,2,3].map(n=>'<button id="q'+n+'" onclick="document.querySelectorAll(\'article\').forEach(a=>a.hidden=a.id!==\'a'+n+'\'||!a.hidden)">FAQ</button><article id="a'+n+'" hidden>Answer</article>').join('')
];
const pages=fixtures.map((content,i)=>'<title>Course</title><style>#work{display:grid}@media(max-width:640px){main{display:block}}</style><header><h1>Test</h1></header><main>'+content+'</main><footer>Footer</footer><script>window.addEventListener("load",()=>('+assess+')('+i+'))</script>');
fs.writeFileSync('public/lesson-browser-check.html','<!doctype html><h1>Website checks</h1><ol></ol><script>const pages='+JSON.stringify(pages).replaceAll('<','\\u003c')+'; const frames=[];window.onmessage=e=>{const i=frames.findIndex(f=>f.contentWindow===e.source);if(i<0)return;document.querySelectorAll("li")[i].textContent=e.data.passed?"Passed":e.data.error};for(const page of pages){document.querySelector("ol").append(document.createElement("li"));const f=document.createElement("iframe");frames.push(f);f.sandbox="allow-scripts";f.srcdoc=page;document.body.append(f)}</script>');
