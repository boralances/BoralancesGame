const {execute,html}=require('./offline-execution-tests.cjs');
const fs=require('fs'),{strict:assert}=require('assert'),vm=require('vm');
eval(fs.readFileSync(__dirname+'/project-tests.cjs','utf8').split('const {functionLabs}')[0]);
const {tracks}=require('./data/lessons/studioProjects');
const start=html.indexOf('function makeProgram(');
const wrap=vm.runInNewContext(html.slice(start,html.indexOf('function assess(',start))+'\nmakeProgram');
const answers={
python:[
 'return a*b+4 if a else 0','return min(20,a+b)','return a//b if b else 0','return a%b if b else 0','return sum(range(a+1))*b',
 'return sum(x for x in (a,b,4,9) if x%2==0)','return str(a).count(str(b)) if b<10 else 0','return min(30,a*2+b)',
 'while b:\n    a,b=b,a%b\nreturn a','x,y=1,1\nfor i in range(a):\n    x,y=y,x+y\nreturn x*b',
 'return sum(1 for c in text if "0"<=c<="9")','return len(text.split())','return len(set(text))','best=n=0\nprev=""\nfor c in text:\n    n=n+1 if c==prev else 1\n    best=max(best,n)\n    prev=c\nreturn best',
 'd=0\nfor c in text:\n    d+=(c=="(")-(c==")")\n    if d<0: return 0\nreturn int(d==0)'],
go:[
 'if a>0 {return a*b+4};return 0','if a+b>20{return 20};return a+b','if b==0{return 0};return a/b','if b==0{return 0};return a%b','return a*(a+1)*b/2',
 'n:=4;if a%2==0{n+=a};if b%2==0{n+=b};return n','n:=0;for {if a%10==b{n++};a/=10;if a==0{break}};return n','if a*2+b>30{return 30};return a*2+b',
 'for b!=0 {a,b=b,a%b};return a','x,y:=1,1;for i:=0;i<a;i++ {x,y=y,x+y};return x*b',
 'n:=0;for _,c:=range text {if c>=48&&c<=57 {n++}};return n','n:=0;for i,c:=range text {if c!=32&&(i==0||text[i-1]==32){n++}};return n','seen:=map[rune]bool{};for _,c:=range text{seen[c]=true};return len(seen)',
 'n,best:=0,0;for i:=0;i<len(text);i++{if i>0&&text[i-1]==text[i]{n++}else{n=1};if n>best{best=n}};return best',
 'n:=0;for _,c:=range text {if c==40{n++};if c==41{n--};if n<0{return 0}};if n==0{return 1};return 0'],
cpp:[
 'if(a>0)return a*b+4;return 0;','if(a+b>20)return 20;return a+b;','if(b==0)return 0;return a/b;','if(b==0)return 0;return a%b;','return a*(a+1)*b/2;',
 'int n=4;if(a%2==0)n+=a;if(b%2==0)n+=b;return n;','int n=0;while(1){if(a%10==b)n++;a=a/10;if(a==0)break;}return n;','if(a*2+b>30)return 30;return a*2+b;',
 'while(b!=0){int t=a%b;a=b;b=t;}return a;','int x=1;int y=1;for(int i=0;i<a;i++){int t=x+y;x=y;y=t;}return x*b;',
 'int n=0;for(int i=0;text[i]!=0;i++){if(text[i]>=48&&text[i]<=57)n++;}return n;',
 'int n=0;int gap=1;for(int i=0;text[i]!=0;i++){if(text[i]==32)gap=1;else{n+=gap;gap=0;}}return n;',
 'int n=0;for(int i=0;text[i]!=0;i++){int fresh=1;for(int j=0;j<i;j++){if(text[j]==text[i])fresh=0;}n+=fresh;}return n;',
 'int n=0;int best=0;int prev=-1;for(int i=0;text[i]!=0;i++){if(text[i]==prev)n++;else n=1;prev=text[i];if(n>best)best=n;}return best;',
 'int n=0;for(int i=0;text[i]!=0;i++){if(text[i]==40)n++;if(text[i]==41)n--;if(n<0)return 0;}if(n==0)return 1;return 0;'],
};
answers.web=answers.cpp.slice(0,10).map(s=>s.replaceAll('int ','let ').replace('a=a/10','a=Math.floor(a/10)').replace('return a/b','return Math.floor(a/b)')).concat([
 'return (text.match(/[0-9]/g)||[]).length','return text.split(" ").filter(Boolean).length','return new Set(text).size','let n=0,m=0,p="";for(const c of text){n=c===p?n+1:1;p=c;m=Math.max(n,m)}return m','let d=0;for(const c of text){if(c==="(")d++;if(c===")")d--;if(d<0)return 0}return Number(d===0)']);
