export type Sample=[string,string,string,string];
const cpp=(headers:string,body:string)=>headers.split(' ').map(h=>'#include <'+h+'>').join('\n')+'\nusing namespace std;\nint main(){\n    '+body+'\n    return 0;\n}';
const go=(pkg:string,body:string)=>'package main\nimport (\n    "fmt"\n'+(pkg?'    "'+pkg+'"\n':'')+')\nfunc main(){\n    '+body+'\n}';
export const examples:Record<string,Sample[]>={
 python:[
  ['math','Distance between two points','import math\nx, y = 3, 4\nprint(int(math.sqrt(x*x + y*y)))','5'],
  ['json','Decode a record','import json\nrow = json.loads(\'{"name":"Mira","level":4}\')\nprint(row["name"])','Mira'],
  ['re','Extract an item number','import re\nprint(re.search("[0-9]+", "item42").group(0))','42'],
  ['itertools','Chain two collections','import itertools\nprint(sum(itertools.chain([2, 3], [4, 5])))','14'],
  ['random','Seed a random sequence','import random\nrandom.seed(17)\nprint(1 <= random.randint(1, 6) <= 6)','True'],
  ['ulab.numpy','Compute an array mean','from ulab import numpy as np\nsamples = np.array([2, 4, 6])\nprint(int(np.mean(samples)))','4'],
  ['collections','Name coordinates','from collections import namedtuple\nPoint = namedtuple("Point", ("x", "y"))\np = Point(3, 8)\nprint(p.x + p.y)','11'],
  ['struct','Pack binary data','import struct\nprint(len(struct.pack("<I", 42)))','4'],
  ['binascii','Encode a message','import binascii\nprint(binascii.hexlify(b"Hi").decode())','4869'],
  ['io','Read a stream','import io\nf = io.StringIO("Orbit")\nprint(f.read(3))','Orb']
 ],
 go:[
  ['fmt','Format two values',go('','fmt.Printf("%s:%d\\n", "score", 7)'),'score:7'],
  ['math','Round up a page count',go('math','fmt.Println(math.Ceil(17.0 / 4))'),'5'],
  ['strings','Normalize a label',go('strings','fmt.Println(strings.ToUpper(strings.TrimSpace("  studio ")))'),'STUDIO'],
  ['strconv','Parse a decimal',go('strconv','n, err := strconv.Atoi("42")\n    if err == nil { fmt.Println(n + 1) }'),'43'],
  ['sort','Sort a slice',go('sort','nums := []int{8, 3, 5}\n    sort.Ints(nums)\n    fmt.Println(nums)'),'[3 5 8]'],
  ['encoding/json','Encode a slice',go('encoding/json','data, err := json.Marshal([]int{1, 3, 5})\n    if err == nil { fmt.Println(string(data)) }'),'[1,3,5]'],
  ['bytes','Count separators',go('bytes','fmt.Println(bytes.Count([]byte("a:b:c"), []byte(":")))'),'2'],
  ['encoding/hex','Encode a word',go('encoding/hex','fmt.Println(hex.EncodeToString([]byte("Go")))'),'476f'],
  ['regexp','Match a vehicle ID',go('regexp','fmt.Println(regexp.MustCompile("[0-9]+").FindString("car57"))'),'57'],
  ['path','Join file paths',go('path','fmt.Println(path.Join("art", "hero.obj"))'),'art/hero.obj']
 ],
 cpp:[
  ['iostream','Loop over an array',cpp('iostream','int a[3] = {3, 5, 7};\n    int sum = 0;\n    for(int i=0;i<3;i++) sum += a[i];\n    cout << sum << endl;'),'15'],
  ['cmath','Find a square root',cpp('iostream cmath','cout << sqrt(81.0) << endl;'),'9'],
  ['cstring','Measure a character buffer',cpp('iostream cstring','char name[] = "Studio";\n    cout << strlen(name) << endl;'),'6'],
  ['cctype','Convert a lowercase character',cpp('iostream cctype',"cout << (char)toupper('a') << endl;"),'A'],
  ['cstdio','Format console text',cpp('cstdio','printf("score=%d", 42);'),'score=42'],
  ['cstdlib','Parse a number',cpp('iostream cstdlib','cout << atoi("31") + 2 << endl;'),'33'],
  ['iomanip','Pad a field',cpp('iostream iomanip','cout << "[" << setw(3) << 5 << "]";'),'[  5]'],
  ['ctime','Read the clock',cpp('iostream ctime','if(time(0) > 0) cout << "Ready";'),'Ready']
 ],
 web:[
  ['Array','Filter and sum','const values = [4, 5, 8];\nconsole.log(values.filter(n=>n%2===0).reduce((a,b)=>a+b,0));','12'],
  ['JSON','Parse structured data','const item = JSON.parse(\'{"price":7}\');\nconsole.log(item.price * 3);','21'],
  ['Map','Count unique keys','const counts = new Map();\nfor(const c of "banana") counts.set(c,(counts.get(c)||0)+1);\nconsole.log(counts.size);','3'],
  ['RegExp','Tokenize a label','console.log("AB-123".match(/[0-9]+/)[0]);','123']
 ]
};
