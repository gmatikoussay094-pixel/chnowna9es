/* ملف اللغات — كل سطر: [ تونسي (الأصل) , Français , English , مصري ]
   باش تصلّح ترجمة بدّل العمود متاعها برك. ما تبدّلش العمود الأول.
   {0} {1} = أرقام ولا أسماء تتعبّى وحدها، خلّيهم كيما هم. */
(() => {
const T = [
// العناوين والدخول
['شنوانقّص؟','Chnowan9os','Chnowan9os','شنوانقّص؟'],
['شنوانقّص؟ | قضية الدار والميزانية الذكية','Chnowan9os | Courses et budget','Chnowan9os | Groceries & budget','شنوانقّص؟ | طلبات البيت والميزانية'],
['إدارة قضية الدار والميزانية والمشتريات','Gestion des courses et du budget du foyer','Manage household groceries and budget','إدارة طلبات البيت والميزانية والمشتريات'],
['قضية الدار والميزانية الذكية بالدينار التونسي','Courses et budget intelligent en dinar tunisien','Smart grocery budget in Tunisian dinars','طلبات البيت وميزانية ذكية بالدينار التونسي'],
['تأكيد العملية','Confirmation','Please confirm','تأكيد العملية'],
['متأكد تحب تكمل العملية هاذي؟','Voulez-vous vraiment continuer ?','Are you sure you want to continue?','متأكد إنك عايز تكمّل؟'],
['إلغاء','Annuler','Cancel','إلغاء'],
['نعم، متأكد','Oui, je confirme','Yes, I’m sure','أيوه، متأكد'],
['تبديل المظهر','Changer le thème','Switch theme','تغيير الشكل'],
['الوضع الليلي','Mode sombre','Dark mode','الوضع الليلي'],
['الوضع النهاري','Mode clair','Light mode','الوضع النهاري'],
['ليلي','Sombre','Dark','ليلي'],
['نهاري','Clair','Light','نهاري'],
['تسجيل الدخول','Connexion','Log in','تسجيل الدخول'],
['حساب جديد','Nouveau compte','New account','حساب جديد'],
['البريد الإلكتروني','Adresse e-mail','Email','الإيميل'],
['كلمة السر','Mot de passe','Password','كلمة السر'],
['المتابعة بحساب Google','Continuer avec Google','Continue with Google','كمّل بحساب Google'],
['ادخل لحسابك','Se connecter','Sign in','ادخل على حسابك'],
['الاسم واللقب (أو اسم الدار)','Nom (ou nom du foyer)','Name (or household name)','الاسم (أو اسم البيت)'],
['مثلاً: دار سي محمد / أميرة','Ex. : Famille Mohamed / Amira','E.g. Mohamed’s home / Amira','مثلاً: بيت أستاذ محمد / أميرة'],
['اختر كلمة سر (8 أحرف على الأقل)','Mot de passe (8 caractères minimum)','Password (at least 8 characters)','اختار كلمة سر (8 حروف على الأقل)'],
['اصنع حساب جديد وابدأ','Créer un compte et commencer','Create account and start','اعمل حساب جديد وابدأ'],
['أو جرب التطبيق مباشرة','Ou essayez directement','Or try it right away','أو جرّب التطبيق على طول'],
['الدخول كزائر','Continuer en invité','Continue as guest','الدخول كزائر'],
['وضع الزائر يحفظ البيانات في هذا المتصفح فقط، ولا يزامنها مع السحابة.','Le mode invité garde les données dans ce navigateur uniquement, sans synchronisation.','Guest mode keeps data in this browser only, with no cloud sync.','وضع الزائر بيحفظ البيانات في المتصفح ده بس، من غير مزامنة.'],
['كل حساب يحفظ قائمته وميزانيته بصفة مستقلة وآمنة 🔒','Chaque compte garde sa liste et son budget séparément 🔒','Each account keeps its own list and budget 🔒','كل حساب بيحفظ قايمته وميزانيته لوحده وبأمان 🔒'],
// الهيدر والميزانية
['مرحباً بيك،','Bienvenue,','Welcome,','أهلاً بيك،'],
['زائر','Invité','Guest','زائر'],
['مستخدم','Utilisateur','User','مستخدم'],
['النسخ الاحتياطي والاسترجاع','Sauvegarde et restauration','Backup and restore','النسخ الاحتياطي والاسترجاع'],
['حفظ/استرجاع','Sauvegarde','Backup','حفظ/استرجاع'],
['خروج','Sortir','Log out','خروج'],
['نظّم قضية الدار وراقب مصروفك بالمليم','Organisez vos courses et suivez chaque millime','Plan your shopping and track every millime','نظّم طلبات البيت وتابع مصروفك بالمليم'],
['د.ت / TND','DT / TND','DT / TND','د.ت / TND'],
['الميزانية المرصودة للقضية','Budget des courses','Shopping budget','ميزانية الطلبات'],
['قداش حاط فلوس في جيبك اليوم؟','Combien avez-vous en poche aujourd’hui ?','How much do you have today?','معاك كام في جيبك النهارده؟'],
['الميزانية بالدينار التونسي','Budget en dinar tunisien','Budget in Tunisian dinars','الميزانية بالدينار التونسي'],
['اللي تشرا','Acheté','Spent','اللي اتشرى'],
['مجموع القائمة','Total de la liste','List total','إجمالي القايمة'],
['المتبقي','Restant','Remaining','الباقي'],
['زايد على الميزانية','Dépassement','Over budget','زيادة عن الميزانية'],
['نسبة استهلاك الميزانية','Budget consommé','Budget used','نسبة صرف الميزانية'],
['أمورك مريڨلة! ميزانيتك تكفي وتوفي لقضيتك.','Tout va bien ! Votre budget suffit.','All good! Your budget covers your list.','أمورك تمام! ميزانيتك تكفي طلباتك وزيادة.'],
['حط ميزانيتك الفوق باش التطبيق يحسبلك قداش يفضلك في الجيب!','Saisissez votre budget en haut pour voir ce qu’il vous reste.','Enter your budget above to see what you’ll have left.','اكتب ميزانيتك فوق عشان التطبيق يحسبلك هيفضل معاك كام!'],
['رد بالك! القائمة فاتت الميزانية بـ {0}. جرب نقص حاجات "كي يفضل فلوس".','Attention ! La liste dépasse le budget de {0}. Retirez des articles « si possible ».','Careful! The list is over budget by {0}. Try removing “nice to have” items.','خلي بالك! القايمة عدّت الميزانية بـ {0}. جرّب تشيل حاجات "لو فاض فلوس".'],
['قربت تكمل الميزانية ({0}%)، مزال يفضلك {1} برك.','Budget presque atteint ({0}%), il ne vous restera que {1}.','Almost at your budget ({0}%), only {1} left.','قربت تخلّص الميزانية ({0}%)، فاضلك {1} بس.'],
['أمورك مريڨلة! مزال يفضلك {0} حتى كي تقضي القائمة الكل.','Tout va bien ! Il vous restera {0} après toute la liste.','All good! You’ll still have {0} after buying everything.','أمورك تمام! هيفضلك {0} حتى لو اشتريت القايمة كلها.'],
['إحصائيات المصروف حسب التصنيف','Dépenses par catégorie','Spending by category','إحصائيات المصروف حسب التصنيف'],
['ابعث القائمة على واتساب','Envoyer sur WhatsApp','Share on WhatsApp','ابعت القايمة على واتساب'],
['قداش نرجّع صرف؟','Calcul de la monnaie','Change calculator','الباقي كام؟'],
['تصدير كصورة','Exporter en image','Export as image','تصدير كصورة'],
['القوائم الجاهزة','Listes prêtes','Ready lists','القوايم الجاهزة'],
['توزيع المصروف حسب التصنيف','Répartition par catégorie','Breakdown by category','توزيع المصروف حسب التصنيف'],
['من مجموع القائمة','du total de la liste','of list total','من إجمالي القايمة'],
['ما فماش مصاريف مسجلة في القائمة حالياً.','Aucune dépense dans la liste.','No expenses on the list yet.','مفيش مصاريف في القايمة دلوقتي.'],
// الإضافة والقائمة
['زيد حاجة للقفة','Ajouter un article','Add an item','ضيف حاجة للشنطة'],
['قوالب القضية','Modèles','Templates','قوالب الطلبات'],
['"قوالب القضية"','« Modèles »','“Templates”','"قوالب الطلبات"'],
['إضافة بلمسة واحدة (تنجم تبدل السوم من بعد):','Ajout en un geste (prix modifiable) :','One-tap add (you can edit the price):','إضافة بلمسة واحدة (تقدر تغيّر السعر بعدين):'],
['شنية الحاجة؟','Quel article ?','What item?','عايز إيه؟'],
['مثلاً: 2 لتر حليب، بطاطا...','Ex. : 2 L de lait, pommes de terre…','E.g. 2 L milk, potatoes…','مثلاً: 2 لتر لبن، بطاطس...'],
['السوم (د.ت)','Prix (DT)','Price (DT)','السعر (د.ت)'],
['التصنيف','Catégorie','Category','التصنيف'],
['مواد غذائية','Alimentation','Groceries','مواد غذائية'],
['خضرة وغلة','Légumes et fruits','Fruit & veg','خضار وفاكهة'],
['لحوم وأجبان','Viandes et fromages','Meat & cheese','لحوم وأجبان'],
['منظفات','Produits ménagers','Cleaning','منظفات'],
['أخرى','Autres','Other','حاجات تانية'],
['ضروري','Essentiel','Essential','ضروري'],
['كي يفضل فلوس','Si possible','Nice to have','لو فاض فلوس'],
['زيد للقفة','Ajouter à la liste','Add to list','ضيف للشنطة'],
['قائمة القضية','Liste de courses','Shopping list','قايمة الطلبات'],
['ترتيب الضروري الأول','Essentiels en premier','Essentials first','الضروري الأول'],
['رتّب بالأولوية','Trier par priorité','Sort by priority','رتّب بالأولوية'],
['فسّخ اللي تشرا','Effacer les achetés','Clear bought','امسح اللي اتشرى'],
['الكل','Tout','All','الكل'],
['الضروري برك','Essentiels','Essentials','الضروري بس'],
['مزال ما تشراش','À acheter','To buy','لسه ما اتشراش'],
['اللي تقضى','Achetés','Bought','اللي اتشرى'],
['قفتك فارغة توا!','Votre panier est vide !','Your basket is empty!','شنطتك فاضية دلوقتي!'],
['اكتب الحاجات اللي ناقصة الدار الفوق، وإلا انزل على زر','Ajoutez ce qui manque ci-dessus, ou touchez','Add what you need above, or tap','اكتب الحاجات الناقصة فوق، أو دوس على زرار'],
['باش تبدا في ثانية.','pour démarrer en une seconde.','to start in a second.','عشان تبدأ في ثانية.'],
['تطبيق "شنية نقص اليوم؟" — معطياتك محفوظة تلقائياً على تليفونك 🔒','Vos données sont enregistrées automatiquement sur votre téléphone 🔒','Your data is saved automatically on your phone 🔒','تطبيق "ناقص إيه النهارده؟" — بياناتك بتتحفظ تلقائي على موبايلك 🔒'],
['تحديد كمقضي','Marquer comme acheté','Mark as bought','علّم إنه اتشرى'],
['اضغط لتبديل الأولوية','Toucher pour changer la priorité','Tap to change priority','دوس لتغيير الأولوية'],
['تعديل سوم {0}','Modifier le prix de {0}','Edit price of {0}','تعديل سعر {0}'],
['حذف','Supprimer','Delete','مسح'],
['نفس آخر سوم مسجل','Même prix que la dernière fois','Same as last price','نفس آخر سعر متسجل'],
['= نفس السوم','= même prix','= same price','= نفس السعر'],
['السوم طلع! كان {0} د.ت','Prix en hausse ! Avant : {0} DT','Price went up! Was {0} DT','السعر غلي! كان {0} د.ت'],
['السوم هبط! كان {0} د.ت','Prix en baisse ! Avant : {0} DT','Price dropped! Was {0} DT','السعر رخص! كان {0} د.ت'],
['▲ غلا +{0} (كان {1})','▲ plus cher +{0} (avant {1})','▲ up +{0} (was {1})','▲ غلي +{0} (كان {1})'],
['▼ رخص -{0} (كان {1})','▼ moins cher -{0} (avant {1})','▼ down -{0} (was {1})','▼ رخص -{0} (كان {1})'],
['خبز (باڨيت)','Pain (baguette)','Bread (baguette)','عيش (باجيت)'],
['حليب 1 لتر','Lait 1 L','Milk 1 L','لبن 1 لتر'],
['حارة عظم (4)','Œufs (4)','Eggs (4)','بيض (4)'],
['زيت نباتي 1ل','Huile végétale 1 L','Vegetable oil 1 L','زيت 1 لتر'],
['حكة طماطم 800غ','Tomate en boîte 800 g','Canned tomato 800 g','علبة صلصة 800 جم'],
['هريسة عربي','Harissa','Harissa','هريسة'],
['باكو مقرونة','Paquet de pâtes','Pack of pasta','كيس مكرونة'],
['كيلو دجاج','1 kg de poulet','1 kg chicken','كيلو فراخ'],
['باكو قهوة 250غ','Café 250 g','Coffee 250 g','باكو بن 250 جم'],
['كيلو سكر','1 kg de sucre','1 kg sugar','كيلو سكر'],
['2 لتر حليب','2 L de lait','2 L milk','2 لتر لبن'],
['بلاطو عظم (15)','Plateau d’œufs (15)','Egg tray (15)','طبق بيض (15)'],
['كيلو بطاطا','1 kg de pommes de terre','1 kg potatoes','كيلو بطاطس'],
['كيلو طماطم كعب','1 kg de tomates','1 kg tomatoes','كيلو طماطم'],
['فلفل وبصل وثوم','Poivrons, oignons et ail','Peppers, onions & garlic','فلفل وبصل وتوم'],
['كيلو اسكالوب دجاج','1 kg d’escalope de poulet','1 kg chicken breast','كيلو بانيه'],
['حكة طماطم معجونة','Concentré de tomate','Tomato paste','علبة صلصة'],
['2 باكو مقرونة وكسكسي','Pâtes et couscous (2 paquets)','Pasta & couscous (2 packs)','2 كيس مكرونة وكسكسي'],
['سائل جافيل وتنظيف','Javel et nettoyant','Bleach & cleaner','كلور ومنظف'],
['غلة الموسم','Fruits de saison','Seasonal fruit','فاكهة الموسم'],
['قهوة وبسكويت للصباح','Café et biscuits du matin','Morning coffee & biscuits','قهوة وبسكويت للصبح'],
// القوالب
['القوائم الجاهزة (Templates)','Listes prêtes (modèles)','Ready lists (templates)','القوايم الجاهزة'],
['هبط قضية كاملة بضغطة زر أو احفظ قائمتك الحالية','Ajoutez une liste complète ou enregistrez la vôtre','Add a full list in one tap or save yours','ضيف طلبات كاملة بدوسة أو احفظ قايمتك'],
['احفظ قائمتك الحالية كقالب جديد:','Enregistrer la liste comme modèle :','Save current list as a template:','احفظ قايمتك الحالية كقالب جديد:'],
['مثلاً: قضية رمضان، مستلزمات الصغار...','Ex. : Ramadan, enfants…','E.g. Ramadan, kids’ supplies…','مثلاً: طلبات رمضان، حاجات العيال...'],
['حفظ القالب','Enregistrer','Save template','حفظ القالب'],
['اختر قائمة لإضافتها لقفتك:','Choisissez une liste à ajouter :','Pick a list to add:','اختار قايمة تضيفها لشنطتك:'],
['قضية الأسبوع الأساسية','Courses de base de la semaine','Weekly basics','طلبات الأسبوع الأساسية'],
['مستلزمات فطور الصباح','Petit-déjeuner','Breakfast supplies','لوازم الفطار'],
['حليب 2 لتر','Lait 2 L','Milk 2 L','لبن 2 لتر'],
['زبدة ومربى','Beurre et confiture','Butter & jam','زبدة ومربى'],
['جبن مثلثات / شرائح','Fromage (portions / tranches)','Cheese (wedges / slices)','جبنة مثلثات / شرايح'],
['خبز وبسكويت','Pain et biscuits','Bread & biscuits','عيش وبسكويت'],
['عولة وقضية الشهر (مواد جافة ومنظفات)','Provisions du mois (secs et ménagers)','Monthly stock-up (dry goods & cleaning)','تموين الشهر (بقالة ومنظفات)'],
['بيدون زيت نباتي 5ل','Bidon d’huile 5 L','Vegetable oil 5 L','جركن زيت 5 لتر'],
['5 كيلو سكر وفرينة وسميد','5 kg sucre, farine et semoule','5 kg sugar, flour & semolina','5 كيلو سكر ودقيق وسميد'],
['3 حكك طماطم معجونة','Concentré de tomate (3 boîtes)','Tomato paste (3 cans)','3 علب صلصة'],
['تشكيلة مقرونة وكسكسي وشربة','Pâtes, couscous et soupe','Pasta, couscous & soup mix','تشكيلة مكرونة وكسكسي وشوربة'],
['سائل غسيل ملابس (3ل)','Lessive liquide (3 L)','Laundry liquid (3 L)','منظف غسيل (3 لتر)'],
['جافيل ومنظف أرضيات ومعون','Javel, sols et vaisselle','Bleach, floor & dish cleaner','كلور ومنظف أرضيات ومواعين'],
['مخصص','Perso','Custom','مخصص'],
['{0} حاجات • المجموع التقديري:','{0} articles • Total estimé :','{0} items • Estimated total:','{0} حاجات • الإجمالي التقريبي:'],
['+ أدرج','+ Ajouter','+ Add','+ ضيف'],
['حذف القالب','Supprimer le modèle','Delete template','مسح القالب'],
// حاسبة الصرف
['احسب الباقي قدام الكاسير بالمليم','Calculez la monnaie à la caisse','Work out your change at the till','احسب الباقي قدام الكاشير بالمليم'],
['اللي تشرا برك','Achetés seulement','Bought only','اللي اتشرى بس'],
['مجموع القائمة الكل','Toute la liste','Whole list','القايمة كلها'],
['مجموع الحساب المطلوب:','Montant à payer :','Amount due:','الحساب المطلوب:'],
['قداش مدّيت للكاسير؟ (د.ت)','Montant donné au caissier (DT)','Amount given to cashier (DT)','دفعت كام للكاشير؟ (د.ت)'],
['أوراق نقدية تونسية سريعة:','Billets tunisiens :','Quick Tunisian notes:','ورق فلوس تونسي سريع:'],
['لازم يرجّعلك صرف:','Monnaie à recevoir :','Your change:','المفروض يرجّعلك:'],
['حط المبلغ اللي مديتو الفوق باش تشوف الصرف','Saisissez le montant donné pour voir la monnaie','Enter the amount given to see your change','اكتب المبلغ اللي دفعته فوق عشان تشوف الباقي'],
['⚠️ المبلغ ناقص! مازلت تزيد تخلص:','⚠️ Montant insuffisant ! Il manque :','⚠️ Not enough! You still owe:','⚠️ المبلغ ناقص! لسه عليك:'],
['✅ لازم يرجّعلك صرف بالضبط:','✅ Monnaie exacte à recevoir :','✅ Your exact change:','✅ المفروض يرجّعلك بالظبط:'],
// التصدير والنسخ الاحتياطي
['تصدير القائمة كصورة','Exporter la liste en image','Export list as image','تصدير القايمة كصورة'],
['بطاقة مرتبة وجاهزة للإرسال أو الطباعة','Carte prête à envoyer ou imprimer','A tidy card, ready to send or print','كارت مترتب جاهز للإرسال أو الطباعة'],
['معاينة قائمة القضية','Aperçu de la liste','List preview','معاينة قايمة الطلبات'],
['تحميل الصورة (PNG)','Télécharger (PNG)','Download (PNG)','تنزيل الصورة (PNG)'],
['انقل بياناتك وقوالبك لأي جهاز آخر بسهولة','Transférez vos données vers un autre appareil','Move your data and templates to another device','انقل بياناتك وقوالبك لأي جهاز تاني بسهولة'],
['1. حفظ نسخة احتياطية (Export)','1. Sauvegarder (export)','1. Save a backup (export)','1. حفظ نسخة احتياطية'],
['يخرجلك ملف JSON فيه قائمتك، ميزانيتك، قوالبك المحفوظة، وسجل مقارنة الأسعار.','Un fichier JSON avec liste, budget, modèles et historique des prix.','A JSON file with your list, budget, templates and price history.','هيطلعلك ملف JSON فيه قايمتك وميزانيتك وقوالبك وسجل الأسعار.'],
['تحميل ملف النسخة الاحتياطية','Télécharger la sauvegarde','Download backup file','تنزيل ملف النسخة الاحتياطية'],
['2. استرجاع معطيات سابقة (Import)','2. Restaurer (import)','2. Restore data (import)','2. استرجاع بيانات قديمة'],
['اختار ملف نسخة احتياطية (.json) محفوظ عندك باش ترجع معطياتك فوراً.','Choisissez une sauvegarde (.json) pour restaurer vos données.','Choose a backup (.json) to restore your data.','اختار ملف نسخة احتياطية (.json) عشان ترجّع بياناتك فوراً.'],
['اختيار ملف واسترجاع البيانات','Choisir un fichier et restaurer','Choose file and restore','اختيار ملف واسترجاع البيانات'],
// المزامنة
['وضع الزائر - البيانات محفوظة في هذا المتصفح فقط','Mode invité : données dans ce navigateur uniquement','Guest mode: data stays in this browser','وضع الزائر - البيانات محفوظة في المتصفح ده بس'],
['وضع الزائر - البيانات محفوظة محلياً فقط','Mode invité : données locales uniquement','Guest mode: local data only','وضع الزائر - البيانات محفوظة على الجهاز بس'],
['استرجعت آخر نسخة من السحابة','Dernière version récupérée du cloud','Latest cloud copy restored','رجّعت آخر نسخة من السحابة'],
['متزامن مع السحابة','Synchronisé avec le cloud','Synced to cloud','متزامن مع السحابة'],
['تعذرت المزامنة - البيانات محفوظة في الهاتف','Synchronisation impossible : données sur le téléphone','Sync failed: data saved on phone','المزامنة فشلت - البيانات محفوظة على الموبايل'],
['دون إنترنت - البيانات محفوظة في الهاتف','Hors ligne : données sur le téléphone','Offline: data saved on phone','من غير نت - البيانات محفوظة على الموبايل'],
['تعذر التحقق من السحابة؛ احتفظت بالنسخة المحلية','Cloud non vérifié : copie locale conservée','Couldn’t check cloud; kept local copy','معرفتش أتأكد من السحابة؛ سبت النسخة اللي على الجهاز'],
['تعذّر استرجاع السحابة؛ لن أستبدل بياناتها','Cloud inaccessible : ses données ne seront pas écrasées','Couldn’t load cloud; its data won’t be overwritten','معرفتش أجيب بيانات السحابة؛ مش هاستبدلها'],
['مشكلة في التخزين المحلي','Problème de stockage local','Local storage problem','مشكلة في التخزين على الجهاز'],
['تخدم دون إنترنت؛ المزامنة تستنى رجوع الاتصال','Hors ligne : synchronisation au retour du réseau','Working offline; will sync when back online','شغال من غير نت؛ المزامنة مستنية رجوع الاتصال'],
// الرسائل
['خرجت من وضع الزائر. بياناتك مازالت محفوظة في هذا المتصفح.','Mode invité quitté. Vos données restent dans ce navigateur.','Left guest mode. Your data is still in this browser.','خرجت من وضع الزائر. بياناتك لسه محفوظة في المتصفح ده.'],
['تم تسجيل الخروج بنجاح.','Déconnexion réussie.','Logged out.','تم تسجيل الخروج بنجاح.'],
['القفة فارغة! زيد حاجات قبل ما تبعث القائمة.','Panier vide ! Ajoutez des articles avant d’envoyer.','Basket is empty! Add items before sharing.','الشنطة فاضية! ضيف حاجات قبل ما تبعت القايمة.'],
['تنسخت القائمة وجاري فتح واتساب...','Liste copiée, ouverture de WhatsApp…','List copied, opening WhatsApp…','القايمة اتنسخت وبنفتح واتساب...'],
['جاري فتح واتساب لمشاركة القائمة...','Ouverture de WhatsApp…','Opening WhatsApp…','بنفتح واتساب لمشاركة القايمة...'],
['تزادت "{0}" — رد بالك السوم طلع (+{1} د.ت)!','« {0} » ajouté : le prix a augmenté (+{1} DT) !','Added “{0}”: price went up (+{1} DT)!','اتضافت "{0}" — خلي بالك السعر غلي (+{1} د.ت)!'],
['تزادت "{0}" — ممتاز السوم هبط (-{1} د.ت)!','« {0} » ajouté : le prix a baissé (-{1} DT) !','Added “{0}”: price dropped (-{1} DT)!','اتضافت "{0}" — حلو السعر رخص (-{1} د.ت)!'],
['تزادت "{0}" للقفة!','« {0} » ajouté au panier !','Added “{0}” to the basket!','اتضافت "{0}" للشنطة!'],
['تم إدراج "{0}" ({1} حاجات) في قفتك!','« {0} » ajouté ({1} articles) !','Added “{0}” ({1} items)!','اتضاف "{0}" ({1} حاجات) لشنطتك!'],
['قفتك فارغة! زيد حاجات قبل ما تصدر الصورة.','Panier vide ! Ajoutez des articles avant d’exporter.','Basket is empty! Add items before exporting.','شنطتك فاضية! ضيف حاجات قبل ما تطلع الصورة.'],
['تم تحميل ملف النسخة الاحتياطية بنجاح!','Sauvegarde téléchargée !','Backup downloaded!','ملف النسخة الاحتياطية نزل بنجاح!'],
['الملف هذا موش نسخة احتياطية صالحة للتطبيق!','Ce fichier n’est pas une sauvegarde valide !','This isn’t a valid backup file!','الملف ده مش نسخة احتياطية صالحة!'],
['تم استرجاع معطياتك وقوالبك بنجاح! 🎉','Données et modèles restaurés ! 🎉','Data and templates restored! 🎉','بياناتك وقوالبك رجعت بنجاح! 🎉'],
['صار خطأ في قراءة الملف، ثبت إنه ملف JSON صحيح.','Erreur de lecture : vérifiez que c’est un fichier JSON valide.','Couldn’t read the file. Check it’s valid JSON.','حصل خطأ في قراءة الملف، اتأكد إنه JSON سليم.'],
['اكتب البريد الإلكتروني وكلمة السر.','Saisissez votre e-mail et votre mot de passe.','Enter your email and password.','اكتب الإيميل وكلمة السر.'],
['مرحبا بيك من جديد!','Heureux de vous revoir !','Welcome back!','أهلاً بيك تاني!'],
['تعذر الدخول. ثبت البريد وكلمة السر وإعدادات Appwrite.','Connexion impossible. Vérifiez e-mail, mot de passe et Appwrite.','Couldn’t sign in. Check email, password and Appwrite settings.','معرفناش ندخّلك. راجع الإيميل وكلمة السر وإعدادات Appwrite.'],
['اكتب اسمك وبريدك، وكلمة السر لازم 8 أحرف على الأقل.','Saisissez nom, e-mail et un mot de passe d’au moins 8 caractères.','Enter name, email and a password of 8+ characters.','اكتب اسمك وإيميلك، وكلمة السر 8 حروف على الأقل.'],
['تم إنشاء الحساب والدخول مباشرة!','Compte créé, vous êtes connecté !','Account created, you’re signed in!','الحساب اتعمل ودخلت على طول!'],
['البريد هذا مسجل من قبل.','Cet e-mail est déjà utilisé.','This email is already registered.','الإيميل ده متسجل قبل كده.'],
['تعذر إنشاء الحساب. ثبت إعدادات Appwrite وكلمة السر.','Création impossible. Vérifiez Appwrite et le mot de passe.','Couldn’t create account. Check Appwrite settings and password.','معرفناش نعمل الحساب. راجع إعدادات Appwrite وكلمة السر.'],
['دخلت كزائر؛ بياناتك محلية ولن تُزامن مع السحابة.','Mode invité : données locales, sans synchronisation.','Guest mode: data is local and won’t sync.','دخلت كزائر؛ بياناتك على الجهاز ومش هتتزامن.'],
['تعذر بدء وضع الزائر. تأكد من تفعيل التخزين في المتصفح.','Mode invité impossible. Activez le stockage du navigateur.','Couldn’t start guest mode. Enable browser storage.','وضع الزائر ما اشتغلش. فعّل التخزين في المتصفح.'],
['تسجيل الخروج','Déconnexion','Log out','تسجيل الخروج'],
['تحب تخرج من وضع الزائر؟ بياناتك تبقى محفوظة في هذا المتصفح، وما تتنقلش لجهاز آخر.','Quitter le mode invité ? Vos données restent dans ce navigateur uniquement.','Leave guest mode? Your data stays in this browser only.','تخرج من وضع الزائر؟ بياناتك هتفضل في المتصفح ده ومش هتتنقل لجهاز تاني.'],
['تحب تخرج من حسابك الحالي؟ معطياتك تبقى محفوظة وقت ما ترجع.','Vous déconnecter ? Vos données seront là à votre retour.','Log out? Your data will be here when you return.','تخرج من حسابك؟ بياناتك هتفضل محفوظة لحد ما ترجع.'],
['اكتب اسم للقالب قبل ما تحفظه!','Donnez un nom au modèle avant de l’enregistrer !','Name the template before saving!','اكتب اسم للقالب قبل ما تحفظه!'],
['قائمتك الحالية فارغة! زيد حاجات قبل.','Votre liste est vide ! Ajoutez des articles d’abord.','Your list is empty! Add items first.','قايمتك فاضية! ضيف حاجات الأول.'],
['تحفظ قالب "{0}" بنجاح!','Modèle « {0} » enregistré !','Template “{0}” saved!','القالب "{0}" اتحفظ!'],
['تفسخ القالب المخصص.','Modèle supprimé.','Custom template deleted.','القالب اتمسح.'],
['تم تحميل صورة القائمة بنجاح!','Image téléchargée !','List image downloaded!','صورة القايمة نزلت!'],
['تفسخت "{0}" من القائمة','« {0} » retiré de la liste','Removed “{0}” from the list','اتمسحت "{0}" من القايمة'],
['ترتبت القائمة: الضروري والناقص في الأول!','Liste triée : essentiels à acheter en premier !','Sorted: essential items to buy first!','القايمة اترتبت: الضروري والناقص الأول!'],
['ما فماش حاجات مقضية باش تفسخها!','Aucun article acheté à effacer !','No bought items to clear!','مفيش حاجات متشرية تمسحها!'],
['تنظيف القائمة','Nettoyer la liste','Clean up list','تنضيف القايمة'],
['تحب تفسخ {0} حاجات اللي ديجا تقضاو؟','Effacer les {0} articles déjà achetés ?','Delete the {0} items already bought?','تمسح {0} حاجات اتشرت خلاص؟'],
['تنظفت القائمة من الحاجات اللي تشرات!','Articles achetés effacés !','Bought items cleared!','اتمسحت الحاجات اللي اتشرت!'],
// واتساب والصورة
['🛒 *قضية الدار الناقصة (شنية نقص اليوم؟)*','🛒 *Courses à faire*','🛒 *Still to buy*','🛒 *طلبات البيت الناقصة*'],
['🛒 *قائمة قضية الدار الكاملة*','🛒 *Liste de courses complète*','🛒 *Full shopping list*','🛒 *قايمة طلبات البيت كاملة*'],
['💰 *المجموع التقديري:* {0} د.ت','💰 *Total estimé :* {0} DT','💰 *Estimated total:* {0} DT','💰 *الإجمالي التقريبي:* {0} د.ت'],
['📊 *الميزانية المرصودة:* {0} د.ت','📊 *Budget :* {0} DT','📊 *Budget:* {0} DT','📊 *الميزانية:* {0} د.ت'],
['قائمة قضية: {0} • {1}','Liste : {0} • {1}','List: {0} • {1}','طلبات: {0} • {1}'],
['الدار','La maison','Home','البيت'],
['عدد الحاجات: {0} | الميزانية المرصودة: {1} د.ت','Articles : {0} | Budget : {1} DT','Items: {0} | Budget: {1} DT','عدد الحاجات: {0} | الميزانية: {1} د.ت'],
['المجموع التقديري للقائمة:','Total estimé :','Estimated total:','الإجمالي التقريبي:'],
['تم التوليد عبر تطبيق "شنية نقص اليوم؟" — قضية الدار والميزانية الذكية','Créé avec « Qu’est-ce qui manque ? »','Made with “What’s missing today?”','معمولة بتطبيق "ناقص إيه النهارده؟"'],
['ضبط على الصفر','Remise à zéro','Reset to zero','صفّر كل حاجة'],
['⭕ ضبط على الصفر','⭕ Remise à zéro','⭕ Reset to zero','⭕ صفّر كل حاجة'],
['😂 نصيحة مضحكة','😂 Astuce drôle','😂 Funny tip','😂 نصيحة تضحك'],
['باش نرجّعو الميزانية صفر ونفسخو القائمة كاملة. القوالب المحفوظة تبقى. تكمّل؟','Le budget repassera à zéro et la liste sera effacée. Les modèles restent. Continuer ?','Budget goes back to zero and the list is cleared. Saved templates stay. Continue?','الميزانية هترجع صفر والقايمة هتتمسح. القوالب المحفوظة هتفضل. تكمّل؟'],
['رجعنا للصفر، بداية جديدة! 🧼','Retour à zéro, nouveau départ ! 🧼','Back to zero, fresh start! 🧼','رجعنا للصفر، بداية جديدة! 🧼'],
['🙂 حط ميزانيتك باش نشوفو مزاج الجيب','🙂 Saisissez un budget pour voir l’humeur du portefeuille','🙂 Set a budget to see your wallet’s mood','🙂 اكتب ميزانيتك عشان نشوف مزاج جيبك'],
['😎 جيبك مرتاح، كمّل بحكمة','😎 Portefeuille serein, continuez sagement','😎 Wallet is relaxed, keep it wise','😎 جيبك مرتاح، كمّل بحكمة'],
['🤔 نص الميزانية مشى، حط بالك','🤔 Moitié du budget partie, attention','🤔 Half the budget is gone, careful','🤔 نص الميزانية راح، خلي بالك'],
['😬 جيبك يتنفس بصعوبة','😬 Votre portefeuille respire difficilement','😬 Your wallet is struggling to breathe','😬 جيبك بيتنفس بالعافية'],
['😱 الجيب يصرخ: كفاية!','😱 Le portefeuille crie : stop !','😱 Your wallet screams: enough!','😱 الجيب بيصرخ: كفاية!'],
['😂 النصيحة: ما تمشيش للسوق وانت جيعان، الجيب يخرج وحدو.','😂 Astuce : n’allez pas au marché le ventre vide, le porte-monnaie s’ouvre tout seul.','😂 Tip: never shop hungry, your wallet opens by itself.','😂 نصيحة: ماتنزلش السوق وانت جعان، الفلوس بتخرج لوحدها.'],
['🤣 الميزانية كيما الحمية: نبداو الإثنين ونوقفو الثلاثاء.','🤣 Le budget, c’est comme le régime : on commence lundi, on arrête mardi.','🤣 A budget is like a diet: start Monday, quit Tuesday.','🤣 الميزانية زي الدايت: نبدأ الإتنين ونوقف التلات.'],
['😅 اللي يقول "نشري برك حاجة وحدة" يرجع بكيس كامل.','😅 « Juste un article » finit toujours en sac plein.','😅 “Just one thing” always ends with a full bag.','😅 اللي يقول "هاشتري حاجة واحدة" بيرجع بكيس كامل.'],
['🧅 البصلة تبكي وانت تشري، والسوم يبكي أكثر.','🧅 L’oignon fait pleurer, le prix encore plus.','🧅 Onions make you cry, the price even more.','🧅 البصلة بتبكّي، والسعر أكتر.'],
['🛒 القفة الفارغة تقولك: "توا نعاود نبدا من جديد!"','🛒 Le panier vide dit : « On recommence ! »','🛒 The empty basket says: “Let’s start over!”','🛒 الشنطة الفاضية بتقولك: "يلا نبدأ من الأول!"'],
['🥖 الخبز اللي تشري عليه اليوم يتحول لغدوة "كرسي" في الدار.','🥖 Le pain d’aujourd’hui devient « brique » demain.','🥖 Today’s bread is tomorrow’s brick.','🥖 عيش النهارده بيبقى طوبة بكرة.'],
['💸 الفلوس مش تضيع، تمشي تتعرف على ناس جدد في السوق.','💸 L’argent ne se perd pas, il va rencontrer du monde au marché.','💸 Money isn’t lost, it just goes to meet new people at the market.','💸 الفلوس مبتضيعش، بتروح تتعرّف على ناس جديدة في السوق.'],
['☕ قهوة زايدة اليوم، ميزانية ناقصة غدوة. القرار ليك!','☕ Un café de plus aujourd’hui, moins de budget demain. À vous de voir !','☕ One more coffee today, less budget tomorrow. Your call!','☕ قهوة زيادة النهارده، ميزانية أقل بكرة. القرار ليك!'],
];

const LANGS = { tn: 'تونسي', fr: 'Français', en: 'English', arz: 'مصري' };
const COL = { fr: 1, en: 2, arz: 3 };
let lang = 'tn';
try { if (LANGS[localStorage.getItem('app-lang')]) lang = localStorage.getItem('app-lang'); } catch (_) {}

const norm = s => s.replace(/\s+/g, ' ').trim();
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exact = new Map(), patterns = [];
for (const row of T) {
  const key = norm(row[0]);
  if (!key.includes('{0}')) exact.set(key, row);
  else patterns.push({ re: new RegExp('^' + esc(key).replace(/\\\{\d\\\}/g, '(.+?)') + '$'), row });
}

const money = s => (lang === 'fr' || lang === 'en') ? s.replace(/د\.ت/g, 'DT') : s;

function find(s) {
  const row = exact.get(s);
  if (row) return row[COL[lang]];
  for (const p of patterns) {
    const m = s.match(p.re);
    if (m) return p.row[COL[lang]].replace(/\{(\d)\}/g, (_, i) => tr(m[+i + 1]));
  }
  return null;
}

function tr(value) {
  const raw = String(value);
  if (lang === 'tn') return raw;
  const s = norm(raw);
  if (!s) return raw;
  let out = find(s);
  if (out === null) {
    // رموز في الأول (🔴 📊 ...) نخليها ونترجم الباقي
    const m = s.match(/^([^\p{L}\p{N}"=+]+)(.+)$/u);
    const rest = m && find(m[2]);
    out = rest ? m[1] + rest : s;
  }
  out = money(out);
  if (out === s) return raw;
  return raw.match(/^\s*/)[0] + out + raw.match(/\s*$/)[0];
}

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'content'];
const SKIP = 'script, style, textarea, [data-no-i18n]';

// كل عنصر يحتفظ بالنص التونسي الأصلي باش نرجعوا ليه وقت تبديل اللغة
function apply(node, key, current, write) {
  const store = node.__i18n || (node.__i18n = {});
  let e = store[key];
  if (!e || current !== e.out) e = store[key] = { src: current, out: current };
  const out = tr(e.src);
  e.out = out;
  if (out !== current) write(out);
}

function walk(node) {
  if (node.nodeType === 3) {
    if (node.parentElement && !node.parentElement.closest(SKIP)) apply(node, 'text', node.nodeValue, v => { node.nodeValue = v; });
    return;
  }
  if (node.nodeType !== 1 || node.matches(SKIP)) return;
  for (const a of ATTRS) {
    if (node.hasAttribute(a)) apply(node, a, node.getAttribute(a), v => node.setAttribute(a, v));
  }
  node.childNodes.forEach(walk);
}

function setLang(next) {
  lang = next;
  try { localStorage.setItem('app-lang', next); } catch (_) {}
  const rtl = next === 'tn' || next === 'arz';
  document.documentElement.lang = next === 'tn' ? 'ar' : next === 'arz' ? 'ar-EG' : next;
  document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  document.querySelectorAll('.lang-select').forEach(s => { s.value = next; });
  walk(document.documentElement);
}

function makeSelect(style) {
  const s = document.createElement('select');
  s.className = 'lang-select';
  s.setAttribute('data-no-i18n', '');
  s.setAttribute('aria-label', 'Langue / Language');
  s.style.cssText = 'font:700 12px Cairo,sans-serif;border-radius:12px;padding:6px 4px;background:#fff;color:#1e293b;border:1px solid #cbd5e1;' + style;
  for (const [code, name] of Object.entries(LANGS)) s.add(new Option(name, code));
  s.addEventListener('change', () => setLang(s.value));
  return s;
}

// للرسائل والصورة اللي ما يمروش على الصفحة
window.tr = tr;
window.appLocale = () => ({ tn: 'ar-TN', arz: 'ar-EG', fr: 'fr-FR', en: 'en-GB' })[lang];
const fill = CanvasRenderingContext2D.prototype.fillText;
CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
  if (lang !== 'fr' && lang !== 'en') return fill.call(this, tr(norm(String(text))), ...rest);
  const dir = this.direction;
  this.direction = 'ltr';
  fill.call(this, tr(norm(String(text))), ...rest);
  this.direction = dir;
};

function init() {
  const auth = document.getElementById('auth-screen');
  if (auth) auth.appendChild(makeSelect('position:fixed;top:16px;right:16px;z-index:30;'));
  const logout = document.getElementById('logout-btn');
  if (logout) logout.parentElement.appendChild(makeSelect('max-width:84px;'));
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') walk(m.target);
      else if (m.target.matches && !m.target.matches(SKIP)) {
        const a = m.attributeName, v = m.target.getAttribute(a);
        if (v !== null) apply(m.target, a, v, x => m.target.setAttribute(a, x));
      }
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  setLang(lang);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
