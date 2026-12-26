import { functionLabs } from './functionLabs';
import type { CodingLanguage } from '@/store/useGameStore';
import type { CodingChallenge, Lesson } from './types';
import { getLessonTier } from './briefingHelper';

interface LangTopic {
  chapter: string;
  topic: string;
  varName: string;
  file: string;
}

const PY_TOPICS: LangTopic[] = [
  { chapter: 'Python Ch 1: Variables & f-Strings', topic: 'Hero Stats Banner', varName: 'hero_hp', file: 'hero_stats.py' },
  { chapter: 'Python Ch 2: Lists & Comprehensions', topic: 'Loot Drop Filter', varName: 'loot_tier', file: 'loot_filter.py' },
  { chapter: 'Python Ch 3: Functions & Lambdas', topic: 'Damage Multiplier', varName: 'crit_mult', file: 'damage.py' },
  { chapter: 'Python Ch 4: Dictionaries & Sets', topic: 'Inventory Slot Map', varName: 'slot_cap', file: 'inventory.py' },
  { chapter: 'Python Ch 5: JSON & File I/O', topic: 'Savegame Loader', varName: 'save_ver', file: 'savegame.py' },
  { chapter: 'Python Ch 6: OOP Classes', topic: 'Player Entity Class', varName: 'stamina', file: 'player.py' },
  { chapter: 'Python Ch 7: Asyncio & APIs', topic: 'Matchmaking Queue', varName: 'ping_ms', file: 'matchmaker.py' },
  { chapter: 'Python Ch 8: PyGame Loops', topic: 'Sprite Velocity Tick', varName: 'vel_x', file: 'game_loop.py' },
  { chapter: 'Python Ch 9: Data Science Drills', topic: 'Telemetry Aggregator', varName: 'avg_wpm', file: 'metrics.py' },
  { chapter: 'Python Ch 10: Senior Python Refactors', topic: 'Production Pipeline', varName: 'batch_sz', file: 'pipeline.py' },
];

const GO_TOPICS: LangTopic[] = [
  { chapter: 'Go Ch 1: package main & fmt', topic: 'CLI Boot Logger', varName: 'portNum', file: 'main.go' },
  { chapter: 'Go Ch 2: Short Variables :=', topic: 'Score Accumulator', varName: 'xpTotal', file: 'score.go' },
  { chapter: 'Go Ch 3: Structs & Methods', topic: 'Actor Transform Struct', varName: 'posZ', file: 'actor.go' },
  { chapter: 'Go Ch 4: Slices & Maps', topic: 'Lobby Roster Slice', varName: 'maxSlots', file: 'lobby.go' },
  { chapter: 'Go Ch 5: Error Handling', topic: 'Config Guard Check', varName: 'retries', file: 'config.go' },
  { chapter: 'Go Ch 6: Goroutines', topic: 'Worker Pool Spawner', varName: 'workers', file: 'workers.go' },
  { chapter: 'Go Ch 7: Channels & Select', topic: 'Event Bus Channel', varName: 'bufSize', file: 'bus.go' },
  { chapter: 'Go Ch 8: HTTP Servers', topic: 'Healthcheck Handler', varName: 'statusOk', file: 'server.go' },
  { chapter: 'Go Ch 9: Interfaces', topic: 'Renderer Interface', varName: 'fpsCap', file: 'renderer.go' },
  { chapter: 'Go Ch 10: Production Go Systems', topic: 'Microservice Router', varName: 'timeout', file: 'router.go' },
];

const WEB_TOPICS: LangTopic[] = [
  { chapter: 'Web Ch 1: Semantic HTML5', topic: 'Hero Banner Markup', varName: 'heroTitle', file: 'index.html' },
  { chapter: 'Web Ch 2: Flexbox Layouts', topic: 'Navbar Alignment', varName: 'navGap', file: 'styles.css' },
  { chapter: 'Web Ch 3: CSS Grid & Liquid Glass', topic: 'Glass Card Blur', varName: 'glassBlur', file: 'glass.css' },
  { chapter: 'Web Ch 4: DOM Selectors', topic: 'HUD Counter Binding', varName: 'xpBadge', file: 'hud.js' },
  { chapter: 'Web Ch 5: Event Listeners', topic: 'Keyboard Shortcut Hook', varName: 'comboKey', file: 'keys.js' },
  { chapter: 'Web Ch 6: ES6 Arrow & Destructuring', topic: 'State Selector', varName: 'userRank', file: 'store.js' },
  { chapter: 'Web Ch 7: Async Fetch APIs', topic: 'Leaderboard Fetcher', varName: 'topScore', file: 'api.js' },
  { chapter: 'Web Ch 8: LocalStorage State', topic: 'Progress Persister', varName: 'savedXp', file: 'persist.js' },
  { chapter: 'Web Ch 9: Canvas 2D Animation', topic: 'Particle Burst Loop', varName: 'sparkVel', file: 'canvas.js' },
  { chapter: 'Web Ch 10: Full Frontend Systems', topic: 'Studio Dashboard App', varName: 'themeMode', file: 'app.js' },
];

