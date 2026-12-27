import type {LessonChallenge} from './types';
import type {World3DLevel,WorldAction} from '@/data/world3dLevels';

export type Cue={title:string;body:string};
const cue=(title:string,body:string):Cue=>({title,body});
const sentences=(s:string)=>s.split(/(?<=\.)\s+(?=[A-Z])/).filter(Boolean);

export function lessonCues(c:LessonChallenge):Cue[]{
 const task=c.instruction.trim();
 if(c.track==='blender'){
   const scene=c.initialScene;
   if(c.id.startsWith('asset-intro-')) return [
     cue('Open the shape menu','Click + Mesh. You can also press Shift + A.'),
     cue('Choose Cube',c.instruction),cue('Check your cube',c.hint)];
   if(scene?.guide?.length&&!scene.meshes.length){
     const xyz=(v:number[])=>[v[0],v[2],v[1]].map(n=>Number(n.toFixed(3))).join(', ');
     const parts=scene.guide.map(p=>{
       const details=[p.finish,p.bevel?'Bevel':'',p.mirrorX?'Mirror X':'',p.insets?.length?'Inset top 0.2':'',p.extrusions.length?'Extrude top 0.3':''].filter(Boolean).join(' · ');
       return cue(p.name,'Add a '+p.type+'. Position XYZ ('+xyz(p.position)+'). Scale XYZ ('+xyz(p.scale)+'). '+details);
     });
     return [cue('Let’s build '+(scene.guide.length===1?'1 part':scene.guide.length+' parts'),'The outline is your reference. Press Shift + A to add each shape, then type its position and scale in the inspector. Leave rotation at zero.'),...parts,cue('Check your build','Look for unchecked parts in the build checklist. Match the finish and modifiers, then remove any extra shapes.')];
   }
   if(!scene?.guide?.length)return [cue('Your task',task),cue('Try this',c.hint)];
   return [cue('Find your starting shape',scene?.meshes.length?'Select the object named in the brief from the scene list. Check its outline before you edit.':'Press Shift + A to choose a shape. Use the inspector to set exact values.'),...sentences(task).map((s,i)=>cue(i?'Refine the model':'Make the first change',s)),cue('Check the result',c.hint)];
 }
 if(c.track==='blueprints'){
   const game=c.testSpecs?.find(t=>t.kind==='interactive');
   if(game){
     const map=String(game.value),count=(t:string)=>map.split(t).length-1;
     return [cue('Build your controls','Right-click the graph to add Input Right and Step forward. Drag a wire between their white pins.'),
       cue('Jump over a gap','Add InputAction Jump. Connect Pressed to Leap two tiles. A leap skips one tile.'),
       cue('Pick up crystals','Connect Input Collect to Pick up crystal. Press E while standing on a crystal.'),
       ...(map.includes('#')?[cue('Change lanes','Connect Input Lane to Switch lane. Q changes lanes. Switch before a wall or when a crystal is across from you.')]:[]),
       ...(map.includes('~~')?[cue('Cross a double gap','Connect Input Dash to Dash three tiles. Press D one tile before the double gap.')]:[]),
       cue('Design the course','Press Play and click tiles to cycle their type. Place '+count('*')+' crystals and '+count('~')+' gaps'+(map.includes('#')?', plus '+count('#')+' walls':'')+(map.includes('>')?' and a slide pad. It moves you one more tile.':'.')+(map.includes('~~')?' Keep the two gaps together.':' Keep gaps apart.')),
       cue('Play your game','Start playtest. Right steps forward, Space leaps and E collects. Reach the portal with every crystal and choose Finish project. Z undoes one move.')];
   }
   if(c.coachGraph)return [...c.coachGraph.nodes.map(n=>cue(n.data.title,'Check '+n.data.title+' and its incoming wires. '+task)),cue('Verify the graph','Click Test & Check.')];
   const steps=sentences(task).filter(s=>!['Body follows.','Follow the correct output.'].includes(s));
   return [cue('Find the starting event',c.initialNodes?.length?'Follow the white execution wires from the event. Keep the supplied values unless the brief asks for a change.':'Right-click the grid to add the starting event. Drag white pins to set the order and colored pins to pass values.'),
    ...steps.map(s=>{
      const loop=s.match(/^Loop (\d+)/),cmp=s.match(/^Connect (\d+) > (\d+)/);
      if(loop)return cue('Repeat '+loop[1]+' times','Add a ForLoop. Set First Index to 0 and Last Index to '+(Number(loop[1])-1)+'. Use Loop Body for the next action.');
      if(cmp)return cue('Choose a branch',s+' Connect the comparison result to Condition. Continue from '+(+cmp[1]>+cmp[2]?'True':'False')+'.');
      if(s.startsWith('Print '))return cue('Write to the log','Use Print String. Enter the exact message below.\n'+s.slice(6).replace(/\.$/,''));
      if(s.startsWith('Impulse '))return cue('Add Impulse',s+' Keep the parentheses and spaces.');
      if(s.startsWith('Move to '))return cue('Set Actor Location',s);
      if(s.startsWith('Delay '))return cue('Set the duration',s+' Use the Delay node.');
      if(s.startsWith('BeginPlay'))return cue('BeginPlay','Start the chain at Event BeginPlay. Its white output runs the first action.');
      return cue('Connect the next node',s);
    }),cue('Test your graph','Choose Compile & Play. Compare the output with the brief. Start with the first failed check and follow its wire back.')];
 }
 if(c.track==='coding'){
   const f=c.initialFile;
   if(f.site!==undefined)return [cue('Sketch the page',task),cue('Add the structure','Write the HTML first. Include an h1 and use the exact IDs in the brief so the checks can find each element.'),cue('Style the page','Put CSS inside a style tag. Preview the layout at different widths.'),cue('Make it work',c.hint),cue('Try it yourself','Preview the page, test each interaction and select Check website. Fix the first issue and check again.')];
   if(f.runCases?.length){
     const [signature,...rest]=task.split('\n'),test=f.runCases.find(t=>t.expected!==0)??f.runCases[0];
     return [cue('Start with the function',rest.length?'Type this first line in '+f.filename+'. The runner calls your function for you.\n'+signature:task),
      cue('Work out the rule',rest.join(' ')||task),cue('Build the body',c.hint),
      cue('Trace an example',test.label+' should return '+test.expected+'. Walk through each line with those inputs. Return the value without printing it.'),
      cue('Run the checks','Select Run & Test. Compare the first mismatch with your calculation. Check zero and boundary values before running again.')];
   }
   if(f.output!==undefined)return [cue('Your goal',task),cue('See how it works',f.guide||c.hint),cue('Write your version','Open How it works to study the example. Type a complete program in '+f.filename+' using the values from your task.'),cue('Check your output','Choose Run & Test. Match capitals, spaces and line breaks. The console should show\n'+f.output)];
 }
 return [cue('Your task',task),cue('Try this',c.hint)];
}

