// Browser smoke test with a fake webcam. Serve just the two upload files.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),jsQR=require('jsqr');
async function readQR(page){
 const image=await page.locator('svg:has(path[fill="#ffffff"]), svg:has(path[fill="#FFFFFF"])').first().evaluate(async svg=>{
   const clone=svg.cloneNode(true);
   clone.setAttribute('width','1100');clone.setAttribute('height','1100');
   const img=new Image();img.src='data:image/svg+xml;base64,'+btoa(new XMLSerializer().serializeToString(clone));
   await img.decode();
   const c=document.createElement('canvas');c.width=c.height=1100;
   const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
   const bytes=ctx.getImageData(0,0,1100,1100).data;
   let result='';
   for(let i=0;i<bytes.length;i+=16384)result+=String.fromCharCode(...bytes.subarray(i,i+16384));
   return btoa(result);
 });
 const qr=jsQR(new Uint8ClampedArray(Buffer.from(image,'base64')),1100,1100);
 assert(qr,'QR was not readable');
 return qr.data;
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader']});
 try{
 const ctx=await browser.newContext({permissions:['camera']});
 const mobile=await browser.newContext({permissions:['camera'],viewport:{width:390,height:844}});
 const desktop=await ctx.newPage(),phone=await mobile.newPage();
 for(const p of [desktop,phone]){
  p.setDefaultTimeout(18000);
  p.on('pageerror',e=>console.error(e.message.slice(0,190)));
  p.on('console',m=>{if(['error','warning'].includes(m.type())) console.log(m.text().slice(0,150))});
  await p.route('https://keycraft.test/**',route=>{
   const name=new URL(route.request().url()).pathname.split('/').pop();
   if(['Duo.html','DuoW.html'].includes(name))return route.fulfill({path:'publish/'+name,contentType:'text/html; charset=utf-8'});
   console.error('Unexpected external asset',name);return route.abort();
  });
 }
 try{
 await desktop.goto('https://keycraft.test/class/Duo.html#/writing/writing-p1-c1');
 const options=desktop.getByRole('button',{name:'Camera options'});
 await options.waitFor();
 assert.equal(await desktop.getByText('Pair phone',{exact:true}).count(),0);
 await desktop.keyboard.press('f');
 await desktop.keyboard.press('j');
 assert(Number(await desktop.locator('progress[aria-label="Page progress"]').getAttribute('value'))>0);
 await desktop.reload();
 await options.click();
 await desktop.getByText('Pair phone',{exact:true}).click();
 await desktop.getByText('Scan phone reply',{exact:true}).waitFor();
 const url=await readQR(desktop);
 assert(url.startsWith('https://keycraft.test/class/DuoW.html#KC2~'));
 await phone.goto(url);
 await phone.getByText('Copy reply',{exact:true}).waitFor({state:'attached'});
 const answer=await readQR(phone);
 console.log('QR character counts',url.length,answer.length);
 assert.equal(answer,await phone.locator('textarea').inputValue());
 if(process.argv.includes('--paste')){
   await desktop.getByLabel('Phone reply',{exact:true}).fill(answer);
   await desktop.getByRole('button',{name:'Connect',exact:true}).click();
 }else{
   // Feed a camera-sized view of the actual return QR to the desktop decoder.
   const svg=await phone.locator('svg').first().evaluate(node=>new XMLSerializer().serializeToString(node));
   await desktop.evaluate(async svg=>{
     const canvas=document.createElement('canvas');
     canvas.width=1280;canvas.height=720;
     const img=new Image();img.src='data:image/svg+xml;base64,'+btoa(svg);
     await img.decode();
     const ctx=canvas.getContext('2d');
     const draw=()=>{ctx.fillStyle='#444';ctx.fillRect(0,0,1280,720);ctx.filter='blur(0.8px)';ctx.drawImage(img,490,210,300,300)};
     navigator.mediaDevices.getUserMedia=async()=>{
       const stream=canvas.captureStream(12);
       draw();const timer=setInterval(()=>{if(stream.active)draw();else clearInterval(timer)},100);
       return stream;
     };
   },svg);
   await desktop.getByText('Scan phone reply',{exact:true}).click();
 }
 // Replace only landmark packets, keeping the real data channel and keyboard events.
 await phone.evaluate(()=>{
   const send=RTCDataChannel.prototype.send;
   RTCDataChannel.prototype.send=function(payload){
     if(!payload.startsWith('['))return send.call(this,payload);
     return send.call(this,JSON.stringify(window.testTips??[{motion:.3,finger:'right-middle',x:.75,y:2}]));
   };
 });
 await phone.getByText('Open camera',{exact:true}).click();
 await desktop.getByText('Connected',{exact:true}).waitFor();
 console.log('Both QR codes decoded and data channel connected');
 await phone.getByText('Calibrate the keyboard below',{exact:true}).waitFor({timeout:40000});
 console.log('Hand model running with fake camera');
 await desktop.getByText('1 fingertips in view',{exact:true}).waitFor();
 await desktop.getByTestId('latency').waitFor();
 await phone.getByText(/^Connection delay: \d+ ms$/).waitFor();
 await desktop.waitForTimeout(420);
 await desktop.getByText('Live motion',{exact:true}).waitFor();
 await desktop.getByText('right middle',{exact:true}).waitFor();
 await desktop.keyboard.press('z');
 await desktop.locator('.finger-panel dd').getByText('right middle',{exact:true}).waitFor({timeout:4000});
 assert((await desktop.locator('body').innerText()).includes('You pressed z instead of'));
 await desktop.getByText('Review recent presses (1)').click();
 console.log('Physical key, detected finger, target correction and history passed');
 const target=await desktop.locator('.finger-panel dd').first().innerText();
 const key=target.toLowerCase();
 assert(['f','j'].includes(key),target);
 const point={motion:.3,x:key==='f'?3.25:6.25,y:1};
 const progress=desktop.locator('progress[aria-label="Page progress"]');
 const hearts=()=>desktop.evaluate(()=>JSON.parse(localStorage.getItem('keycraft-studio-v1')).state.hearts);
 const before=await hearts();
 async function press(tips,kind,expected){
   await phone.evaluate(t=>window.testTips=t,tips);
   await desktop.waitForTimeout(550);
   await desktop.keyboard.press(key);
   await desktop.waitForTimeout(160);
   assert.equal(await desktop.locator('.finger-trail kbd').last().getAttribute('data-result'),kind);
   assert.equal(await progress.getAttribute('value'),'0');
   assert.equal(await hearts(),expected);
 }
 await press([{...point,motion:0,finger:key==='f'?'left-index':'right-index'}],'unknown',before);
 await press([{...point,motion:0,finger:key==='f'?'left-index':'right-index'},{...point,finger:'right-middle'}],'error',before-1);
 await press([],'unknown',before-1);
 await press([{...point,finger:'left-index'},{...point,finger:'right-index'}],'unknown',before-1);
 await phone.evaluate(t=>window.testTips=[t],{...point,finger:key==='f'?'left-index':'right-index'});
 await desktop.waitForTimeout(550);
 await desktop.keyboard.press(key);
 await desktop.locator('progress[aria-label="Page progress"][value="1"]').waitFor();
 assert.equal(await hearts(),before-1);
 console.log('Wrong finger, missing hands, overlap and correct retry passed');
 await phone.getByText('Stop camera',{exact:true}).click();
 await desktop.getByText('Disconnect',{exact:true}).click();
 if(!process.argv.includes('--paste')){
   await options.click();
   await desktop.getByText('Use this camera',{exact:true}).click();
   const local=desktop.frameLocator('iframe[title="Local keyboard camera"]');
   await local.getByText('Calibrate the keyboard below',{exact:true}).waitFor({timeout:40000});
   const video=local.locator('video');
   const box=await video.boundingBox();
   for(const [x,y] of [[.12,.28],[.8,.28],[.17,.62],[.85,.62]]){
     await video.click({position:{x:x*box.width,y:y*box.height}});
   }
   await local.getByText('Calibration complete',{exact:true}).waitFor();
   await local.getByText('Hide key grid').click();
   await local.getByText('Undo point').click();
   await local.getByText(/Tap the center of the tenth key/).waitFor();
   await desktop.getByText('Disconnect',{exact:true}).click();
   console.log('Direct camera, calibration, key grid and undo passed');
   await desktop.goto('https://keycraft.test/class/Duo.html#/');
   await desktop.getByText('Skip and explore the studio',{exact:true}).click();
   await desktop.locator('button.course-tile').filter({hasText:'VS Code'}).click();
   await desktop.getByRole('button',{name:'Pro projects',exact:true}).click();
   await desktop.getByLabel('Find a lesson').fill('packing optimizer');
   await desktop.getByRole('link',{name:/Packing optimizer/}).first().click();
   await desktop.waitForURL(/lesson\/lab-python-25/);
   console.log('Roadmap filters and advanced lab navigation passed');
 }
 }catch(e){for(const p of [desktop,phone])console.log((await p.locator('body').innerText()).slice(0,430));throw e}
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e).slice(0,540));process.exitCode=1});
