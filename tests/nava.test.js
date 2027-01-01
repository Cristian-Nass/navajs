import {JSDOM} from 'jsdom';
import * as runtime from 'navajs';
import {compile,NavaError} from 'navajs/compiler';

import X from './examples.js';
const N={runtime,NavaError,compile:(s,_,o)=>compile(s,o)},acorn=null;
const d=new JSDOM('<div id=a></div>');global.document=d.window.document;global.wait=ms=>new Promise(r=>setTimeout(r,ms));
const A=document.getElementById('a'),tick=(ms=5)=>wait(ms);let bad=0;
const ok=(n,c)=>{if(!c)bad++;console.log(c?'ok  ':'FAIL',n,c?'':A.innerHTML)};
const run=s=>{const r=N.compile(s,acorn,{loose:true});return N.runtime.mount(new Function('$',r.code+'\nreturn '+r.main)(N.runtime),A)};
const err=(n,s,re)=>{try{N.compile(s,acorn,{loose:true});ok(n,false)}catch(e){ok(n+' -> '+e.message,e instanceof N.NavaError&&re.test(e.message))}};
const click=t=>[...A.querySelectorAll('button')].find(b=>b.textContent===t).click();
const type=(e,v)=>{e.value=v;e.dispatchEvent(new d.window.Event('input'))};
(async()=>{
 const E=Object.values(X);
 let s=run(E[0]);click('More');click('More');await tick();ok('counter',A.textContent.includes('2Double is 4'));s();
 s=run(E[1]);ok('todo start',A.textContent.includes('1 left'));type(A.querySelector('form input'),'Test');A.querySelector('form').dispatchEvent(new d.window.Event('submit',{cancelable:true}));await tick();
 ok('todo add',A.textContent.includes('Test')&&A.textContent.includes('2 left')&&A.querySelector('form input').value==='');
 let c=A.querySelectorAll('[type=checkbox]')[2];c.click();await tick();ok('todo toggle',A.textContent.includes('1 left')&&A.querySelectorAll('.done').length===2);s();
 s=run(E[2]);ok('pending',A.textContent.includes('Loading 1'));click('User 2');await tick(1300);ok('race: last wins',A.querySelector('h2')?.textContent==='Omid');
 click('User 3');await tick(1300);ok('failed',A.textContent.includes('not found'));click('Try again');await tick();ok('reload',A.textContent.includes('Loading 3'));s();
 s=run(E[3]);click('Fast');await tick(700);const v=+A.querySelector('h2').textContent;ok('connect reconnect '+v,v>=2&&v<=4);ok('watch',A.textContent.includes('now 200 ms'));s();
 s=run('component A{ state l=[{n:1},{n:2},{n:3}] state on=true view{ button onclick={l.reverse()} "r" button onclick={l.splice(1,1)} "s" button onclick={on=!on} "t" if {on} { each {l} as x { b "{x.n}" if {x.n>1} { i "+" } } } else { u "off" } } }');
 const t=()=>A.textContent.slice(3);ok('each',t()==='12+3+');click('r');await tick();ok('reverse',t()==='3+2+1');click('s');await tick();ok('splice',t()==='3+1');click('t');await tick();ok('else',t()==='off');click('t');await tick();ok('back',t()==='3+1');s();
 s=run('component A{ state n=1 state o={a:1} fn f(){ const g=n=>n+1; const {a}=o; const q={n}; { let n=5; o.a=g(n) } n=q.n+a } view{ button onclick={f()} "b" p "{n} {o.a}" } }');click('b');await tick();ok('shadowing',A.querySelector('p').textContent==='2 6');s();
 { const S=N.runtime,o=S.state({title:'a',done:false,tags:[1,2,3]});let c=[0,0,0,0];
  S.effect(()=>{o.value.title;c[0]++});S.effect(()=>{o.value.done;c[1]++});S.effect(()=>{o.value.tags.join();c[2]++});S.effect(()=>{Object.keys(o.value);c[3]++});
  o.value.done=true;await tick();ok('per-property '+c,c.join()==='1,2,1,1');o.value.tags.push(4);await tick();ok('push '+c,c.join()==='1,2,2,1');
  o.value.tags.length=1;await tick();ok('truncate '+c,c.join()==='1,2,3,1');o.value.x=1;await tick();delete o.value.x;await tick();ok('keys '+c,c.join()==='1,2,3,3'); }
 { // random list edits must always match the data
  s=run('component A{ state l=[1,2,3,4,5,6,7,8] state k=9 fn go(event){ l = event.detail } view{ p onclick={go} { each {l} as x { b "{x}," } } } }');let good=true;
  for(let q=0;q<300;q++){const n=[...Array(12).keys()].filter(()=>Math.random()<.6).sort(()=>Math.random()-.5);A.querySelector('p').dispatchEvent(new d.window.CustomEvent('click',{detail:n}));await Promise.resolve();await Promise.resolve();if(A.textContent!==n.map(x=>x+',').join(''))good=false}
  ok('300 random reorders',good);s(); }
 s=run('component Card(title){ state open=true view { section { button onclick={open=!open} "{title}" if {open} { children } } } } component P { state n=1 view { Card title="T{n}" { p "in {n}" button onclick={n+=1} "+" } Card title="empty" } }');
 ok('children',A.textContent==='T1in 1+empty');click('+');await tick();ok('children live',A.textContent==='T2in 2+empty');click('T2');await tick();click('T2');await tick();ok('children toggle',A.textContent==='T2in 2+empty');s();
 { let e=null;globalThis.reportError=x=>e=x;s=run('component C { view { p "x" } } component P { view { C { b "lost" } i "rest" } }');ok('lost children: '+e?.message,/children/.test(e?.message)&&A.textContent==='rest');s();delete globalThis.reportError; }
 { const v=x=>'component A { state n=0 view { '+x+' } }';err('attr after text',v('h1 "Hi" class="a"'),/h1 class/);err('semicolon',v('h1 "Hi";'),/;/);err('jsx',v('<h1>'),/< >/);err('bare value',v('{n}'),/count/);err('onClick',v('button onClick={n=1} "x"'),/onclick/);err('className',v('p className="x"'),/class/);
 const M=(q)=>{try{const z=N.compile(q,acorn);return z.main+'/'+z.exported}catch(e){return e.message}},C=n=>'component '+n+' { view { p "x" } } ';
 ok('export one',M('export '+C('A')+C('B'))==='A/A');ok('export two',M('export '+C('A')+'export '+C('B'))==='null/A,B');ok('single',M(C('A'))==='A/A');ok('ambiguous: '+M(C('A')+C('B')),/export/.test(M(C('A')+C('B')))); }
 global.LOG=[];s=run('component A { state box=null state on=true connect { if (!box) return; LOG.push("+"+box.tagName); cleanup { LOG.push("-") } } view { button onclick={on=!on} "b" if {on} { section ref={box} { svg viewBox="0 0 1 1" { path d="M0 0" } } } } }');await tick();
 ok('ref',LOG.join()==='+SECTION');ok('svg',A.querySelector('path').namespaceURI.endsWith('svg')&&A.querySelector('svg').getAttribute('viewBox')==='0 0 1 1');click('b');await tick();ok('ref removed',LOG.join()==='+SECTION,-');s();
 s=run('component C(pick){ view { button onclick={pick(5)} "x" } } component P { state n=1 view { C pick={v => n = v} b "{n}" } }');click('x');await tick();ok('callback prop',A.querySelector('b').textContent==='5');s();
 s=run('component C(a, b) { view { p "{a}{b || "none"}" } } component P { view { C a="x" } }');ok('missing prop',A.textContent==='xnone');s();
 { global.IMP=[{n:1},{n:2},{n:3}];const src='component A { state p = IMP[0] state l = IMP state k = 2 derived few = l.filter(x => x.n > 1) fn eq(a,b){ return a===b } view { p "{IMP[0] === p} {p === IMP[0]} {IMP[1] !== p} {(IMP[1]) === (p)} {IMP.indexOf(p)} {l.indexOf(IMP[2])} {few.includes(IMP[1])} {l.includes(p)} {"abc".includes("b" + "")} {"k2".includes(String(k))} {l?.includes(p)} {eq(IMP[0],p)} {k===2&&p===IMP[0]} {(p===IMP[0])===(p===p)} {IMP.findIndex(x=>x===p)} {typeof p === "object"} {[1,k].includes(k)} {l.lastIndexOf(IMP[0])}" button onclick={p = IMP[1]} "x" } }';
 s=run(src);const T=()=>A.querySelector('p').textContent;ok('identity '+T(),T()==='true true true false 0 2 true true true true true true true true 0 true true 0');click('x');await tick();ok('identity follows '+T(),T().startsWith('false false false true 1 2'));s();
 s=run('component A { state sel = null state l = [{n:1},{n:2}] view { each {l} as x { button class={x === sel ? "on" : ""} onclick={sel = x} "{x.n}" } u "{l.includes(sel)}" } }');click('2');await tick();ok('select in each',A.querySelector('.on')?.textContent==='2'&&A.querySelector('u').textContent==='true');s(); }
 const w=b=>`component A { state n = 0 derived d = n*2 ${b} view { p "x" } }`;
 err('watch loop',w('watch n { n += 1 }'),/loop/);err('derived write',w('derived z = n++'),/derived/);err('assign derived',w('fn f(){ d = 1 }'),/state/);
 const L=/Infinite loop/;
 err('two watches',w('state m=0 watch n { m=n } watch m { n=m }'),L);err('via fn',w('fn f(){ g() } fn g(){ n=1 } watch n { f() }'),L);err('via derived',w('state m=0 watch d { m=d } watch m { n=m }'),L);
 err('connect self',w('connect { n += 1; cleanup { } }'),L);err('load self',w('load u = go() fn go(){ n += 1; return n }').replace('p "x"','when u { pending{} failed{} ready{} }'),L);err('derived pair',w('derived a = b derived b = a'),L);
 err('watch push',w('state l=[] watch l { l.push(1) }'),/loop/);err('derived sort',w('state l=[] derived s = l.sort()'),/derived/);
 for(const [q,c] of [['fn as callback','fn tick(){ n += 1 } connect { const t=setInterval(tick,9); cleanup{clearInterval(t)} }'],['write only','state m=0 watch n { m = n }'],['timer','connect { const t=setInterval(()=>n+=1,9); cleanup{clearInterval(t)} }'],['set in connect','connect { n = 1; cleanup { } }'],['after await','load u = go() fn go(){ await 1; n += 1 }'],['copy sort','state l=[] derived s = [...l].sort()'],['chain','state m=0 state k=0 watch n { m=n } watch m { k=m }']]){try{N.compile(w(c).replace('p "x"',c.includes('load')?'when u { pending{} failed{} ready{} }':'p "x"'),acorn);ok('allowed: '+q,true)}catch(e){ok('allowed: '+q+' '+e.message,false)}}
 { let msg='';const h=e=>msg=e.message;process.once('uncaughtException',h);const S=N.runtime;const a=S.state(0);S.effect(()=>{a.value=a.value+1});await tick(20);process.off('uncaughtException',h);ok('runtime guard: '+msg,/stopped/.test(msg)); }
 err('no cleanup',w('connect { setInterval(()=>{},1) }'),/cleanup/);err('unhandled load',w('load u = fetch("/")'),/pending/);err('unknown',w('effect { }'),/Unknown/);err('bad js',w('state q = ]'),/JavaScript/);
 console.log(bad?bad+' checks failed':'All checks passed');process.exit(bad?1:0)
})();