export function routePlan(level:World3DLevel,exercise:number):WorldAction[]{
 const path=level.solution;
 return exercise===2?['survey','turnAround',...path.map(a=>a==='move'?'traverse' as const:a)]:
 exercise===1?path.map(a=>a==='turnLeft'?'turnRight':a==='turnRight'?'turnLeft':a):path;
}
export function routeCues(level:World3DLevel,exercise:number,mode:string):Cue[]{
 const actions=routePlan(level,exercise);
 const label:Record<string,string>={move:'Move Forward',turnLeft:'Turn Left',turnRight:'Turn Right',jump:'Jump Gap',collect:'Collect Gem',turnAround:'Turn around',survey:'Survey',traverse:'Traverse'};
 const commands:Cue[]=[];
 for(let i=0;i<actions.length;){
   const a=actions[i],begin=i++;
   while(actions[i]===a)i++;
   const n=i-begin;
   const code=mode==='python'?'hero.'+a.replace(/[A-Z]/g,c=>'_'+c.toLowerCase())+'()':mode==='js'?'hero.'+a+'();':label[a]??a;
   const why=a==='collect'?'Pick up the crystal under your feet.':a==='jump'?'Leap across one gap.':a==='survey'?'Read the tiles around you.':a==='traverse'?'Walk or leap over a hazard automatically.':a.startsWith('turn')?'Change direction without moving.':'Move ahead one tile at a time.';
   commands.push(cue('Action '+(begin+1)+(n>1?'–'+i:''),code+(n>1?' × '+n+' (repeat)':'')+' · '+why));
 }
 return [cue('Plan your route','Start at ('+level.start.x+', '+level.start.z+') facing '+['north','east','south','west'][level.start.dir]+'. '+level.conceptTip),
 cue('Build your program',({blocks:'Add commands in order. Use the repeat count for consecutive moves.',blueprints:'Add action nodes and connect their execution pins in order.',python:'Use one hero command per line. Repeat a line or use a for loop.',js:'Call each hero method in order. Use parentheses and end each line with a semicolon.'} as Record<string,string>)[mode]+' Try your own route first. Next shows one working path.'),
 ...commands,cue('Run and review','Finish at ('+level.goal.x+', '+level.goal.z+'). Run the program. If something goes wrong, scrub the replay to the first unexpected move.')];
}