const CPP_TOPICS: LangTopic[] = [
  { chapter: 'C++ Ch 1: std::cout & Types', topic: 'Console Diagnostics', varName: 'FrameRate', file: 'Main.cpp' },
  { chapter: 'C++ Ch 2: References & Pointers', topic: 'Weapon Ref Binding', varName: 'AmmoRef', file: 'Weapon.cpp' },
  { chapter: 'C++ Ch 3: std::vector & Loops', topic: 'Enemy Wave Array', varName: 'WaveCount', file: 'Spawner.cpp' },
  { chapter: 'C++ Ch 4: Classes & Constructors', topic: 'Character Base Class', varName: 'MaxStamina', file: 'Hero.h' },
  { chapter: 'C++ Ch 5: Smart Pointers', topic: 'Asset Unique Pointer', varName: 'MeshPtr', file: 'Assets.cpp' },
  { chapter: 'C++ Ch 6: Unreal UPROPERTY', topic: 'Exposed Blueprint Stat', varName: 'JumpPower', file: 'Hero.h' },
  { chapter: 'C++ Ch 7: AActor::Tick Gameplay', topic: 'DeltaTime Movement', varName: 'MoveSpeed', file: 'Hero.cpp' },
  { chapter: 'C++ Ch 8: FVector & Physics', topic: 'Impulse Launch Vector', varName: 'ImpulseZ', file: 'Physics.cpp' },
  { chapter: 'C++ Ch 9: Delegates & Events', topic: 'OnDamage Broadcast', varName: 'HitDamage', file: 'Combat.cpp' },
  { chapter: 'C++ Ch 10: Senior Engine C++', topic: 'Subsystem Tick Manager', varName: 'TickRate', file: 'Manager.cpp' },
];

