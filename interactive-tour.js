(()=> {
 const KEY='chnowan9os-tour-completed-v1';
 const steps=[
  {s:'#budget-dashboard',t:'الميزانية المرصودة 💰',d:'هنا تكتب قداش خصّصت للقضية بالدينار والمليم. الأرقام تتحدّث وحدها كل ما تزيد سلع أو تسجّل مشتريات.'},
  {s:'#add-item-form',t:'زيد حاجة للقفة 🛒',d:'اكتب اسم السلعة والسوم، اختار التصنيف والأولوية، وبعد اضغط على زر الإضافة. تنجم تزيد الضروريات قبل الاختيارات.'},
  {s:'#presets-container',t:'إضافات سريعة ⚡',d:'هنا تلقى سلع تونسية جاهزة. لمسة واحدة تزيد السلعة للقائمة، وتنجم تراجع سومها بعد.'},
  {s:'#grocery-list-container',t:'قائمة القضية 📋',d:'هنا تلقى السلع اللي أضفتهم. راجع الأسعار والكميات، وعلّم السلعة كمشتراة كي تقضيها باش يتحدّث المصروف الفعلي.'},
  {s:'#sort-priority-btn',t:'رتّب حسب الأولوية 🎯',d:'استعمل الترتيب باش تظهر الحاجات الضرورية قبل الاختيارية، وركّز على المهم قبل الكماليات.'},
  {s:'#toggle-stats-btn',t:'إحصائيات المصروف 📊',d:'اضغط هنا باش تفتح توزيع المصروف حسب التصنيفات وتفهم وين ماشية فلوس القضية.'},
  {s:'#open-change-calc-btn',t:'حاسبة الصرف 💵',d:'أدخل قيمة الفاتورة وقدّاش خلّصت، والتطبيق يحسبلك قداش يلزم يرجعلك صرف.'},
  {s:'#open-templates-btn',t:'القوائم الجاهزة 📑',d:'استعمل القوالب باش تعاود تضيف قائمة متكررة من غير ما تكتب كل شيء من جديد.'},
  {s:'#whatsapp-share-btn',t:'مشاركة القائمة 📲',d:'تنجم تبعث تفاصيل القائمة على واتساب. راجع المعطيات قبل المشاركة.'},
  {s:'#heritage-bottom-nav',t:'أدوات التطبيق 🧰',d:'من الشريط هذا توصل لبقية أدوات تنظيم الدار والميزات الإضافية. افتح كل أداة وقت تحتاجها.'},
  {s:'#open-backup-btn',t:'النسخ الاحتياطي 💾',d:'احفظ نسخة من بياناتك واسترجعها وقت تبدّل الهاتف أو المتصفح. احتفظ بالملف في مكان آمن.'},
  {s:'#app-user-guide',t:'الدليل الكامل 📘',d:'وهنا تلقى الشرح المكتوب المفصّل. تنجم ترجع للجولة التفاعلية في أي وقت من الزر الموجود في هذا القسم.'}
 ];
 let n=0,on=false,target=null,shade=null,panel=null;
 const shown=e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
 function build(){
  if(shade)return;
  shade=document.createElement('div');shade.id='tour-backdrop';
  panel=document.createElement('section');panel.id='tour-card';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-live','polite');
  panel.innerHTML='<div class="tour-kicker" id="tour-count"></div><h3 id="tour-title"></h3><p id="tour-text"></p><div id="tour-progress"><span></span></div><div class="tour-actions"><button type="button" id="tour-prev">السابق</button><button type="button" id="tour-skip">تخطّي الجولة</button><button type="button" id="tour-next">التالي</button></div>';
  document.body.append(shade,panel);
  panel.querySelector('#tour-next').onclick=()=>n<steps.length-1?(n++,showStep()):end();
  panel.querySelector('#tour-prev').onclick=()=>{if(n>0){n--;showStep()}};
  panel.querySelector('#tour-skip').onclick=end;
  document.addEventListener('keydown',e=>{if(on&&e.key==='Escape')end()});
 }
 function showStep(){
  const step=steps[n];let el=document.querySelector(step.s);
  if(!shown(el))el=el?.closest('section')||document.querySelector('#app-container');
  if(!el){if(n<steps.length-1){n++;showStep()}else end();return}
  if(target)target.classList.remove('tour-spotlight');
  target=el;target.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
  setTimeout(()=>{
   if(!on)return;target.classList.add('tour-spotlight');
   panel.querySelector('#tour-count').textContent='جولة تعريفية • '+(n+1)+' من '+steps.length;
   panel.querySelector('#tour-title').textContent=step.t;panel.querySelector('#tour-text').textContent=step.d;
   panel.querySelector('#tour-prev').disabled=n===0;panel.querySelector('#tour-prev').style.opacity=n===0?'.45':'1';
   panel.querySelector('#tour-next').textContent=n===steps.length-1?'إنهاء الجولة ✓':'التالي ←';
   panel.querySelector('#tour-progress span').style.width=((n+1)/steps.length*100)+'%';
  },240);
 }
 function start(){
  if(on)return;
  const app=document.querySelector('#app-container');if(!app||app.classList.contains('hidden'))return;
  build();n=0;on=true;shade.classList.add('is-open');panel.hidden=false;showStep();
 }
 window.Chnowan9osTour={start};
 function end(){
  on=false;if(target)target.classList.remove('tour-spotlight');target=null;
  if(shade)shade.classList.remove('is-open');if(panel)panel.hidden=true;
  try{localStorage.setItem(KEY,'1')}catch(_){}
 }
 function addReplay(){
  const guide=document.querySelector('#app-user-guide');if(!guide||guide.querySelector('#start-interactive-tour'))return;
  const b=document.createElement('button');b.type='button';b.id='start-interactive-tour';b.textContent='✨ ابدأ الجولة التفاعلية من جديد';b.onclick=start;guide.appendChild(b);
 }
 function init(){
  const app=document.querySelector('#app-container');if(!app)return;
  const obs=new MutationObserver(()=>{
   addReplay();
   if(!app.classList.contains('hidden')){try{if(localStorage.getItem(KEY)!=='1'&&!on)setTimeout(start,900)}catch(_){}}
   else if(on)end();
  });
  obs.observe(app,{attributes:true,attributeFilter:['class']});addReplay();
  if(!app.classList.contains('hidden')){try{if(localStorage.getItem(KEY)!=='1')setTimeout(start,900)}catch(_){}}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