const print=(body)=>'#include <iostream>\nusing namespace std;\nint main(){'+body+'return 0;}';
const go=(body)=>'package main\nimport "fmt"\nfunc main(){'+body+'}';
const starts={
python:['print("Ready to build")','price=12\nqty=7\nprint(price*qty)','score=85\nprint("Gold" if score>=80 else "Silver")','for i in range(1,5): print(i*3)','print(sum(i for i in [4,7,12,3] if i%2==0))','def square(n): return n*n\nprint(square(3)+square(4))'],
go:[go('fmt.Println("Ready to build")'),go('price,qty:=12,7;fmt.Println(price*qty)'),go('score:=85;if score>=80{fmt.Println("Gold")}else{fmt.Println("Silver")}'),go('for i:=1;i<=4;i++{fmt.Println(i*3)}'),go('n:=0;for _,x:=range []int{4,7,12,3}{if x%2==0{n+=x}};fmt.Println(n)'),go('square:=func(n int)int{return n*n};fmt.Println(square(3)+square(4))')],
cpp:[print('cout<<"Ready to build";'),print('int price=12;int qty=7;cout<<price*qty;'),print('int score=85;if(score>=80)cout<<"Gold";else cout<<"Silver";'),print('for(int i=1;i<=4;i++){cout<<3*i<<endl;}'),print('int n=0;int a[4]={4,7,12,3};for(int i=0;i<4;i++){if(a[i]%2==0)n+=a[i];} cout<<n;'),print('cout<<square(3)+square(4);').replace('int main','int square(int n){return n*n;}\nint main')],
web:['console.log("Ready to build")','const price=12,qty=7;console.log(price*qty)','const score=85;console.log(score>=80?"Gold":"Silver")','for(let i=1;i<=4;i++)console.log(i*3)','console.log([4,7,12,3].filter(x=>x%2===0).reduce((a,b)=>a+b))','function square(n){return n*n}console.log(square(3)+square(4))']
};
const adaptations={
 python:[['3, 4','0, 12'],['{"name":"Mira","level":4}','{"xp":75}','row["name"]','row["xp"]'],['item42','zone204'],['[2, 3], [4, 5]','[1, 2], [4, 8]'],[],['2, 4, 6','3, 6, 12'],['3, 8','7, 9','p.x +','p.x *'],['<I','<H'],['Hi','AB'],['Orbit','Studio','read(3)','read(4)']],
 go:[['score','XP',', 7',', 48'],['17.0 / 4','29.0 / 6'],['studio','nova'],['42','105','+ 1','+ 7'],['8, 3, 5','6, 9, 2, 1'],['1, 3, 5','8, 13, 21'],['a:b:c','a/b/c/d','":"','"/"'],['"Go"','"Hi"'],['car57','bot708'],['art','maps','hero.obj','sky.json']],
 cpp:[['3, 5, 7','2, 5, 9','sum = 0','sum = 1','+=','*='],['81','169'],['Studio','Blueprint'],["'a'","'q'"],['score','level','42','17'],['31','51','+ 2','* 2'],['setw(3) << 5','setw(4) << 7'],['Ready','Online']],
 web:[['4, 5, 8','1,3,5,6','===0','===1'],['price":7','price":6','* 3','* item.price'],['banana','studio'],['AB-123','zone204']]
};
(async()=>{
let failed=0,ok=0;
for(const lang of ['python','cpp','go','web']){
 for(const lesson of tracks[lang]){
  const c=lesson.challenges[0],f=c.initialFile;
  if(f.site!==undefined)continue;
  if(!f.runCases){
    const i=Number(lesson.id.split('-').pop());
    let code=f.stdin!==undefined ? c.solution : starts[lang][i];
    if(lesson.id.includes('-library-')){
      code=f.example;
      const edits=adaptations[lang][i];
      for(let j=0;j<edits.length;j+=2)code=code.replace(edits[j],edits[j+1]);
    }
    try{
      const out=await execute(f.language,code,f.stdin);
      assert.equal(out.trim(),f.output);
      assert(c.validate({code,lastShortcut:'runtime-pass'}));ok++;
    }catch(e){failed++;console.log(lesson.id,String(e).slice(0,170))}
    continue;
  }
  const index=Number(lesson.id.split('-').pop())+(lesson.id.includes('-text-')?10:0);
  const code=index>=10&&!lesson.id.includes("-text-")?c.solution:c.instruction.split('\n')[0]+'\n    '+answers[lang][index].replaceAll('\n','\n    ')+(lang==='python'?'':'\n}');
  try{
   const out=await execute(f.language,wrap(f.language,code,f.runCases.map(r=>r.label)));
   assert.equal(out.trim(),f.runCases.map(r=>r.expected).join('\n'));
   assert(c.validate({code,lastShortcut:'runtime-pass'}));
   ok++;
  }catch(e){failed++;console.log(lesson.id,String(e).slice(0,210))}
 }
}
console.log({ok,failed});if(failed||ok!==162)process.exitCode=1;
})().catch(e=>{console.log(String(e).slice(0,300));process.exitCode=1});