function buildLanguageLessons(lang: CodingLanguage, topics: LangTopic[]): Lesson[] {
  const lessons: Lesson[] = [];
  const prefix = `code-${lang}`;

  const bossByLang: Record<CodingLanguage, { name: string; title: string; taunt: string }> = {
    python: { name: 'Pythonic Basilisk', title: 'Serpent of Clean Syntax', taunt: 'Refactor every line cleanly without touching the mouse!' },
    go: { name: 'Goroutine Leviathan', title: 'Concurrency Titan', taunt: 'Zero deadlocks, zero wasted keystrokes!' },
    web: { name: 'DOM Phantom', title: 'Wraith of the Browser', taunt: 'Ship pixel-perfect web code at blazing speed!' },
    cpp: { name: 'Segfault Dragon', title: 'Guardian of Memory', taunt: 'Master C++ refactoring or face a core dump!' },
  };

  for (let i = 0; i < 220; i++) {
    const levelNum = i + 1;
    const t = topics[i >= 200 ? Math.floor((i - 200) / 2) : Math.floor(i / 10) % topics.length];
    const stage = i >= 200 ? 21 + i % 2 : i % 10 + (i >= 100 ? 11 : 1);
    const isBoss = levelNum % 10 === 0;
    const b = bossByLang[lang];
    const v = `${t.varName}_${stage}`;
    const commentPrefix = lang === 'python' ? '#' : '//';
    const monacoLang =
      lang === 'python'
        ? 'python'
        : lang === 'go'
        ? 'go'
        : lang === 'cpp'
        ? 'cpp'
        : t.file.endsWith('.html')
        ? 'html'
        : t.file.endsWith('.css')
        ? 'css'
        : 'javascript';

    const challenges: CodingChallenge[] = [
      // Challenge 1: Move misplaced line up
      {
        id: `${prefix}-${levelNum}-c1`,
        track: 'coding',
        title: `Reorder ${v} (${t.topic})`,
        instruction: `Use Alt + Up Arrow to move the \`${v}\` declaration above its usage.`,
        shortcutTokens: ['Alt', 'Up'],
        hint: 'Your cursor is on line 3. Press Alt + ↑ to move it above line 2.',
        xp: 22,
        initialFile: {
          filename: t.file,
          language: monacoLang === 'html' || monacoLang === 'css' ? 'javascript' : monacoLang,
          initialCursorLine: 3,
          initialCursorColumn: 3,
          code:
            lang === 'python'
              ? `def run_stage_${levelNum}():\n  total = ${v} * 2\n  ${v} = ${50 + stage * 5}\n  return total`
              : lang === 'go'
              ? `func runStage${levelNum}() int {\n  total := ${v} * 2\n  ${v} := ${50 + stage * 5}\n  return total\n}`
              : lang === 'cpp'
              ? `int RunStage${levelNum}() {\n  int total = ${v} * 2;\n  int ${v} = ${50 + stage * 5};\n  return total;\n}`
              : `function runStage${levelNum}() {\n  const total = ${v} * 2;\n  const ${v} = ${50 + stage * 5};\n  return total;\n}`,
        },
        validate: (s) => {
          const declIdx = s.lines.findIndex(
            (l) => l.includes(v) && l.includes(String(50 + stage * 5))
          );
          const useIdx = s.lines.findIndex((l) => l.includes('* 2'));
          return declIdx !== -1 && useIdx !== -1 && declIdx < useIdx;
        },
      },
      // Challenge 2: Toggle comment
      {
        id: `${prefix}-${levelNum}-c2`,
        track: 'coding',
        title: `Comment Debug Output (${lang.toUpperCase()})`,
        instruction: 'Use Mod + / to comment out the noisy debug line on line 2.',
        shortcutTokens: ['Mod', '/'],
        hint: 'Press Ctrl + / (Windows/Linux) or ⌘ + / (macOS) on line 2.',
        xp: 22,
        initialFile: {
          filename: t.file,
          language: monacoLang === 'html' || monacoLang === 'css' ? 'javascript' : monacoLang,
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code:
            lang === 'python'
              ? `def debug_step():\n  print("DEBUG ${v}")\n  return True`
              : lang === 'go'
              ? `func debugStep() {\n  fmt.Println("DEBUG ${v}")\n}`
              : lang === 'cpp'
              ? `void DebugStep() {\n  std::cout << "DEBUG ${v}" << std::endl;\n}`
              : `function debugStep() {\n  console.log("DEBUG ${v}");\n}`,
        },
        validate: (s) =>
          s.lines.some((l) => l.trim().startsWith(commentPrefix) && l.includes(`DEBUG ${v}`)),
      },
      // Challenge 3: Duplicate line
      {
        id: `${prefix}-${levelNum}-c3`,
        track: 'coding',
        title: `Duplicate ${t.topic} Entry`,
        instruction: 'Use Shift + Alt + Down Arrow to duplicate line 2.',
        shortcutTokens: ['Shift', 'Alt', 'Down'],
        hint: 'Press Shift + Alt + ↓ to clone line 2 onto line 3.',
        xp: 25,
        initialFile: {
          filename: t.file,
          language: monacoLang === 'html' || monacoLang === 'css' ? 'javascript' : monacoLang,
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code:
            lang === 'python'
              ? `items = [\n  "${v}",\n]`
              : lang === 'go'
              ? `items := []string{\n  "${v}",\n}`
              : lang === 'cpp'
              ? `std::vector<std::string> items = {\n  "${v}",\n};`
              : `const items = [\n  "${v}",\n];`,
        },
        validate: (s) => s.lines.filter((l) => l.includes(`"${v}"`)).length >= 2,
      },
      // Challenge 4: Delete obsolete line
      {
        id: `${prefix}-${levelNum}-c4`,
        track: 'coding',
        title: 'Delete Obsolete Variable (Mod+Shift+K)',
        instruction: `Use Mod + Shift + K to delete the unused \`old_${v}\` line.`,
        shortcutTokens: ['Mod', 'Shift', 'K'],
        hint: 'Press Ctrl + Shift + K (or ⌘ + Shift + K) on line 2.',
        xp: 25,
        initialFile: {
          filename: t.file,
          language: monacoLang === 'html' || monacoLang === 'css' ? 'javascript' : monacoLang,
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code:
            lang === 'python'
              ? `def cleanup():\n  old_${v} = 0\n  return True`
              : lang === 'go'
              ? `func cleanup() bool {\n  old_${v} := 0\n  return true\n}`
              : lang === 'cpp'
              ? `bool Cleanup() {\n  int old_${v} = 0;\n  return true;\n}`
              : `function cleanup() {\n  const old_${v} = 0;\n  return true;\n}`,
        },
        validate: (s) => !s.code.includes(`old_${v}`),
      },
    ];

    if (i >= 100) {
      const [move, debug, list, cleanup] = challenges;
      move.initialFile.initialCursorLine = 2;
      move.title = 'Move the calculation below its inputs';
      move.instruction = 'Use Alt + Down to move total below the declaration of ' + v + '.';
      move.shortcutTokens = ['Alt', 'Down'];
      move.hint = 'Start on line 2 and move the calculation down one line.';
      const original = debug.initialFile.code;
      debug.initialFile.code = original.replace('\n  ', '\n  ' + commentPrefix + ' ');
      debug.title = 'Restore diagnostic output';
      debug.instruction = 'Uncomment the diagnostic on line 2 using Mod + /.';
      debug.hint = 'Toggle the existing comment once to restore the log.';
      debug.validate = state => state.code.replace(/\s/g,'') === original.replace(/\s/g,'');
      const lines = list.initialFile.code.split('\n');
      const target = i >= 200 ? 4 : 3;
      if (i >= 200) {
        lines.splice(1, 1, lines[1].replace(v,'baseline'), lines[1], lines[1].replace(v,'fallback'));
        challenges.reverse();
      }
      const unique = lines.join('\n');
      lines.splice(target-1, 0, lines[target-2]);
      list.initialFile.code = lines.join('\n');
      list.initialFile.initialCursorLine = target;
      list.title = 'Remove a duplicate entry';
      list.instruction = 'Delete the repeated item on line ' + target + '. Preserve the rest of the collection.';
      list.hint = 'Use Mod + Shift + K on the second copy.';
      list.shortcutTokens = ['Mod','Shift','K'];
      list.validate = state => state.code.trim().replace(/\r/g,'') === unique;
      const kept = cleanup.initialFile.code.split('\n').filter((_,n)=>n!==1);
      cleanup.validate = state => state.code.trim().replace(/\r/g,'') === kept.join('\n');
    }

    lessons.push({
      id: `${prefix}-${levelNum}`,
      track: 'coding',
      unitNumber: Math.floor(i / 10) + 1,
      unitTitle: i >= 200 ? 'Code review' : i >= 100 ? 'Refactoring · ' + t.chapter : t.chapter,
      tier: getLessonTier(Math.min(249, levelNum - 1)),
      isBoss,
      bossMeta: isBoss
        ? {
            name: b.name,
            title: b.title,
            timeLimitSec: 90,
            bonusXp: 130,
            taunt: b.taunt,
          }
        : undefined,
      title: isBoss ? `BOSS LV ${levelNum}: ${b.name}` : `Lv ${levelNum}: ${i >= 200 ? "Review · " : i >= 100 ? "Refactor · " : ""}${t.topic} #${stage}`,
      subtitle: `${t.chapter} — ${t.file}`,
      estimatedMinutes: 3,
      challenges,
    });
  }

  // Pair multi-cursor edits with a cleanup pass. Keep earlier level IDs stable.
  const names = ['score','shield','duration','capacity','balance','distance','speed','damage','energy','retries'];
  names.forEach((name, index) => {
    const n = 221 + index;
    const id = prefix + '-' + n;
    const filename = name + '.' + {python:'py',go:'go',web:'js',cpp:'cpp'}[lang];
    const language = lang === 'web' ? 'javascript' : lang;
    const rename = (variant:number): CodingChallenge => {
      const old = variant ? 'tmp' : 'val';
      const replacement = variant ? name + 'Limit' : name;
      const start = {python:'', web:'let ', go:'', cpp:'int '}[lang];
      const end = lang==='web'||lang==='cpp' ? ';' : '';
      const assign = lang==='go' ? ' := ' : ' = ';
      const lines = [start+old+assign+(index+3)+end, old+' += '+(index+1)+end];
      if (variant) lines.push(old+' *= 2'+end);
      if (index>=5) lines.push(old+' -= 1'+end);
      const code = lines.join('\n');
      const expected = code.replaceAll(old,replacement);
      return {
        id:id+'-rename-'+variant, track:'coding',title:'Rename '+old+' to '+replacement,
        instruction:'Select all '+lines.length+' occurrences of '+old+' with Mod + D, then type '+String.fromCharCode(96)+replacement+String.fromCharCode(96)+'. Keep the calculations intact.',
        shortcutTokens:['Mod','D'],xp:40,
        hint:'Start on '+old+'. Press Ctrl+D (Cmd+D on Mac) '+lines.length+' times, then type '+replacement+' once.',
        initialFile:{filename,language,code,initialCursorLine:1,initialCursorColumn:start.length+1},
        validate:state=>state.code.replace(/\s/g,'')===expected.replace(/\s/g,'')
      };
    };
    lessons.push({id,track:'coding',title:'Lv '+n+': Refactor '+name+' with multiple cursors',
      subtitle:'Rename variables across a calculation without changing the logic.',
      unitNumber:23,unitTitle:'Multi-cursor refactoring',tier:getLessonTier(n-1),estimatedMinutes:4,
      challenges:[rename(0),rename(1)]});
  });

  // Review the same calculation in three passes, preserving the correct operations.
  const reviews=[
    ['Store credit','credit',12,'+= 8','*= 2','Spend the bonus before doubling the balance.',40],
    ['Damage resistance','damage',20,'-= 4','*= 3','Subtract armor before applying the attack multiplier.',48],
    ['Shipping cost','cost',7,'*= 5','+= 3','Charge for five boxes, then add one delivery fee.',38],
    ['Motion replay','ticks',10,'*= 4','-= 6','Convert frames to ticks, then trim six ticks.',34],
    ['Inventory audit','stock',18,'+= 6','*= 2','Receive six items before cloning inventory.',48]
  ] as const;
  reviews.forEach(([title,name,value,first,second,why,total],i)=>{
    const id=prefix+'-'+(231+i);
    const filename=name+'.'+{python:'py',go:'go',web:'js',cpp:'cpp'}[lang];
    const language=lang==='web'?'javascript':lang;
    const start={python:'',go:'',cpp:'int ',web:'let '}[lang];
    const end=lang==='web'||lang==='cpp'?';':'';
    const lines=[start+name+(lang==='go'?' := ':' = ')+value+end,name+' '+first+end,name+' '+second+end];
    const target=lines.join('\n');
    const step=(n:number,label:string,instruction:string,keys:string[],code:string,line:number,col=1):CodingChallenge=>({
      id:id+'-'+n,title:label,track:'coding',instruction,shortcutTokens:keys,
      hint:why+' The final value should be '+total+'. Use '+keys.join(' + ')+' on line '+line+'.',xp:45,
      initialFile:{filename,language,code,initialCursorLine:line,initialCursorColumn:col},
      validate:s=>s.code.replace(/\r/g,'').trimEnd()===target
    });
    const quote=String.fromCharCode(96);
    lessons.push({id,title:'Lv '+(231+i)+': '+title,track:'coding',unitTitle:'Code review lab',unitNumber:24,
      subtitle:why,estimatedMinutes:5,tier:getLessonTier(230+i),challenges:[
        step(1,'Fix the operation order',why+' Move line 3 up one line with Alt + Up.',['Alt','Up'],[lines[0],lines[2],lines[1]].join('\n'),3),
        step(2,'Remove a temporary override','Delete the reset on line 3 with Mod + Shift + K. Preserve both calculations.',['Mod','Shift','K'],[lines[0],lines[1],name+' = 0'+end,lines[2]].join('\n'),3),
        step(3,'Name the result','Select all three uses of tmp with Mod + D, then type '+quote+name+quote+'.',['Mod','D'],target.replaceAll(name,'tmp'),1,start.length+1)
      ]});
  });

  return lessons;
}

export const PYTHON_LESSONS: Lesson[] = [...buildLanguageLessons('python', PY_TOPICS), ...functionLabs('python')];
export const GO_LESSONS: Lesson[] = [...buildLanguageLessons('go', GO_TOPICS), ...functionLabs('go')];
export const WEB_LESSONS: Lesson[] = [...buildLanguageLessons('web', WEB_TOPICS), ...functionLabs('web')];
export const CPP_LESSONS: Lesson[] = [...buildLanguageLessons('cpp', CPP_TOPICS), ...functionLabs('cpp')];

export const ALL_LANGUAGE_CODING_LESSONS: Lesson[] = [
  ...PYTHON_LESSONS,
  ...GO_LESSONS,
  ...WEB_LESSONS,
  ...CPP_LESSONS,
];

export function getCodingLessonsByLanguage(lang: CodingLanguage): Lesson[] {
  switch (lang) {
    case 'python':
      return PYTHON_LESSONS;
    case 'go':
      return GO_LESSONS;
    case 'web':
      return WEB_LESSONS;
    case 'cpp':
      return CPP_LESSONS;
    default:
      return PYTHON_LESSONS;
  }
}
