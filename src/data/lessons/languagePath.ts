import {examples} from '../runtimeExamples';
import {programSolution} from './solutions';
import type {Lesson,CodingChallenge} from './types';
import type {CodingLanguage} from '@/store/useGameStore';
const start=[
 ['Hello, Studio','Display the exact text Ready to build','Ready to build','Use quotes around text. The output should not include the quotes.'],
 ['Variables & totals','Store a price of 12 and a quantity of 7. Print their product.','84','Use two named variables. Multiply them with *.'],
 ['Conditions','Set score to 85. Print Gold for scores of 80 or higher and Silver otherwise.','Gold','Compare with >=. Change 85 to 79 to test the other branch, then restore 85.'],
 ['Counting loops','Print the first four positive multiples of 3, one per line.','3\n6\n9\n12','Start at 1, stop after 4 and multiply the loop index by 3.'],
 ['Collections','Create a collection containing 4, 7, 12 and 3. Print the sum of the even values.','16','The remainder of an even number divided by 2 is zero. Keep a running sum.'],
 ['Reusable functions','Define a function to square its argument. Print the sum of the squares of 3 and 4.','25','A return value can be passed into another expression. Only print the final sum.']
];
const syntax:Record<CodingLanguage,string[]>={
 python:['print("Hello")','count = 3\nprint(count + 1)','if count > 0:\n    print("Yes")\nelse:\n    print("No")','for i in range(2):\n    print(i)','items = [2, 5]\nfor item in items:\n    print(item)','def double(n):\n    return n * 2\nprint(double(7))'],
 go:['fmt.Println("Hello")','count := 3\nfmt.Println(count + 1)','if count > 0 { fmt.Println("Yes") } else { fmt.Println("No") }','for i := 0; i < 2; i++ { fmt.Println(i) }','items := []int{2,5}\nfor _, v := range items { fmt.Println(v) }','func double(n int) int { return n * 2 }'],
 cpp:['cout << "Hello" << endl;','int count = 3;\ncout << count + 1 << endl;','if(count > 0){ cout << "Yes"; } else { cout << "No"; }','for(int i=0; i<2; i++){ cout << i << endl; }','int items[2] = {2,5};\nfor(int i=0;i<2;i++){cout << items[i] << endl;}','int twice(int n){ return n * 2; }'],
 web:['console.log("Hello");','const count = 3;\nconsole.log(count + 1);','if(count > 0){console.log("Yes")}else{console.log("No")}','for(let i=0; i<2; i++) console.log(i);','const items = [2,5];\nfor(const item of items) console.log(item);','function double(n){return n*2;}\nconsole.log(double(7));']
};
const extension={python:'py',go:'go',cpp:'cpp',web:'js'};
const reasoning=[
 'Quoted text is a string. The print call sends the characters inside the quotes to the console. Remove the quotes and the language will look for a variable with that name.',
 'A variable lets you name a value and reuse it. First store the unit price and quantity separately. The multiplication happens before the result is printed.',
 'A comparison produces a true or false result. An if chooses the true branch and else handles the other case. Check the exact cutoff as well as a score below it.',
 'Each pass through a loop changes its counter. For four passes starting at 1, stop before 5. Print inside the loop to produce one line per pass.',
 'Visit each item once. An even value leaves a remainder of zero after division by two. Add only those values to a total, then print after the loop.',
 'A parameter is a name for the value passed to a function. Return sends the calculated value back to the call site. Two calls can be added before printing their sum.'
];
const assignments:Record<CodingLanguage,[string,string][]> = {
 python:[['Find the square root of 144. Print it as an integer.','12'],['Parse {"xp":75} and print the value of xp.','75'],['Extract the digits from "zone204".','204'],['Chain [1,2] and [4,8]. Print the sum.','15'],['Generate a die roll. Print whether it falls between 1 and 6 inclusive.','True'],['Calculate the mean of [3,6,12] and print it as an integer.','7']],
 go:[['Format a score as XP:48.','XP:48'],['Compute the pages needed for 29 items at 6 items per page.','5'],['Trim and uppercase "  nova ".','NOVA'],['Parse "105" and print its value plus 7. Handle the error return.','112'],['Sort the slice 6, 9, 2, 1 and print it.','[1 2 6 9]'],['Encode the slice 8, 13, 21 as compact JSON.','[8,13,21]']],
 cpp:[['Read the values 2, 5, 9 from an array. Print their product.','90'],['Print the square root of 169.','13'],['Print the length of "Blueprint".','9'],['Convert lowercase q to uppercase.','Q'],['Format a level number as level=17.','level=17']],
 web:[['Filter [1,3,5,6] for odd values and sum them.','9'],['Parse {"count":6} and print the count squared.','36'],['Count distinct letters in "studio".','6'],['Extract the digits from "zone204".','204']]
};
assignments.python.push(['Create a Point with x=7 and y=9. Print the product.','63'],['Pack one unsigned short using <H. Print the byte count.','2'],['Print the lowercase hex encoding of AB.','4142'],['Read the first four characters of Studio.','Stud']);
assignments.go.push(['Count slashes in a/b/c/d.','3'],['Print the hex encoding of Hi.','4869'],['Extract the digits in bot708.','708'],['Join maps and sky.json.','maps/sky.json']);
assignments.cpp.push(['Parse "51" with atoi and double it.','102'],['Print 7 padded to width four inside square brackets.','[   7]'],['If the clock reports a positive timestamp print Online.','Online']);
function fullExample(lang:CodingLanguage,i:number){
 const snippet=syntax[lang][i];
 const body=i===2?({python:'count = 1',go:'count := 1',cpp:'int count = 1;',web:'const count = 1;'})[lang]+'\n'+snippet:snippet;
 if(lang==='go')return 'package main\nimport "fmt"\n'+(i===5?body+'\n':'')+'func main(){\n    '+(i===5?'fmt.Println(double(7))':body.split('\n').join('\n    '))+'\n}';
 if(lang==='cpp')return '#include <iostream>\nusing namespace std;\n'+(i===5?body+'\n':'')+'int main(){\n    '+(i===5?'cout << twice(7);':body.split('\n').join('\n    '))+'\n    return 0;\n}';
 return body;
}
export function pathway(lang:CodingLanguage,library=false):Lesson[]{
 const units=library?examples[lang].map(([lib,topic,example],i)=>[lib+' · '+topic,...assignments[lang][i],'Adapt the example to the new data. Keep the library import when needed.',example]):start.map((row,i)=>[...row,fullExample(lang,i)]);
 return units.map(([title,goal,output,hint,example],i)=>{
  const id='lab-'+lang+(library?'-library-':'-start-')+i;
  const why=library?examples[lang][i][1]+'. In the worked example, the console should show '+examples[lang][i][3]+'. Change the input to match this task, then check the result.':reasoning[i];
  const steps=[why,goal,'Run the program, compare each line and fix any difference.'];
  const c:CodingChallenge={id,track:'coding',title,xp:library?130:75,shortcutTokens:[],hint,
   instruction:goal+' Write a complete program. Open How it works for syntax.',
   initialFile:{guide:why+' '+hint,language:lang==='web'?'javascript':lang,filename:'main.'+extension[lang],code:'',initialCursorLine:1,example,output},
   solution:programSolution(lang,library,i,example),
   validate:s=>s.lastShortcut==='runtime-pass'};
  return {id,track:'coding',unitTitle:library?'Libraries':'Beginner',unitNumber:library?3:1,title,subtitle:goal,estimatedMinutes:8,challenges:[c],
   briefing:{headline:title,whyItMatters:why,concepts:[{label:'Read',explanation:steps[0]},{label:'Write',explanation:goal},{label:'Check',explanation:steps[2]}],stepsSummary:steps,proTip:'Use the example as a reference. You start with an empty file.',
   quiz:{question:'Which result should your program print?',options:['No output',output,'An error message'],correctIndex:1,explanation:goal}}};
 });
}
