/* Chnowan9os — Home tools: pantry, meal planner, purchase ledger, bills, reports, offline status, quick view. */
(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const h = (tag, props={}, ...children) => {
  const el=document.createElement(tag);
  for (const [k,v] of Object.entries(props)) {
    if (k==='class') el.className=v;
    else if (k.startsWith('on') && typeof v==='function') el.addEventListener(k.slice(2).toLowerCase(),v);
    else if (k==='text') el.textContent=v;
    else el.setAttribute(k,String(v));
  }
  for (const child of children) if(child) el.append(child.nodeType?child:document.createTextNode(String(child)));
  return el;
};
const btn=(label,fn,cls='hn-btn')=>h('button',{type:'button',class:cls,onclick:fn},label);
const field=(placeholder,type='text')=>h('input',{type,placeholder,class:'hn-field'});
const today=()=>new Date().toISOString().slice(0,10);
const key=()=> 'homeTools_'+(state.currentUser?.id||'guest');
let data={pantry:[],meals:[],bills:[],purchases:[]};
let activeDialog=null;
const safe=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function load(){try{const row=await idbGet('meta',key());data={pantry:[],meals:[],bills:[],purchases:[],...(row?.value||{})};}catch(e){console.warn('Home tools load:',e);}}
async function save(){try{await idbPut('meta',{key:key(),value:data});}catch(e){console.error(e);showToast('تعذر حفظ بيانات أدوات الدار على الجهاز.','danger');}}
function dialog(title,body){
  activeDialog?.remove();
  const wrap=h('div',{class:'hn-overlay',role:'dialog','aria-modal':'true','aria-label':title});
  const panel=h('section',{class:'hn-dialog'},h('div',{class:'hn-dialog-head'},h('h2',{text:title}),btn('✕',()=>wrap.remove(),'hn-close')),body);
  wrap.append(panel);wrap.addEventListener('click',e=>{if(e.target===wrap)wrap.remove();});
  document.body.append(wrap);activeDialog=wrap;return wrap;
}
function card(title,desc,emoji,fn){
 const b=btn('',fn,'hn-tool-card');b.append(h('span',{class:'hn-tool-icon',text:emoji}),h('strong',{text:title}),h('small',{text:desc}),h('span',{class:'hn-card-arrow',text:'←'}));return b;
}
function pantry(){
 const name=field('اسم المنتج (مثلاً حليب)');const qty=field('الكمية');const expiry=field('تاريخ الصلاحية','date');
 const list=h('div',{class:'hn-list'});
 const render=()=>{list.replaceChildren();if(!data.pantry.length)list.append(h('p',{class:'hn-muted',text:'المخزون فارغ. زيد أول منتج.'}));
 data.pantry.forEach((p,i)=>{const days=p.expiry?Math.ceil((new Date(p.expiry+'T00:00:00')-new Date(today()+'T00:00:00'))/86400000):null;
 const status=days===null?'':days<0?'منتهي الصلاحية':days<=3?'قريب الصلاحية':'صالح';
 const row=h('div',{class:'hn-row'},h('div',{},h('b',{text:p.name}),h('small',{text:(p.qty||'')+(status?' · '+status:'')})),h('small',{text:p.expiry||''}),btn('نقص',async()=>{data.pantry.splice(i,1);await save();render();},'hn-danger'));
 if(days!==null&&days<=3)row.classList.add('hn-warning');list.append(row);});};
 const add=btn('＋ أضف للمخزون',async()=>{if(!name.value.trim())return;data.pantry.unshift({id:crypto.randomUUID(),name:name.value.trim().slice(0,80),qty:qty.value.trim().slice(0,40),expiry:expiry.value});await save();name.value=qty.value=expiry.value='';render();});
 const body=h('div',{class:'hn-stack'},h('p',{class:'hn-muted',text:'تابع الكميات وتواريخ الصلاحية. التنبيه يظهر داخل التطبيق عند فتح المخزون.'}),h('div',{class:'hn-form-grid'},name,qty,expiry),add,list);
 dialog('📦 مخزون الدار',body);render();
}
const mealIdeas=[
 {name:'كسكسي بالخضرة',items:['كسكسي','جزر','بطاطا','قرع','حمص']},
 {name:'مقرونة بالطماطم',items:['مقرونة','طماطم معجونة','بصل','ثوم']},
 {name:'شربة',items:['لسان عصفور','طماطم معجونة','بصل','كرفس']},
 {name:'عجة',items:['بيض','طماطم','فلفل','بصل']},
 {name:'سلطة تونسية',items:['طماطم','خيار','فلفل','بصل','تن']},
 {name:'دجاج في الفرن',items:['دجاج','بطاطا','ثوم','ليمون']}
];
function mealPlanner(){
 const list=h('div',{class:'hn-list'});
 const render=()=>{list.replaceChildren();data.meals.forEach((m,i)=>list.append(h('div',{class:'hn-row'},h('div',{},h('b',{text:m.name}),h('small',{text:m.day||'وجبة الأسبوع'})),btn('حذف',async()=>{data.meals.splice(i,1);await save();render();},'hn-danger'))));};
 const select=h('select',{class:'hn-field'});['الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت','الأحد'].forEach(x=>select.add(new Option(x,x)));
 const choices=h('div',{class:'hn-choice-grid'});
 mealIdeas.forEach(m=>choices.append(btn('＋ '+m.name,async()=>{data.meals.push({name:m.name,day:select.value,items:m.items});await save();render();},'hn-choice')));
 const make=btn('كوّن قائمة المشتريات من الوجبات',()=>{const inPantry=new Set(data.pantry.map(p=>p.name.toLocaleLowerCase()));const needed=[...new Set(data.meals.flatMap(m=>m.items))].filter(n=>!inPantry.has(n.toLocaleLowerCase()));if(!data.meals.length)return showToast('اختار وجبة أو أكثر الأول.','warning');if(!needed.length)return showToast('المكونات الكل موجودة في مخزون الدار.','success');needed.forEach(n=>{if(!state.items.some(x=>x.name.toLowerCase()===n.toLowerCase()))addItem(n,0,'مواد غذائية','essential');});showToast('تضافت المكونات الناقصة للقفة.','success');},'hn-primary');
 dialog('🍲 مخطط وجبات الأسبوع',h('div',{class:'hn-stack'},h('p',{class:'hn-muted',text:'اختار الوجبات حسب أيام الأسبوع، وبعد كوّن قائمة المكونات. القائمة تتفادى تكرار نفس المكوّن.'}),select,choices,h('h3',{text:'برنامجك'}),list,make));render();
}
function purchaseLedger(){
 const list=h('div',{class:'hn-list'});
 const render=()=>{list.replaceChildren();const sorted=[...data.purchases].sort((a,b)=>b.date.localeCompare(a.date));if(!sorted.length)list.append(h('p',{class:'hn-muted',text:'ما تسجلت حتى عملية شراء بعد.'}));
 sorted.slice(0,80).forEach(p=>list.append(h('div',{class:'hn-row'},h('div',{},h('b',{text:p.store||'مغازة غير محددة'}),h('small',{text:p.date+' · '+(p.products||[]).join('، ')})),h('strong',{text:Number(p.total).toFixed(3)+' د.ت'}))));};
 const store=field('اسم المغازة');const amount=field('المبلغ بالدينار','number');amount.step='0.001';amount.min='0';
 const products=field('المنتجات (افصل بينهم بفاصلة)');const date=field('التاريخ','date');date.value=today();
 const add=btn('＋ سجّل عملية شراء',async()=>{const n=Number(amount.value);if(!Number.isFinite(n)||n<0||!amount.value)return showToast('ثبت المبلغ.','warning');data.purchases.unshift({date:date.value||today(),store:store.value.trim().slice(0,80),total:n,products:products.value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,40)});await save();amount.value=store.value=products.value='';render();showToast('تسجلت عملية الشراء.','success');},'hn-primary');
 const mark=btn('سجّل العناصر المعلّمة كمشتراة',async()=>{const bought=state.items.filter(x=>x.purchased);if(!bought.length)return showToast('علّم المنتجات اللي شريتهم من القفة.','warning');const total=bought.reduce((s,x)=>s+(Number(x.price)||0),0);data.purchases.unshift({date:today(),store:'غير محددة',total,products:bought.map(x=>x.name)});state.items=state.items.filter(x=>!x.purchased);syncApp();await save();render();showToast('تسجلت مشتريات القفة.','success');});
 dialog('🧾 سجل المشتريات',h('div',{class:'hn-stack'},h('div',{class:'hn-form-grid'},store,amount,date,products),add,mark,list));render();
}
function bills(){
 const name=field('الفاتورة (ماء، كهرباء، إنترنت...)');const amount=field('المبلغ بالدينار','number');amount.step='0.001';const due=field('تاريخ الاستحقاق','date');const list=h('div',{class:'hn-list'});
 const render=()=>{list.replaceChildren();data.bills.forEach((b,i)=>{const late=b.due&&b.due<today()&&!b.paid;const row=h('div',{class:'hn-row'},h('div',{},h('b',{text:b.name}),h('small',{text:(b.due||'بدون تاريخ')+' · '+(b.paid?'خالص':late?'فات موعده':'في الانتظار')})),h('strong',{text:Number(b.amount||0).toFixed(3)+' د.ت'}),btn(b.paid?'إلغاء الخلاص':'علّم خالص',async()=>{b.paid=!b.paid;await save();render();},'hn-secondary'),btn('حذف',async()=>{data.bills.splice(i,1);await save();render();},'hn-danger'));if(late)row.classList.add('hn-warning');list.append(row);});};
 const add=btn('＋ أضف فاتورة',async()=>{if(!name.value.trim()||!due.value)return showToast('اكتب اسم الفاتورة وتاريخها.','warning');data.bills.unshift({name:name.value.trim().slice(0,80),amount:Math.max(0,Number(amount.value)||0),due:due.value,paid:false});await save();name.value=amount.value=due.value='';render();});
 dialog('🔔 تذكير فواتير الدار',h('div',{class:'hn-stack'},h('p',{class:'hn-muted',text:'المواعيد والتنبيهات محفوظة على الجهاز. افتح التطبيق لمراجعة الفواتير القريبة والمتأخرة.'}),h('div',{class:'hn-form-grid'},name,amount,due),add,list));render();
}
function report(){
 const year=String(new Date().getFullYear());const rows=data.purchases.filter(p=>(p.date||'').startsWith(year));const months=Array.from({length:12},(_,i)=>({month:String(i+1).padStart(2,'0'),total:0,count:0}));
 rows.forEach(p=>{const m=months.find(x=>x.month===p.date.slice(5,7));if(m){m.total+=Number(p.total)||0;m.count++;}});
 const total=rows.reduce((s,p)=>s+(Number(p.total)||0),0);
 const table=h('div',{class:'hn-list'},...months.filter(m=>m.count).map(m=>h('div',{class:'hn-row'},h('span',{text:m.month+' / '+year+' · '+m.count+' عمليات'}),h('b',{text:m.total.toFixed(3)+' د.ت'}))));
 const print=btn('🖨️ طباعة / حفظ PDF',()=>{const w=window.open('','_blank');if(!w)return showToast('اسمح بفتح نافذة الطباعة.','warning');w.document.write('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>تقرير المصروف</title><style>body{font-family:Arial;padding:30px;color:#18251d}h1{color:#20583f}table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #ddd;text-align:right}</style><h1>تقرير مشتريات Chnowan9os — '+year+'</h1><h2>إجمالي المشتريات: '+total.toFixed(3)+' د.ت</h2><table><tr><th>الشهر</th><th>عدد العمليات</th><th>المجموع</th></tr>'+months.map(m=>'<tr><td>'+m.month+'</td><td>'+m.count+'</td><td>'+m.total.toFixed(3)+' د.ت</td></tr>').join('')+'</table><p>تم إنشاء التقرير من البيانات المسجلة في التطبيق.</p><script>window.onload=()=>window.print()<\/script></html>');w.document.close();});
 dialog('📈 إحصائيات سنوية وتقرير PDF',h('div',{class:'hn-stack'},h('div',{class:'hn-stat'},h('small',{text:'إجمالي مشتريات '+year}),h('strong',{text:total.toFixed(3)+' د.ت'})),table,print,h('p',{class:'hn-muted',text:'الإحصائيات مبنية على عمليات الشراء التي تسجلها في التطبيق فقط.'})));
}
function backupTools(){
 const exportBtn=btn('⬇️ تصدير بيانات أدوات الدار',()=>{const blob=new Blob([JSON.stringify({format:'chnowan9os-home-tools-v1',exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'});const a=h('a',{href:URL.createObjectURL(blob),download:'chnowan9os-home-tools-backup.json'});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
 const input=h('input',{type:'file',accept:'application/json,.json',class:'hn-field'});
 const importBtn=btn('استرجاع نسخة أدوات الدار',async()=>{const f=input.files?.[0];if(!f)return showToast('اختار ملف النسخة الأول.','warning');try{const obj=JSON.parse(await f.text());if(obj.format!=='chnowan9os-home-tools-v1'||!obj.data||!Array.isArray(obj.data.pantry)||!Array.isArray(obj.data.purchases)||!Array.isArray(obj.data.bills)||!Array.isArray(obj.data.meals))throw Error('invalid');data=obj.data;await save();showToast('تم استرجاع بيانات أدوات الدار.','success');}catch(e){showToast('الملف غير صالح أو غير متوافق.','danger');}});
 dialog('💾 نسخة احتياطية موسّعة',h('div',{class:'hn-stack'},h('p',{class:'hn-muted',text:'هذا النسخ الاحتياطي خاص بالمخزون والوجبات والفواتير وسجل المشتريات. النسخة العامة الموجودة في التطبيق تبقى مستقلة.'}),exportBtn,input,importBtn));
}
function quickView(){
 const remaining=(Number(state.budget)||0)-state.items.reduce((s,i)=>s+(Number(i.price)||0),0);
 const soon=data.pantry.filter(p=>p.expiry&&p.expiry<=new Date(Date.now()+3*86400000).toISOString().slice(0,10)).length;
 dialog('⚡ نظرة سريعة',h('div',{class:'hn-stat-grid'},h('div',{class:'hn-stat'},h('small',{text:'المتبقي في الميزانية'}),h('strong',{text:remaining.toFixed(3)+' د.ت'})),h('div',{class:'hn-stat'},h('small',{text:'منتجات المخزون'}),h('strong',{text:String(data.pantry.length)})),h('div',{class:'hn-stat'},h('small',{text:'صلاحية قريبة / منتهية'}),h('strong',{text:String(soon)})),h('div',{class:'hn-stat'},h('small',{text:'فواتير غير خالصة'}),h('strong',{text:String(data.bills.filter(b=>!b.paid).length)}))));
}
function build(){
 if($('home-tools-panel'))return;
 const main=document.querySelector('#app-container main');if(!main)return;
 const panel=h('section',{id:'home-tools-panel',class:'hn-section'});
 panel.append(h('div',{class:'hn-section-title'},h('div',{},h('span',{class:'hn-eyebrow',text:'HOME MANAGEMENT'}),h('h2',{text:'أدوات الدار'}),h('p',{text:'كل ما يلزمك لتنظيم المخزون والمصاريف والوجبات.'}))));
 const grid=h('div',{class:'hn-tools-grid'});
 grid.append(card('مخزون الدار','الكميات والصلاحية','📦',pantry),card('وجبات الأسبوع','خطط وجمّع المكونات','🍲',mealPlanner),card('سجل المشتريات','التاريخ والمبلغ والمغازة','🧾',purchaseLedger),card('تذكير الفواتير','مواعيد الماء والكهرباء','🔔',bills),card('تقرير PDF','إحصائيات السنة والطباعة','📊',report),card('نسخة احتياطية','تصدير واسترجاع أدوات الدار','💾',backupTools),card('نظرة سريعة','ميزانية ومخزون وفواتير','⚡',quickView),card('حالة دون إنترنت','حالة الاتصال والحفظ المحلي','📴',()=>dialog('📴 العمل دون إنترنت',h('div',{class:'hn-stack'},h('p',{text:navigator.onLine?'الاتصال متوفر حالياً.':'أنت دون اتصال بالإنترنت.'}),h('p',{class:'hn-muted',text:'القوائم والبيانات المحلية تبقى متاحة. مزامنة Appwrite تتطلب اتصالاً، وسيتم استكمالها عند رجوع الإنترنت.'})))));panel.append(grid);main.append(panel);
 const nav=$('heritage-bottom-nav');const more=nav?.querySelector('[data-nav="more"]');if(more)more.addEventListener('click',()=>panel.scrollIntoView({behavior:'smooth',block:'start'}));
 const status=h('div',{id:'hn-online-status',class:'hn-online',text:navigator.onLine?'متصل':'دون إنترنت'});document.body.append(status);
 window.addEventListener('online',()=>status.textContent='متصل');window.addEventListener('offline',()=>status.textContent='دون إنترنت');
}
let initializedFor=null;
async function initializeForCurrentUser(){
 if(!state.currentUser)return;
 const uid=state.currentUser.id;
 if(initializedFor===uid)return;
 initializedFor=uid;
 await load();build();
 const due=data.bills.filter(b=>!b.paid&&b.due&&b.due<=new Date(Date.now()+2*86400000).toISOString().slice(0,10));
 if(due.length)showToast('عندك '+due.length+' فاتورة تستحق قريب أو فات موعدها.','warning');
}
function start(){
 const app=$('app-container');
 if(!app)return;
 const observer=new MutationObserver(()=>{if(!app.classList.contains('hidden'))initializeForCurrentUser();});
 observer.observe(app,{attributes:true,attributeFilter:['class']});
 if(!app.classList.contains('hidden'))initializeForCurrentUser();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
