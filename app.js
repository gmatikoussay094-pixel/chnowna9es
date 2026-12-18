        /**
         * تطبيق "شنية نقص اليوم؟" - إدارة الميزانية وقضية الدار الذكية
         * يتضمن نظام تخزين آمن مع ذاكرة احتياطية (Memory Fallback) إذا كان localStorage مقيداً
         * لضمان عمل الدخول بالحساب أو كزائر في كل البيئات دون أي أخطاء.
         */

        // ذاكرة احتياطية في حال تعطل localStorage أو تقييده في بيئة مضمنة
        const memoryStorage = new Map();

        function safeGetItem(key) {
            try {
                if (window.localStorage) {
                    return window.localStorage.getItem(key);
                }
            } catch (err) {
                console.warn('تعذر القراءة من localStorage، استخدام الذاكرة المؤقتة:', err);
            }
            return memoryStorage.has(key) ? memoryStorage.get(key) : null;
        }

        function safeSetItem(key, value) {
            try {
                if (window.localStorage) {
                    window.localStorage.setItem(key, value);
                    return true;
                }
            } catch (err) {
                console.warn('تعذر الكتابة في localStorage، استخدام الذاكرة المؤقتة:', err);
            }
            memoryStorage.set(key, value);
            return false;
        }

        function safeRemoveItem(key) {
            try {
                if (window.localStorage) {
                    window.localStorage.removeItem(key);
                }
            } catch (err) {
                console.warn('تعذر الحذف من localStorage:', err);
            }
            memoryStorage.delete(key);
        }

        // مفاتيح التخزين
        const STORAGE_KEYS = {
            USERS: 'chnia_n9os_users_v2',
            CURRENT_USER: 'chnia_n9os_current_user_v2',
            DATA_PREFIX: 'chnia_n9os_data_v2_',
            THEME: 'chnia_n9os_theme_v1'
        };

        // Appwrite client configuration (public project identifiers only; never place API secrets here)
        const APPWRITE_CONFIG = {
            endpoint: 'https://fra.cloud.appwrite.io/v1',
            projectId: '6b2013690036c5b60e87',
            databaseId: '6b201385002dd0ab4fc4',
            collectionId: '6b2013950010da6ba54e'
        };
        const appwriteClient = new Appwrite.Client()
            .setEndpoint(APPWRITE_CONFIG.endpoint)
            .setProject(APPWRITE_CONFIG.projectId);
        const appwriteAccount = new Appwrite.Account(appwriteClient);
        const appwriteDatabases = new Appwrite.Databases(appwriteClient);
        const appwriteID = Appwrite.ID;
        const appwritePermission = Appwrite.Permission;
        const appwriteRole = Appwrite.Role;

        // IndexedDB is the local source of truth; Appwrite syncs when connectivity is available.
        const LOCAL_DB_NAME = 'chnia-n9os-local-v1';
        let localDbPromise;
        let cloudSyncTimer = null;
        let cloudDocumentId = null;
        let cloudSyncBusy = false;
        let cloudSyncPending = false;
        let cloudRestorePending = false;
        let lastLocalWrite = Promise.resolve();

        function openLocalDB() {
            if (localDbPromise) return localDbPromise;
            localDbPromise = new Promise((resolve, reject) => {
                const request = indexedDB.open(LOCAL_DB_NAME, 1);
                request.onupgradeneeded = () => {
                    const db = request.result;
                    if (!db.objectStoreNames.contains('userData')) db.createObjectStore('userData', { keyPath: 'userId' });
                    if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error || new Error('IndexedDB unavailable'));
            });
            return localDbPromise;
        }
        async function idbGet(storeName, key) {
            const db = await openLocalDB();
            return new Promise((resolve, reject) => {
                const req = db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => reject(req.error);
            });
        }
        async function idbPut(storeName, value) {
            const db = await openLocalDB();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(storeName, 'readwrite');
                tx.objectStore(storeName).put(value);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
        }
        async function idbDelete(storeName, key) {
            const db = await openLocalDB();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(storeName, 'readwrite');
                tx.objectStore(storeName).delete(key);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error);
            });
        }
        function currentDataSnapshot() {
            return {
                budget: Number(state.budget) || 0,
                items: Array.isArray(state.items) ? state.items : [],
                customTemplates: Array.isArray(state.customTemplates) ? state.customTemplates : [],
                priceHistory: state.priceHistory && typeof state.priceHistory === 'object' ? state.priceHistory : {},
                updatedAt: new Date().toISOString()
            };
        }
        async function writeLocalData() {
            if (!state.currentUser) return;
            const snapshot = currentDataSnapshot();
            await idbPut('userData', { userId: state.currentUser.id, data: snapshot, dirty: !state.currentUser.isGuest, restorePending: false });
            return snapshot;
        }
        // One document per account: deterministic ID avoids collection-wide list/read access.
        async function findCloudDocument(userId) {
            try {
                return await appwriteDatabases.getDocument(
                    APPWRITE_CONFIG.databaseId,
                    APPWRITE_CONFIG.collectionId,
                    userId
                );
            } catch (error) {
                const code = Number(error?.code || error?.response?.code || 0);
                if (code === 404) return null;
                throw error;
            }
        }
        function dataFromCloudDocument(remote) {
            const items = JSON.parse(remote.items || '[]');
            const customTemplates = JSON.parse(remote.customTemplates || '[]');
            const priceHistory = JSON.parse(remote.priceHistory || '{}');
            return {
                budget: Math.max(0, Number(remote.budget) || 0),
                items: Array.isArray(items) ? items : [],
                customTemplates: Array.isArray(customTemplates) ? customTemplates : [],
                priceHistory: priceHistory && typeof priceHistory === 'object' && !Array.isArray(priceHistory) ? priceHistory : {},
                updatedAt: remote.updatedAt || remote.$updatedAt || remote.$createdAt || new Date().toISOString()
            };
        }
        function applyUserData(data) {
            state.budget = Math.max(0, Number(data.budget) || 0);
            state.items = Array.isArray(data.items) ? data.items : [];
            state.customTemplates = Array.isArray(data.customTemplates) ? data.customTemplates : [];
            state.priceHistory = data.priceHistory && typeof data.priceHistory === 'object' ? data.priceHistory : {};
        }
        async function syncCloudNow() {
            if (state.currentUser?.isGuest) {
                cloudSyncPending = false;
                setSyncIndicator('وضع الزائر - البيانات محفوظة في هذا المتصفح فقط', false);
                return;
            }
            if (!state.currentUser || !navigator.onLine || cloudSyncBusy) { cloudSyncPending = true; return; }
            cloudSyncBusy = true;
            try {
                await lastLocalWrite;
                let local = await idbGet('userData', state.currentUser.id);
                if (!local || !local.data) return;
                if (local.restorePending || cloudRestorePending) {
                    const remoteBeforeSync = await findCloudDocument(state.currentUser.id);
                    if (remoteBeforeSync) {
                        const remoteData = dataFromCloudDocument(remoteBeforeSync);
                        const remoteTime = Date.parse(remoteData.updatedAt) || 0;
                        const localTime = Date.parse(local.data.updatedAt) || 0;
                        if (!local.dirty || remoteTime > localTime) {
                            applyUserData(remoteData);
                            local = { userId: state.currentUser.id, data: remoteData, dirty: false, restorePending: false };
                            await idbPut('userData', local);
                            cloudRestorePending = false;
                            const budgetInput = document.getElementById('budget-input');
                            if (budgetInput) budgetInput.value = remoteData.budget.toFixed(3);
                            updateBudgetDashboard();
                            renderGroceryList();
                            setSyncIndicator('استرجعت آخر نسخة من السحابة', true);
                            return;
                        }
                    }
                    cloudRestorePending = false;
                    local = { ...local, dirty: true, restorePending: false };
                    await idbPut('userData', local);
                }
                if (!local.dirty) {
                    setSyncIndicator('متزامن مع السحابة', true);
                    return;
                }
                const d = local.data;
                const payload = {
                    userId: state.currentUser.id,
                    budget: Number(d.budget) || 0,
                    items: JSON.stringify(d.items || []),
                    customTemplates: JSON.stringify(d.customTemplates || []),
                    priceHistory: JSON.stringify(d.priceHistory || {}),
                    updatedAt: d.updatedAt || new Date().toISOString()
                };
                const existing = await findCloudDocument(state.currentUser.id);
                const permissions = [
                    appwritePermission.read(appwriteRole.user(state.currentUser.id)),
                    appwritePermission.update(appwriteRole.user(state.currentUser.id)),
                    appwritePermission.delete(appwriteRole.user(state.currentUser.id))
                ];
                if (existing) {
                    cloudDocumentId = existing.$id;
                    await appwriteDatabases.updateDocument(APPWRITE_CONFIG.databaseId, APPWRITE_CONFIG.collectionId, existing.$id, payload);
                } else {
                    try {
                        await appwriteDatabases.createDocument(APPWRITE_CONFIG.databaseId, APPWRITE_CONFIG.collectionId, state.currentUser.id, payload, permissions);
                    } catch (createError) {
                        const code = Number(createError?.code || createError?.response?.code || 0);
                        if (code !== 409) throw createError;
                        const raced = await findCloudDocument(state.currentUser.id);
                        if (!raced) throw createError;
                        await appwriteDatabases.updateDocument(APPWRITE_CONFIG.databaseId, APPWRITE_CONFIG.collectionId, raced.$id, payload);
                    }
                }
                const latest = await idbGet('userData', state.currentUser.id);
                if (latest && latest.data?.updatedAt === d.updatedAt) await idbPut('userData', { ...latest, dirty: false, restorePending: false });
                cloudSyncPending = false;
                setSyncIndicator('متزامن مع السحابة', true);
            } catch (error) {
                console.error('Appwrite sync error:', error);
                cloudSyncPending = true;
                setSyncIndicator(navigator.onLine ? 'تعذرت المزامنة - البيانات محفوظة في الهاتف' : 'دون إنترنت - البيانات محفوظة في الهاتف', false);
            } finally {
                cloudSyncBusy = false;
                if (cloudSyncPending && navigator.onLine && state.currentUser) {
                    cloudSyncPending = false;
                    clearTimeout(cloudSyncTimer);
                    cloudSyncTimer = setTimeout(() => syncCloudNow(), 1800);
                }
            }
        }
        function scheduleCloudSync() {
            if (!state.currentUser || state.currentUser.isGuest) return;
            clearTimeout(cloudSyncTimer);
            cloudSyncTimer = setTimeout(() => syncCloudNow(), 1200);
        }
        function setSyncIndicator(message, success) {
            let el = document.getElementById('cloud-sync-status');
            if (!el) {
                el = document.createElement('div');
                el.id = 'cloud-sync-status';
                el.className = 'fixed bottom-3 left-3 z-40 rounded-xl px-3 py-2 text-[11px] font-bold shadow-lg border bg-white/95 dark:bg-slate-900/95';
                document.body.appendChild(el);
            }
            el.textContent = (success ? '☁️ ' : '📴 ') + message;
            el.className = 'fixed bottom-3 left-3 z-40 rounded-xl px-3 py-2 text-[11px] font-bold shadow-lg border ' + (success ? 'text-emerald-700 border-emerald-200 bg-white/95 dark:bg-slate-900/95' : 'text-amber-700 border-amber-200 bg-white/95 dark:bg-slate-900/95');
        }
        window.addEventListener('online', () => { if (state.currentUser && !state.currentUser.isGuest) syncCloudNow(); });
        window.addEventListener('offline', () => {
            if (!state.currentUser) return;
            setSyncIndicator(state.currentUser.isGuest ? 'وضع الزائر - البيانات محفوظة محلياً فقط' : 'دون إنترنت - البيانات محفوظة في الهاتف', false);
        });

        // قائمة الاختصارات السريعة التونسية (Quick Presets)
        const TUNISIAN_PRESETS = [
            { name: 'خبز (باڨيت)', price: 0.250, category: 'مواد غذائية', priority: 'essential', icon: '🥖' },
            { name: 'حليب 1 لتر', price: 1.350, category: 'مواد غذائية', priority: 'essential', icon: '🥛' },
            { name: 'حارة عظم (4)', price: 1.400, category: 'مواد غذائية', priority: 'essential', icon: '🥚' },
            { name: 'زيت نباتي 1ل', price: 4.500, category: 'مواد غذائية', priority: 'essential', icon: '🌻' },
            { name: 'حكة طماطم 800غ', price: 3.900, category: 'مواد غذائية', priority: 'essential', icon: '🍅' },
            { name: 'هريسة عربي', price: 2.500, category: 'مواد غذائية', priority: 'optional', icon: '🌶️' },
            { name: 'باكو مقرونة', price: 0.450, category: 'مواد غذائية', priority: 'essential', icon: '🍝' },
            { name: 'كيلو دجاج', price: 9.500, category: 'لحوم وأجبان', priority: 'essential', icon: '🍗' },
            { name: 'باكو قهوة 250غ', price: 6.800, category: 'مواد غذائية', priority: 'optional', icon: '☕' },
            { name: 'كيلو سكر', price: 1.400, category: 'مواد غذائية', priority: 'essential', icon: '🧂' }
        ];

        // القائمة الأسبوعية الجاهزة (Weekly Template)
        const WEEKLY_TEMPLATE_ITEMS = [
            { name: '2 لتر حليب', price: 2.700, category: 'مواد غذائية', priority: 'essential' },
            { name: 'بلاطو عظم (15)', price: 5.200, category: 'مواد غذائية', priority: 'essential' },
            { name: 'كيلو بطاطا', price: 1.800, category: 'خضرة وغلة', priority: 'essential' },
            { name: 'كيلو طماطم كعب', price: 2.200, category: 'خضرة وغلة', priority: 'essential' },
            { name: 'فلفل وبصل وثوم', price: 3.500, category: 'خضرة وغلة', priority: 'essential' },
            { name: 'كيلو اسكالوب دجاج', price: 14.500, category: 'لحوم وأجبان', priority: 'essential' },
            { name: 'حكة طماطم معجونة', price: 3.900, category: 'مواد غذائية', priority: 'essential' },
            { name: '2 باكو مقرونة وكسكسي', price: 1.600, category: 'مواد غذائية', priority: 'essential' },
            { name: 'سائل جافيل وتنظيف', price: 4.800, category: 'منظفات', priority: 'essential' },
            { name: 'غلة الموسم', price: 6.000, category: 'خضرة وغلة', priority: 'optional' },
            { name: 'قهوة وبسكويت للصباح', price: 7.500, category: 'أخرى', priority: 'optional' }
        ];

        // قوالب افتراضية جاهزة قابلة لإعادة الاستعمال
        const DEFAULT_TEMPLATES = [
            {
                id: 'tpl_weekly',
                name: 'قضية الأسبوع الأساسية',
                icon: '🛒',
                isBuiltIn: true,
                items: WEEKLY_TEMPLATE_ITEMS
            },
            {
                id: 'tpl_breakfast',
                name: 'مستلزمات فطور الصباح',
                icon: '☕',
                isBuiltIn: true,
                items: [
                    { name: 'حليب 2 لتر', price: 2.700, category: 'مواد غذائية', priority: 'essential' },
                    { name: 'باكو قهوة 250غ', price: 6.800, category: 'مواد غذائية', priority: 'essential' },
                    { name: 'زبدة ومربى', price: 7.200, category: 'لحوم وأجبان', priority: 'optional' },
                    { name: 'جبن مثلثات / شرائح', price: 4.500, category: 'لحوم وأجبان', priority: 'essential' },
                    { name: 'خبز وبسكويت', price: 3.000, category: 'مواد غذائية', priority: 'essential' }
                ]
            },
            {
                id: 'tpl_monthly',
                name: 'عولة وقضية الشهر (مواد جافة ومنظفات)',
                icon: '📦',
                isBuiltIn: true,
                items: [
                    { name: 'بيدون زيت نباتي 5ل', price: 22.000, category: 'مواد غذائية', priority: 'essential' },
                    { name: '5 كيلو سكر وفرينة وسميد', price: 9.500, category: 'مواد غذائية', priority: 'essential' },
                    { name: '3 حكك طماطم معجونة', price: 11.700, category: 'مواد غذائية', priority: 'essential' },
                    { name: 'تشكيلة مقرونة وكسكسي وشربة', price: 6.500, category: 'مواد غذائية', priority: 'essential' },
                    { name: 'سائل غسيل ملابس (3ل)', price: 16.500, category: 'منظفات', priority: 'essential' },
                    { name: 'جافيل ومنظف أرضيات ومعون', price: 11.000, category: 'منظفات', priority: 'essential' }
                ]
            }
        ];

        // حالة التطبيق (Application State)
        let state = {
            currentUser: null,
            budget: 0,
            items: [],
            customTemplates: [],
            priceHistory: {},
            currentFilter: 'all',
            theme: 'light',
            calcMode: 'spent'
        };

        // أيقونات وألوان التصنيفات (متوافقة مع الوضع النهاري والليلي)
        const CATEGORY_BADGES = {
            'مواد غذائية': {
                emoji: '🥫',
                bg: 'bg-amber-50 dark:bg-amber-500/15',
                text: 'text-amber-800 dark:text-amber-300',
                border: 'border-amber-200/60 dark:border-amber-500/30',
                bar: 'bg-amber-500'
            },
            'خضرة وغلة': {
                emoji: '🥬',
                bg: 'bg-emerald-50 dark:bg-emerald-500/15',
                text: 'text-emerald-800 dark:text-emerald-300',
                border: 'border-emerald-200/60 dark:border-emerald-500/30',
                bar: 'bg-emerald-500'
            },
            'لحوم وأجبان': {
                emoji: '🍗',
                bg: 'bg-rose-50 dark:bg-rose-500/15',
                text: 'text-rose-800 dark:text-rose-300',
                border: 'border-rose-200/60 dark:border-rose-500/30',
                bar: 'bg-rose-500'
            },
            'منظفات': {
                emoji: '🧼',
                bg: 'bg-sky-50 dark:bg-sky-500/15',
                text: 'text-sky-800 dark:text-sky-300',
                border: 'border-sky-200/60 dark:border-sky-500/30',
                bar: 'bg-sky-500'
            },
            'أخرى': {
                emoji: '📦',
                bg: 'bg-slate-100 dark:bg-slate-800',
                text: 'text-slate-700 dark:text-slate-300',
                border: 'border-slate-200 dark:border-slate-700',
                bar: 'bg-slate-500'
            }
        };

        /**
         * توليد معرف فريد بسيط وآمن
         */
        function generateId() {
            return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 8);
        }

        /**
         * تنسيق المبلغ بالدينار التونسي (3 أرقام بعد الفاصل للمليمات)
         */
        // Currency display preference; all stored amounts and calculations remain in TND.
        let displayCurrency = (() => {
            try {
                const saved = localStorage.getItem('chnia_n9os_display_currency');
                return ['TND', 'EUR', 'GBP', 'USD'].includes(saved) ? saved : 'TND';
            } catch (_) { return 'TND'; }
        })();
        let currencyRates = { TND: 1 };
        let currencyRatesUpdatedAt = null;

        function formatTND(amount) {
            const num = Number.parseFloat(amount);
            const safeNum = Number.isFinite(num) ? num : 0;
            const rate = Number(currencyRates[displayCurrency]);
            const converted = displayCurrency === 'TND' || !Number.isFinite(rate) || rate <= 0 ? safeNum : safeNum * rate;
            const digits = displayCurrency === 'TND' ? 3 : 2;
            const symbols = { TND: 'د.ت', EUR: '€', GBP: '£', USD: '

        /**
         * عرض إشعار عائم (Toast)
         */
        function showToast(message, type = 'info') {
            const container = document.getElementById('toast-container');
            if (!container) return;

            const palette = {
                success: 'bg-emerald-600 text-white border-emerald-500',
                danger: 'bg-rose-600 text-white border-rose-500',
                warning: 'bg-amber-500 text-slate-950 border-amber-400',
                info: 'bg-slate-800 dark:bg-slate-900 text-white border-slate-700'
            };

            const toast = document.createElement('div');
            toast.className = `px-4 py-3 rounded-2xl shadow-xl border text-xs sm:text-sm font-bold text-center transition-all duration-300 opacity-0 -translate-y-2 ${palette[type] || palette.info}`;
            toast.textContent = message;

            container.appendChild(toast);

            requestAnimationFrame(() => {
                toast.classList.remove('opacity-0', '-translate-y-2');
                toast.classList.add('opacity-100', 'translate-y-0');
            });

            setTimeout(() => {
                toast.classList.remove('opacity-100', 'translate-y-0');
                toast.classList.add('opacity-0', '-translate-y-2');
                setTimeout(() => {
                    toast.remove();
                }, 300);
            }, 3000);
        }

        /**
         * عرض نافذة تأكيد مخصصة بدون استخدام confirm()
         */
        function showConfirmModal(title, message, onConfirm) {
            const modal = document.getElementById('confirm-modal');
            const titleEl = document.getElementById('confirm-title');
            const msgEl = document.getElementById('confirm-message');
            const okBtn = document.getElementById('confirm-ok-btn');
            const cancelBtn = document.getElementById('confirm-cancel-btn');

            if (!modal || !okBtn || !cancelBtn) {
                if (typeof onConfirm === 'function') onConfirm();
                return;
            }

            titleEl.textContent = title;
            msgEl.textContent = message;

            const closeConfirm = () => {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                okBtn.removeEventListener('click', handleOk);
                cancelBtn.removeEventListener('click', handleCancel);
            };

            const handleOk = () => {
                closeConfirm();
                if (typeof onConfirm === 'function') onConfirm();
            };

            const handleCancel = () => {
                closeConfirm();
            };

            okBtn.addEventListener('click', handleOk);
            cancelBtn.addEventListener('click', handleCancel);

            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        /**
         * تطبيق الوضع النهاري أو الليلي وتحديث النصوص والأيقونات
         */
        function applyTheme(theme) {
            const isDark = theme === 'dark';
            state.theme = isDark ? 'dark' : 'light';

            document.documentElement.classList.toggle('dark', isDark);
            document.body?.classList.toggle('dark', isDark);

            document.querySelectorAll('.theme-label').forEach(el => {
                if (el.closest('#auth-theme-toggle')) {
                    el.textContent = isDark ? 'الوضع النهاري' : 'الوضع الليلي';
                } else {
                    el.textContent = isDark ? 'نهاري' : 'ليلي';
                }
            });

            safeSetItem(STORAGE_KEYS.THEME, state.theme);
        }

        function toggleTheme() {
            applyTheme(state.theme === 'dark' ? 'light' : 'dark');
        }

        /**
         * تفعيل جلسة المستخدم والانتقال الفوري للواجهة الرئيسية
         */
        async function loginUser(user) {
            if (!user || !user.$id && !user.id) return;
            const uid = String(user.$id || user.id);
            const isGuest = Boolean(user.isGuest);
            state.currentUser = { id: uid, name: String(user.name || (isGuest ? 'زائر' : 'مستخدم')), identifier: String(user.email || user.identifier || ''), prefs: user.prefs || {}, isGuest };
            if (isGuest) {
                await idbPut('meta', { key: 'activeGuestUser', value: state.currentUser });
                await idbDelete('meta', 'cachedUser');
            } else {
                await idbPut('meta', { key: 'cachedUser', value: state.currentUser });
                await idbDelete('meta', 'activeGuestUser');
            }
            cloudDocumentId = null;
            const headerNameEl = document.getElementById('header-user-name');
            if (headerNameEl) headerNameEl.textContent = state.currentUser.name;
            await loadUserData();
            const budgetInput = document.getElementById('budget-input');
            if (budgetInput) budgetInput.value = (Number(state.budget) || 0).toFixed(3);
            document.getElementById('auth-screen')?.classList.add('hidden');
            document.getElementById('app-container')?.classList.remove('hidden');
            updateBudgetDashboard();
            renderGroceryList();
            window.Chnowan9osTour?.start();
            if (state.currentUser.isGuest) setSyncIndicator('وضع الزائر - البيانات محفوظة في هذا المتصفح فقط', false);
            else if (navigator.onLine) syncCloudNow();
            else setSyncIndicator('دون إنترنت - البيانات محفوظة في الهاتف', false);
        }

        async function logoutUser() {
            const wasGuest = Boolean(state.currentUser?.isGuest);
            try { await writeLocalData(); if (!wasGuest && navigator.onLine) await syncCloudNow(); } catch (e) { console.warn('Save before logout failed', e); }
            if (!wasGuest) {
                try { await appwriteAccount.deleteSession('current'); } catch (e) { console.warn('Appwrite logout:', e); }
            }
            state.currentUser = null;
            try {
                await idbDelete('meta', 'cachedUser');
                await idbDelete('meta', 'activeGuestUser');
            } catch (_) {}
            document.getElementById('app-container')?.classList.add('hidden');
            document.getElementById('auth-screen')?.classList.remove('hidden');
            showToast(wasGuest ? 'خرجت من وضع الزائر. بياناتك مازالت محفوظة في هذا المتصفح.' : 'تم تسجيل الخروج بنجاح.', 'info');
        }

        async function loadUserData() {
            if (!state.currentUser) return;
            const uid = state.currentUser.id;
            let local = await idbGet('userData', uid);
            if (local && local.data) {
                applyUserData(local.data);
                cloudRestorePending = Boolean(local.restorePending);
                if (!state.currentUser.isGuest && navigator.onLine && !local.dirty && !local.restorePending) {
                    try {
                        const remote = await findCloudDocument(uid);
                        if (remote) {
                            const remoteData = dataFromCloudDocument(remote);
                            if ((Date.parse(remoteData.updatedAt) || 0) > (Date.parse(local.data.updatedAt) || 0)) {
                                applyUserData(remoteData);
                                local = { userId: uid, data: remoteData, dirty: false, restorePending: false };
                                await idbPut('userData', local);
                            }
                        } else {
                            local = { ...local, dirty: true };
                            await idbPut('userData', local);
                        }
                    } catch (error) {
                        console.warn('Cloud refresh failed; retaining the local copy:', error);
                        setSyncIndicator('تعذر التحقق من السحابة؛ احتفظت بالنسخة المحلية', false);
                    }
                }
                return;
            }
            // An account already initialized on another device must not be overwritten by an empty offline cache.
            const wasInitialized = !state.currentUser.isGuest && state.currentUser.prefs?.chniaN9osFreshStartV1 === true;
            if (wasInitialized) {
                state.budget = 0;
                state.items = [];
                state.customTemplates = [];
                state.priceHistory = {};
                cloudRestorePending = true;
                await idbPut('userData', { userId: uid, data: currentDataSnapshot(), dirty: false, restorePending: true });
                if (navigator.onLine) {
                try {
                    const remote = await findCloudDocument(uid);
                    if (remote) {
                        const remoteData = dataFromCloudDocument(remote);
                        applyUserData(remoteData);
                        cloudRestorePending = false;
                        await idbPut('userData', { userId: uid, data: remoteData, dirty: false, restorePending: false });
                    } else {
                        cloudRestorePending = false;
                        await idbPut('userData', { userId: uid, data: currentDataSnapshot(), dirty: true, restorePending: false });
                    }
                } catch (error) {
                    console.warn('Cloud restore failed; leaving restore pending:', error);
                    setSyncIndicator('تعذّر استرجاع السحابة؛ لن أستبدل بياناتها', false);
                }
                }
                return;
            }
            state.budget = 0;
            state.items = [];
            state.customTemplates = [];
            state.priceHistory = {};
            cloudRestorePending = false;
            await idbPut('userData', { userId: uid, data: currentDataSnapshot(), dirty: !state.currentUser.isGuest, restorePending: false });
            if (!state.currentUser.isGuest && state.currentUser.prefs?.chniaN9osFreshStartV1 !== true && navigator.onLine) {
                try {
                    await appwriteAccount.updatePrefs({ ...(state.currentUser.prefs || {}), chniaN9osFreshStartV1: true });
                    state.currentUser.prefs = { ...(state.currentUser.prefs || {}), chniaN9osFreshStartV1: true };
                    await idbPut('meta', { key: 'cachedUser', value: state.currentUser });
                } catch (error) { console.warn('Could not mark fresh start in Appwrite prefs:', error); }
            }
        }

        function saveState() {
            if (!state.currentUser) return;
            lastLocalWrite = lastLocalWrite.then(() => writeLocalData()).catch(err => {
                console.error('IndexedDB save error:', err);
                setSyncIndicator('مشكلة في التخزين المحلي', false);
            });
            scheduleCloudSync();
        }

        function normalizeItemKey(name) {
            return (name || '').trim().toLowerCase();
        }

        /**
         * تحديث سجل الأسعار عند شراء منتج بسعر فعلي
         */
        function recordPurchasedPrice(name, price) {
            const key = normalizeItemKey(name);
            const numPrice = parseFloat(price) || 0;
            if (key && numPrice > 0) {
                state.priceHistory[key] = numPrice;
            }
        }

        /**
         * الحصول على شارة مقارنة السعر (Price Tracker Badge)
         */
        function getPriceComparisonBadge(item) {
            const key = normalizeItemKey(item.name);
            const lastPrice = state.priceHistory[key];
            const currentPrice = parseFloat(item.price) || 0;

            if (lastPrice === undefined || lastPrice <= 0 || currentPrice <= 0) return '';

            const diff = currentPrice - lastPrice;
            if (Math.abs(diff) < 0.005) {
                return `<span title="نفس آخر سوم مسجل" class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-slate-700">= نفس السوم</span>`;
            } else if (diff > 0) {
                return `<span title="السوم طلع! كان ${lastPrice.toFixed(3)} د.ت" class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">▲ غلا +${diff.toFixed(3)} (كان ${lastPrice.toFixed(3)})</span>`;
            } else {
                return `<span title="السوم هبط! كان ${lastPrice.toFixed(3)} د.ت" class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">▼ رخص -${Math.abs(diff).toFixed(3)} (كان ${lastPrice.toFixed(3)})</span>`;
            }
        }

        /**
         * تحديث حسابات الميزانية وشريط التقدم والتنبيهات
         */
        function updateBudgetDashboard() {
            // الحساب بالمليم الصحيح (1 د.ت = 1000 مليم) لتفادي أخطاء الكسور العشرية.
            const toMilli = value => {
                const n = Number(value);
                return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0;
            };
            const fromMilli = value => value / 1000;
            const budgetMilli = toMilli(state.budget);
            const items = Array.isArray(state.items) ? state.items : [];
            const priceMilli = item => toMilli(item?.price);
            const spentMilli = items.filter(item => item.purchased).reduce((sum, item) => sum + priceMilli(item), 0);
            const plannedMilli = items.reduce((sum, item) => sum + priceMilli(item), 0);
            const remainingMilli = budgetMilli - spentMilli;
            const spentTotal = fromMilli(spentMilli);
            const plannedTotal = fromMilli(plannedMilli);
            const remainingActual = fromMilli(remainingMilli);

            const spentEl = document.getElementById('spent-amount');
            const plannedEl = document.getElementById('planned-amount');
            const remainingEl = document.getElementById('remaining-amount');
            const remainingLabel = document.getElementById('remaining-label');
            const remainingCard = document.getElementById('remaining-card');
            if (spentEl) spentEl.textContent = formatTND(spentTotal);
            if (plannedEl) plannedEl.textContent = formatTND(plannedTotal);

            if (remainingEl && remainingLabel && remainingCard) {
                if (budgetMilli <= 0) {
                    remainingLabel.textContent = 'حدّد ميزانيتك';
                    remainingLabel.className = 'text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 block';
                    remainingEl.textContent = '—';
                    remainingEl.className = 'text-sm sm:text-lg font-extrabold text-slate-600 dark:text-slate-300 mt-1 block';
                    remainingCard.className = 'bg-slate-50 dark:bg-slate-700/30 rounded-2xl p-3 text-center border border-slate-200 dark:border-slate-600 transition-colors';
                } else if (remainingMilli < 0) {
                    remainingLabel.textContent = 'تجاوزت المصروفات الميزانية';
                    remainingLabel.className = 'text-[11px] sm:text-xs font-semibold text-rose-700 dark:text-rose-300 block';
                    remainingEl.textContent = '-' + formatTND(Math.abs(remainingActual));
                    remainingEl.className = 'text-sm sm:text-lg font-extrabold text-rose-600 dark:text-rose-400 mt-1 block';
                    remainingCard.className = 'bg-rose-50 dark:bg-rose-500/15 rounded-2xl p-3 text-center border border-rose-200 dark:border-rose-500/30 transition-colors';
                } else {
                    remainingLabel.textContent = 'المتبقي من الميزانية';
                    remainingLabel.className = 'text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-300 block';
                    remainingEl.textContent = formatTND(remainingActual);
                    remainingEl.className = 'text-sm sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 block';
                    remainingCard.className = 'bg-emerald-50/80 dark:bg-emerald-500/10 rounded-2xl p-3 text-center border border-emerald-100 dark:border-emerald-500/20 transition-colors';
                }
            }

            // الاستهلاك الفعلي = ما تم شراؤه فقط، وليس كامل القائمة المخطط لها.
            const hasBudget = budgetMilli > 0;
            const percentage = hasBudget ? Math.round((spentMilli / budgetMilli) * 100) : 0;
            const progressBar = document.getElementById('budget-progress-bar');
            const progressText = document.getElementById('budget-percentage-text');
            const alertBox = document.getElementById('budget-alert-box');
            const alertIcon = document.getElementById('budget-alert-icon');
            const alertText = document.getElementById('budget-alert-text');
            const width = Math.min(percentage, 100);
            if (progressBar) {
                progressBar.style.width = (hasBudget ? width : 0) + '%';
                progressBar.className = 'h-full rounded-full transition-all duration-500 ' + (!hasBudget ? 'bg-slate-300 dark:bg-slate-600' : percentage > 100 ? 'bg-rose-500' : percentage >= 80 ? 'bg-amber-500' : 'bg-emerald-600');
            }
            if (progressText) {
                progressText.textContent = hasBudget ? percentage + '%' : '—';
                progressText.className = 'font-extrabold ' + (!hasBudget ? 'text-slate-500' : percentage > 100 ? 'text-rose-600' : percentage >= 80 ? 'text-amber-600' : 'text-emerald-700');
            }
            if (alertBox && alertIcon && alertText) {
                const plannedOver = hasBudget && plannedMilli > budgetMilli;
                alertBox.className = 'mt-3.5 rounded-2xl p-3 text-xs sm:text-sm font-semibold flex items-center gap-2.5 ' +
                    (!hasBudget ? 'bg-slate-50 dark:bg-slate-700/30 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600' :
                    remainingMilli < 0 ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-500/30' :
                    plannedOver ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30' :
                    percentage >= 80 ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30' :
                    'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-500/30');
                alertIcon.textContent = !hasBudget ? '💡' : remainingMilli < 0 ? '🚨' : (plannedOver || percentage >= 80) ? '⚠️' : '✨';
                alertText.textContent = !hasBudget ? 'أدخل ميزانيتك باش نحسبولك المصروف والمتبقي.' :
                    remainingMilli < 0 ? 'المصروف الفعلي تجاوز الميزانية بـ ' + formatTND(Math.abs(remainingActual)) + '.' :
                    plannedOver ? 'مجموع القائمة يفوق الميزانية بـ ' + formatTND(fromMilli(plannedMilli - budgetMilli)) + '؛ موش الكلّ تشرا، راجع القائمة قبل ما تكمل.' :
                    percentage >= 80 ? 'استهلكت فعلياً ' + percentage + '%؛ المتبقي ' + formatTND(remainingActual) + '.' :
                    'أمورك مريڨلة! المصروف الفعلي ' + formatTND(spentTotal) + ' والمتبقي ' + formatTND(remainingActual) + '.';
            }
            renderCategoryStats(plannedTotal);
        }

        /**
         * عرض إحصائيات المصروف حسب التصنيف
         */
        function renderCategoryStats(totalListCost) {
            const container = document.getElementById('category-stats-list');
            if (!container) return;

            const categories = Object.keys(CATEGORY_BADGES);
            container.innerHTML = '';

            if (totalListCost <= 0 || state.items.length === 0) {
                container.innerHTML = '<p class="text-xs text-slate-400 text-center py-2">ما فماش مصاريف مسجلة في القائمة حالياً.</p>';
                return;
            }

            categories.forEach(cat => {
                const catItems = state.items.filter(i => i.category === cat);
                const catTotal = catItems.reduce((sum, i) => sum + (parseFloat(i.price) || 0), 0);
                const pct = Math.round((catTotal / totalListCost) * 100);
                const badge = CATEGORY_BADGES[cat];

                const row = document.createElement('div');
                row.className = 'bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-2.5 border border-slate-100 dark:border-slate-800';
                row.innerHTML = `
                    <div class="flex items-center justify-between text-xs font-bold mb-1.5">
                        <span class="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                            <span>${badge.emoji}</span>
                            <span>${cat}</span>
                            <span class="text-[10px] text-slate-400 font-semibold">(${catItems.length})</span>
                        </span>
                        <div class="flex items-center gap-2">
                            <span class="text-slate-500 dark:text-slate-400">${pct}%</span>
                            <span class="text-slate-900 dark:text-white font-extrabold" dir="ltr">${formatTND(catTotal)}</span>
                        </div>
                    </div>
                    <div class="w-full h-2 bg-slate-200/70 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div class="h-full ${badge.bar} rounded-full transition-all duration-500" style="width: ${pct}%"></div>
                    </div>
                `;
                container.appendChild(row);
            });
        }

        /**
         * مشاركة القائمة عبر واتساب ونسخها للحافظة
         */
        function shareListOnWhatsApp() {
            const unpurchasedItems = state.items.filter(i => !i.purchased);
            const itemsToShare = unpurchasedItems.length > 0 ? unpurchasedItems : state.items;

            if (itemsToShare.length === 0) {
                showToast('القفة فارغة! زيد حاجات قبل ما تبعث القائمة.', 'warning');
                return;
            }

            const title = unpurchasedItems.length > 0
                ? '🛒 *قضية الدار الناقصة (شنية نقص اليوم؟)*'
                : '🛒 *قائمة قضية الدار الكاملة*';

            let messageLines = [title, ''];
            let totalCost = 0;

            itemsToShare.forEach((item, idx) => {
                const price = parseFloat(item.price) || 0;
                totalCost += price;
                const priorityTag = item.priority === 'essential' ? '🔴' : '🟡';
                messageLines.push(`${idx + 1}. ${priorityTag} ${item.name} — *${price.toFixed(3)} د.ت*`);
            });

            messageLines.push('');
            messageLines.push(`💰 *المجموع التقديري:* ${totalCost.toFixed(3)} د.ت`);
            messageLines.push(`📊 *الميزانية المرصودة:* ${state.budget.toFixed(3)} د.ت`);

            const fullText = messageLines.map(line => window.tr ? window.tr(line) : line).join('\n');

            const tempTextArea = document.createElement('textarea');
            tempTextArea.value = fullText;
            document.body.appendChild(tempTextArea);
            tempTextArea.select();
            try {
                document.execCommand('copy');
                showToast('تنسخت القائمة وجاري فتح واتساب...', 'success');
            } catch (err) {
                showToast('جاري فتح واتساب لمشاركة القائمة...', 'info');
            }
            document.body.removeChild(tempTextArea);

            const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
            window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
        }

        /**
         * عرض أزرار الاختصارات التونسية السريعة
         */
        function renderPresets() {
            const container = document.getElementById('presets-container');
            if (!container) return;
            container.innerHTML = '';

            TUNISIAN_PRESETS.forEach(preset => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'flex-shrink-0 bg-slate-50 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-emerald-500/15 hover:border-blue-300 dark:hover:border-emerald-500/40 active:scale-95 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition flex items-center gap-1.5 shadow-sm';
                btn.innerHTML = `
                    <span>${preset.icon}</span>
                    <span>${preset.name}</span>
                    <span class="text-[10px] text-blue-700 dark:text-amber-300 font-extrabold bg-blue-100/70 dark:bg-amber-500/15 px-1.5 py-0.5 rounded-lg" dir="ltr">${preset.price.toFixed(3)}</span>
                `;
                btn.addEventListener('click', () => {
                    addItem(preset.name, preset.price, preset.category, preset.priority);
                });
                container.appendChild(btn);
            });
        }

        /**
         * عرض قائمة القضية حسب الفلتر المختار
         */
        function renderGroceryList() {
            const container = document.getElementById('grocery-list-container');
            const emptyState = document.getElementById('empty-state');
            const countBadge = document.getElementById('items-count-badge');
            if (!container || !emptyState || !countBadge) return;

            const filteredItems = state.items.filter(item => {
                if (state.currentFilter === 'essential') return item.priority === 'essential';
                if (state.currentFilter === 'pending') return !item.purchased;
                if (state.currentFilter === 'purchased') return item.purchased;
                return true;
            });

            countBadge.textContent = filteredItems.length;
            container.innerHTML = '';

            if (filteredItems.length === 0) {
                emptyState.classList.remove('hidden');
                return;
            } else {
                emptyState.classList.add('hidden');
            }

            filteredItems.forEach(item => {
                const catStyle = CATEGORY_BADGES[item.category] || CATEGORY_BADGES['أخرى'];
                const isEssential = item.priority === 'essential';
                const priceTrackerBadge = getPriceComparisonBadge(item);

                const card = document.createElement('div');
                card.className = `group flex items-center justify-between gap-2.5 p-3 sm:p-3.5 rounded-2xl border transition-all ${
                    item.purchased
                        ? 'bg-slate-50/80 dark:bg-slate-800/30 border-slate-200/70 dark:border-slate-800/80 opacity-75'
                        : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-emerald-500/50 shadow-sm'
                }`;

                card.innerHTML = `
                    <!-- الجزء الأيمن: زر الشراء + الاسم + الشارات -->
                    <div class="flex items-center gap-3 flex-1 min-w-0">
                        <button
                            type="button"
                            data-action="toggle"
                            data-id="${escapeHTML(item.id)}"
                            aria-label="تحديد كمقضي"
                            class="w-7 h-7 rounded-xl flex-shrink-0 flex items-center justify-center border-2 transition ${
                                item.purchased
                                    ? 'bg-blue-600 dark:bg-emerald-500 border-blue-600 dark:border-emerald-500 text-white'
                                    : 'border-slate-300 dark:border-slate-600 hover:border-blue-500 dark:hover:border-emerald-400 bg-white dark:bg-slate-900'
                            }"
                        >
                            ${item.purchased ? '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>' : ''}
                        </button>

                        <div class="min-w-0 flex-1">
                            <p class="text-sm sm:text-base font-bold truncate ${item.purchased ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'}">
                                ${escapeHTML(item.name)}
                            </p>
                            <div class="flex flex-wrap items-center gap-1.5 mt-1">
                                <!-- شارة الأولوية (قابلة للتبديل بالضغط) -->
                                <button
                                    type="button"
                                    data-action="priority"
                                    data-id="${escapeHTML(item.id)}"
                                    title="اضغط لتبديل الأولوية"
                                    class="text-[11px] font-bold px-2 py-0.5 rounded-lg border transition ${
                                        isEssential
                                            ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30 hover:bg-rose-100'
                                            : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100'
                                    }"
                                >
                                    ${isEssential ? '🔴 ضروري' : '🟡 كي يفضل فلوس'}
                                </button>

                                <!-- شارة التصنيف -->
                                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${catStyle.bg} ${catStyle.text} ${catStyle.border}">
                                    ${catStyle.emoji} ${escapeHTML(item.category || 'أخرى')}
                                </span>

                                <!-- شارة مقارنة السعر -->
                                ${priceTrackerBadge}
                            </div>
                        </div>
                    </div>

                    <!-- الجزء الأيسر: السوم القابل للتعديل + زر الحذف -->
                    <div class="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                        <div class="flex items-center bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 focus-within:border-blue-600 dark:focus-within:border-emerald-500 rounded-xl px-2 py-1">
                            <input
                                type="number"
                                step="0.050"
                                min="0"
                                value="${(parseFloat(item.price) || 0).toFixed(3)}"
                                data-action="price"
                                data-id="${escapeHTML(item.id)}"
                                aria-label="تعديل سوم ${escapeHTML(item.name)}"
                                dir="ltr"
                                class="w-16 sm:w-20 bg-transparent text-left text-xs sm:text-sm font-extrabold text-slate-800 dark:text-amber-300 focus:outline-none"
                            >
                            <span class="text-[10px] font-bold text-slate-400 mr-1 select-none">د.ت</span>
                        </div>

                        <button
                            type="button"
                            data-action="delete"
                            data-id="${escapeHTML(item.id)}"
                            aria-label="حذف"
                            class="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-xl transition"
                        >
                            <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                            </svg>
                        </button>
                    </div>
                `;

                container.appendChild(card);
            });
        }

        /**
         * حماية النصوص من حقن HTML
         */
        function escapeHTML(str) {
            const div = document.createElement('div');
            div.textContent = str;
            return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        }

        /**
         * إضافة عنصر جديد للقائمة
         */
        function addItem(name, price, category, priority) {
            const cleanName = name.trim();
            const parsedPrice = parseFloat(price) || 0;
            const prevPrice = state.priceHistory[normalizeItemKey(cleanName)];

            const newItem = {
                id: generateId(),
                name: cleanName,
                price: parsedPrice,
                category: category || 'مواد غذائية',
                priority: priority || 'essential',
                purchased: false
            };

            state.items.unshift(newItem);
            syncApp();

            if (prevPrice !== undefined && parsedPrice > 0 && Math.abs(parsedPrice - prevPrice) >= 0.005) {
                if (parsedPrice > prevPrice) {
                    showToast(`تزادت "${newItem.name}" — رد بالك السوم طلع (+${(parsedPrice - prevPrice).toFixed(3)} د.ت)!`, 'warning');
                } else {
                    showToast(`تزادت "${newItem.name}" — ممتاز السوم هبط (-${(prevPrice - parsedPrice).toFixed(3)} د.ت)!`, 'success');
                }
            } else {
                showToast(`تزادت "${newItem.name}" للقفة!`, 'success');
            }
        }

        /**
         * =========================================================
         * وظائف الميزات المتقدمة (Templates, Change Calc, PNG, Backup)
         * =========================================================
         */

        function openModal(modalId) {
            const modal = document.getElementById(modalId);
            if (!modal) return;
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        function closeModal(modalId) {
            const modal = document.getElementById(modalId);
            if (!modal) return;
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        /**
         * 1. عرض وإدارة القوالب الجاهزة (Templates)
         */
        function renderTemplatesList() {
            const container = document.getElementById('templates-list-container');
            if (!container) return;

            const allTemplates = [...state.customTemplates, ...DEFAULT_TEMPLATES];
            container.innerHTML = '';

            allTemplates.forEach(tpl => {
                const totalTplPrice = tpl.items.reduce((sum, i) => sum + (parseFloat(i.price) || 0), 0);
                const card = document.createElement('div');
                card.className = 'bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 flex items-center justify-between gap-3';

                card.innerHTML = `
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2">
                            <span class="text-lg">${escapeHTML(tpl.icon || '📋')}</span>
                            <h5 class="text-sm font-extrabold text-slate-800 dark:text-white truncate">${escapeHTML(tpl.name)}</h5>
                            ${!tpl.isBuiltIn ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300">مخصص</span>' : ''}
                        </div>
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            ${tpl.items.length} حاجات • المجموع التقديري: <strong class="text-slate-700 dark:text-amber-300" dir="ltr">${formatTND(totalTplPrice)}</strong>
                        </p>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                        <button type="button" data-apply-tpl="${escapeHTML(tpl.id)}" class="bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition">
                            + أدرج
                        </button>
                        ${!tpl.isBuiltIn ? `
                            <button type="button" data-delete-tpl="${escapeHTML(tpl.id)}" title="حذف القالب" class="p-2 text-slate-400 hover:text-rose-500 rounded-xl transition">
                                🗑️
                            </button>
                        ` : ''}
                    </div>
                `;
                container.appendChild(card);
            });
        }

        function applyTemplateById(tplId) {
            const allTemplates = [...state.customTemplates, ...DEFAULT_TEMPLATES];
            const tpl = allTemplates.find(t => t.id === tplId);
            if (!tpl) return;

            const newItems = tpl.items.map(item => ({
                id: generateId(),
                name: item.name,
                price: parseFloat(item.price) || 0,
                category: item.category || 'مواد غذائية',
                priority: item.priority || 'essential',
                purchased: false
            }));

            state.items = [...newItems, ...state.items];
            syncApp();
            closeModal('templates-modal');
            showToast(`تم إدراج "${tpl.name}" (${newItems.length} حاجات) في قفتك!`, 'success');
        }

        /**
         * 2. تحديث حاسبة "قداش نرجّع صرف؟"
         */
        function updateChangeCalculator() {
            const billTotal = state.calcMode === 'spent'
                ? state.items.filter(i => i.purchased).reduce((s, i) => s + (parseFloat(i.price) || 0), 0)
                : state.items.reduce((s, i) => s + (parseFloat(i.price) || 0), 0);

            document.getElementById('calc-bill-total').textContent = formatTND(billTotal);

            const paidVal = parseFloat(document.getElementById('calc-paid-input').value) || 0;
            const diff = paidVal - billTotal;

            const resultBox = document.getElementById('calc-result-box');
            const resultLabel = document.getElementById('calc-result-label');
            const resultAmount = document.getElementById('calc-result-amount');

            if (paidVal <= 0) {
                resultBox.className = 'rounded-2xl p-4 text-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-all';
                resultLabel.className = 'text-xs font-bold text-slate-500 dark:text-slate-400 block';
                resultLabel.textContent = 'حط المبلغ اللي مديتو الفوق باش تشوف الصرف';
                resultAmount.className = 'text-2xl sm:text-3xl font-black text-slate-700 dark:text-slate-200 mt-1 block';
                resultAmount.textContent = '0.000 د.ت';
            } else if (diff < -0.0001) {
                resultBox.className = 'rounded-2xl p-4 text-center bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 transition-all';
                resultLabel.className = 'text-xs font-bold text-rose-700 dark:text-rose-300 block';
                resultLabel.textContent = '⚠️ المبلغ ناقص! مازلت تزيد تخلص:';
                resultAmount.className = 'text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 mt-1 block';
                resultAmount.textContent = formatTND(Math.abs(diff));
            } else {
                resultBox.className = 'rounded-2xl p-4 text-center bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 transition-all';
                resultLabel.className = 'text-xs font-bold text-emerald-700 dark:text-emerald-300 block';
                resultLabel.textContent = '✅ لازم يرجّعلك صرف بالضبط:';
                resultAmount.className = 'text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-400 mt-1 block';
                resultAmount.textContent = formatTND(diff);
            }
        }

        /**
         * 3. توليد بطاقة قائمة القضية كصورة PNG عالية الدقة (HTML5 Canvas)
         */
        function generateListImageCard() {
            const itemsToExport = state.items.filter(i => !i.purchased).length > 0
                ? state.items.filter(i => !i.purchased)
                : state.items;

            if (itemsToExport.length === 0) {
                showToast('قفتك فارغة! زيد حاجات قبل ما تصدر الصورة.', 'warning');
                return false;
            }

            const sortedItems = [...itemsToExport].sort((a, b) => {
                if (a.priority !== b.priority) return a.priority === 'essential' ? -1 : 1;
                return 0;
            });

            const canvas = document.getElementById('export-canvas');
            const ctx = canvas.getContext('2d');

            const width = 800;
            const headerHeight = 190;
            const rowHeight = 58;
            const footerHeight = 160;
            const height = headerHeight + (sortedItems.length * rowHeight) + footerHeight;

            canvas.width = width;
            canvas.height = height;

            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(0, 0, width, height);

            const grad = ctx.createLinearGradient(0, 0, width, headerHeight);
            grad.addColorStop(0, '#1e3a8a');
            grad.addColorStop(1, '#312e81');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, headerHeight);

            ctx.direction = 'rtl';
            ctx.textAlign = 'right';

            ctx.fillStyle = '#ffffff';
            ctx.font = '900 38px Cairo, sans-serif';
            ctx.fillText('🛒 شنية نقص اليوم؟', width - 45, 72);

            const todayStr = new Date().toLocaleDateString(window.appLocale ? window.appLocale() : 'ar-TN', { year: 'numeric', month: 'long', day: 'numeric' });
            ctx.fillStyle = '#bae6fd';
            ctx.font = '700 21px Cairo, sans-serif';
            ctx.fillText(`قائمة قضية: ${state.currentUser ? state.currentUser.name : 'الدار'}  •  ${todayStr}`, width - 45, 118);

            ctx.fillStyle = '#e0e7ff';
            ctx.font = '600 18px Cairo, sans-serif';
            ctx.fillText(`عدد الحاجات: ${sortedItems.length}   |   الميزانية المرصودة: ${state.budget.toFixed(3)} د.ت`, width - 45, 155);

            let totalSum = 0;
            sortedItems.forEach((item, idx) => {
                const y = headerHeight + 18 + (idx * rowHeight);
                const price = parseFloat(item.price) || 0;
                totalSum += price;

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(36, y, width - 72, rowHeight - 10);
                ctx.strokeStyle = '#e2e8f0';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(36, y, width - 72, rowHeight - 10);

                const isEss = item.priority === 'essential';
                ctx.fillStyle = isEss ? '#e11d48' : '#d97706';
                ctx.beginPath();
                ctx.arc(width - 62, y + 24, 7, 0, Math.PI * 2);
                ctx.fill();

                ctx.textAlign = 'right';
                ctx.fillStyle = '#0f172a';
                ctx.font = '700 22px Cairo, sans-serif';
                ctx.fillText(`${item.name}`, width - 82, y + 31);

                ctx.textAlign = 'left';
                ctx.fillStyle = '#1d4ed8';
                ctx.font = '800 22px Cairo, sans-serif';
                ctx.fillText(`${price.toFixed(3)} د.ت`, 56, y + 31);
            });

            const footerY = headerHeight + (sortedItems.length * rowHeight) + 32;
            ctx.fillStyle = '#eff6ff';
            ctx.fillRect(36, footerY, width - 72, 76);
            ctx.strokeStyle = '#93c5fd';
            ctx.lineWidth = 2;
            ctx.strokeRect(36, footerY, width - 72, 76);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#1e3a8a';
            ctx.font = '800 24px Cairo, sans-serif';
            ctx.fillText('💰 المجموع التقديري للقائمة:', width - 58, footerY + 46);

            ctx.textAlign = 'left';
            ctx.fillStyle = '#047857';
            ctx.font = '900 28px Cairo, sans-serif';
            ctx.fillText(`${totalSum.toFixed(3)} د.ت`, 58, footerY + 47);

            ctx.textAlign = 'center';
            ctx.fillStyle = '#64748b';
            ctx.font = '600 16px Cairo, sans-serif';
            ctx.fillText('تم التوليد عبر تطبيق "شنية نقص اليوم؟" — قضية الدار والميزانية الذكية', width / 2, height - 22);

            const dataUrl = canvas.toDataURL('image/png');
            document.getElementById('exported-preview-img').src = dataUrl;
            return true;
        }

        function isStrongPassword(p) {
            return typeof p === 'string' && p.length >= 10 && p.length <= 256 && /\p{L}/u.test(p) && /\p{N}/u.test(p);
        }

        // يقبل من ملف النسخة الاحتياطية كان الأنواع الصحيحة
        function sanitizeBackup(data) {
            const obj = v => v && typeof v === 'object' && !Array.isArray(v);
            const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e9) : 0; };
            const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
            const list = (v, max) => (Array.isArray(v) ? v.filter(obj).slice(0, max) : []);
            const item = i => ({ ...i, id: text(i.id, 64) || 'id_' + crypto.randomUUID(), name: text(i.name, 120), category: text(i.category, 40), priority: text(i.priority, 20), price: num(i.price), purchased: i.purchased === true });
            const items = list(data.items, 500).map(item).filter(i => i.name);
            const customTemplates = list(data.customTemplates, 50).map(t => ({ ...t, id: text(t.id, 64) || 'id_' + crypto.randomUUID(), name: text(t.name, 80), icon: text(t.icon, 8), items: list(t.items, 200).map(item).filter(i => i.name) }));
            const priceHistory = {};
            if (obj(data.priceHistory)) {
                for (const [k, v] of Object.entries(data.priceHistory).slice(0, 2000)) {
                    if (k !== '__proto__' && num(v)) priceHistory[k.slice(0, 120)] = num(v);
                }
            }
            return { budget: num(data.budget), items, customTemplates, priceHistory };
        }

        /**
         * 4. تصدير واسترجاع النسخة الاحتياطية (JSON Backup & Restore)
         */
        function exportAccountBackup() {
            if (!state.currentUser) return;

            const backupPayload = {
                app: 'chnia-n9os-lyoum',
                version: 2,
                exportedAt: new Date().toISOString(),
                userName: state.currentUser.name,
                data: {
                    budget: state.budget,
                    items: state.items,
                    customTemplates: state.customTemplates,
                    priceHistory: state.priceHistory
                }
            };

            const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const dateTag = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `chnia-n9os-backup-${dateTag}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            showToast('تم تحميل ملف النسخة الاحتياطية بنجاح!', 'success');
        }

        function importAccountBackup(file) {
            if (!file) return;
            if (file.size > 1024 * 1024) return showToast('الملف كبير برشة.', 'danger');
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const parsed = JSON.parse(event.target.result);
                    if (!parsed || parsed.app !== 'chnia-n9os-lyoum' || !parsed.data) {
                        showToast('الملف هذا موش نسخة احتياطية صالحة للتطبيق!', 'danger');
                        return;
                    }

                    const clean = sanitizeBackup(parsed.data);
                    state.budget = clean.budget;
                    state.items = clean.items;
                    state.customTemplates = clean.customTemplates;
                    state.priceHistory = clean.priceHistory;

                    document.getElementById('budget-input').value = state.budget.toFixed(3);
                    syncApp();
                    closeModal('backup-modal');
                    showToast('تم استرجاع معطياتك وقوالبك بنجاح! 🎉', 'success');
                } catch (err) {
                    showToast('صار خطأ في قراءة الملف، ثبت إنه ملف JSON صحيح.', 'danger');
                }
            };
            reader.readAsText(file);
        }

        /**
         * تحديث الواجهة بالكامل وحفظ المعطيات
         */
        function syncApp() {
            saveState();
            updateBudgetDashboard();
            renderGroceryList();
        }

        /**
         * تهيئة الأحداث عند تحميل الصفحة
         */
        document.addEventListener('DOMContentLoaded', async () => {
            // Register immediately so the PWA shell can cache while the account session check is in flight.
            if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW registration failed', err));

            // 0. استرجاع الثيم المحفوظ مسبقاً (نهاري أو ليلي)
            const savedTheme = safeGetItem(STORAGE_KEYS.THEME);
            if (savedTheme === 'dark' || savedTheme === 'light') {
                applyTheme(savedTheme);
            } else {
                applyTheme('light');
            }

            // ربط أزرار تبديل الثيم (في شاشة الدخول وفي الهيدر الرئيسي)
            document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);
            document.getElementById('auth-theme-toggle').addEventListener('click', toggleTheme);

            // Keep optional preset rendering from blocking auth controls.
            try { renderPresets(); } catch (error) { console.error('Preset rendering failed:', error); }

            const currencyPicker = document.getElementById('display-currency');
            if (currencyPicker) {
                currencyPicker.value = displayCurrency;
                currencyPicker.addEventListener('change', () => setDisplayCurrency(currencyPicker.value));
            }
            refreshCurrencyRates();

            // 1. إعداد تبويبات شاشة تسجيل الدخول / حساب جديد
            const tabLogin = document.getElementById('tab-login');
            const tabSignup = document.getElementById('tab-signup');
            const loginForm = document.getElementById('login-form');
            const signupForm = document.getElementById('signup-form');

            tabLogin.addEventListener('click', () => {
                tabLogin.className = 'auth-tab-btn py-2.5 rounded-xl text-sm font-bold bg-white dark:bg-slate-900 text-blue-700 dark:text-emerald-400 shadow-sm transition';
                tabSignup.className = 'auth-tab-btn py-2.5 rounded-xl text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition';
                loginForm.classList.remove('hidden');
                signupForm.classList.add('hidden');
            });

            const showAuthForm = (mode) => {
                const signup = mode === 'signup';
                loginForm.classList.toggle('hidden', signup);
                signupForm.classList.toggle('hidden', !signup);
                tabLogin.classList.toggle('bg-white', !signup);
                tabLogin.classList.toggle('dark:bg-slate-900', !signup);
                tabLogin.classList.toggle('text-blue-700', !signup);
                tabLogin.classList.toggle('dark:text-emerald-400', !signup);
                tabLogin.classList.toggle('shadow-sm', !signup);
                tabSignup.classList.toggle('bg-white', signup);
                tabSignup.classList.toggle('dark:bg-slate-900', signup);
                tabSignup.classList.toggle('text-blue-700', signup);
                tabSignup.classList.toggle('dark:text-emerald-400', signup);
                tabSignup.classList.toggle('shadow-sm', signup);
            };
            tabLogin.addEventListener('click', () => showAuthForm('login'));
            tabSignup.addEventListener('click', () => showAuthForm('signup'));

            const forgotPasswordBtn = document.getElementById('forgot-password-btn');
            forgotPasswordBtn?.addEventListener('click', async () => {
                const emailInput = document.getElementById('login-identifier');
                const email = (emailInput?.value || window.prompt('اكتب البريد الإلكتروني المرتبط بحسابك:') || '').trim().toLowerCase();
                if (!email) return;
                if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    showToast('ثبت البريد الإلكتروني واكتب عنواناً صحيحاً.', 'warning');
                    return;
                }
                try {
                    await appwriteAccount.createRecovery(email, window.location.origin + window.location.pathname + '?flow=recovery');
                    showToast('بعثنالك رابط استرجاع كلمة السر في بريدك الإلكتروني.', 'success');
                } catch (error) {
                    console.error('Password recovery failed:', error);
                    showToast('ما نجّمش نبعث رابط الاسترجاع. ثبت البريد أو حاول بعد شوية.', 'danger');
                }
            });

            // تسجيل الدخول عبر Appwrite (البريد الإلكتروني وكلمة السر)
            loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const email = document.getElementById('login-identifier').value.trim().toLowerCase();
                const password = document.getElementById('login-password').value;
                if (!email || !password) return showToast('اكتب البريد الإلكتروني وكلمة السر.', 'warning');
                try {
                    await appwriteAccount.createEmailPasswordSession(email, password);
                    const user = await appwriteAccount.get();
                    loginForm.reset();
                    await loginUser(user);
                    showToast('مرحبا بيك من جديد!', 'success');
                } catch (error) {
                    console.error(error);
                    const authMessage = error?.message || error?.type || 'خطأ غير معروف';
                    console.error('Appwrite email login failed:', authMessage);
                    showToast(
                        error?.code === 401 || /invalid_credentials|user_invalid_credentials/i.test(error?.type || '')
                            ? 'البريد الإلكتروني أو كلمة السر غالطين.'
                            : 'تعذّر الاتصال بخدمة تسجيل الدخول. حاول بعد شوية.',
                        'danger'
                    );
                }
            });

            // إنشاء حساب Appwrite ثم فتح جلسة مباشرة دون انتظار تأكيد البريد
            signupForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = document.getElementById('signup-name').value.trim();
                const email = document.getElementById('signup-identifier').value.trim().toLowerCase();
                const password = document.getElementById('signup-password').value;
                if (!name || !email || !isStrongPassword(password)) return showToast('اكتب اسمك وبريدك، وكلمة السر 10 أحرف على الأقل فيها حروف وأرقام.', 'warning');
                try {
                    await appwriteAccount.create(appwriteID.unique(), email, password, name);
                    await appwriteAccount.createEmailPasswordSession(email, password);
                    const user = await appwriteAccount.get();
                    signupForm.reset();
                    appwriteAccount.createVerification(location.origin + '/?flow=verify').catch(e => console.warn('Verification mail:', e?.message));
                    await loginUser(user);
                    showToast('تم إنشاء الحساب والدخول مباشرة!', 'success');
                } catch (error) {
                    console.error(error);
                    const msg = 'تعذر إنشاء الحساب. ثبت البيانات، وإذا عندك حساب جرّب تسجيل الدخول.';
                    showToast(msg, 'danger');
                }
            });

            // الدخول كزائر ينشئ مساحة محلية منفصلة ولا يتصل بـ Appwrite للحفظ أو المزامنة.
            document.getElementById('guest-login-btn').addEventListener('click', async () => {
                try {
                    await openLocalDB();
                    const savedGuest = await idbGet('meta', 'guestUser');
                    let guest = savedGuest?.value;
                    if (!guest?.id) {
                        const token = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                        guest = { id: `guest_${token.replace(/[^a-zA-Z0-9_-]/g, '')}`, name: 'زائر', email: '', prefs: {}, isGuest: true };
                        await idbPut('meta', { key: 'guestUser', value: guest });
                    }
                    guest = { ...guest, isGuest: true };
                    await idbPut('meta', { key: 'activeGuestUser', value: guest });
                    await loginUser(guest);
                    showToast('دخلت كزائر؛ بياناتك محلية ولن تُزامن مع السحابة.', 'info');
                } catch (error) {
                    console.error('Guest access failed:', error);
                    showToast('تعذر بدء وضع الزائر. تأكد من تفعيل التخزين في المتصفح.', 'danger');
                }
            });

            // زر تسجيل الخروج
            document.getElementById('logout-btn').addEventListener('click', () => {
                showConfirmModal(
                    'تسجيل الخروج',
                    state.currentUser?.isGuest ? 'تحب تخرج من وضع الزائر؟ بياناتك تبقى محفوظة في هذا المتصفح، وما تتنقلش لجهاز آخر.' : 'تحب تخرج من حسابك الحالي؟ معطياتك تبقى محفوظة وقت ما ترجع.',
                    () => logoutUser()
                );
            });

            // زر إظهار/إخفاء إحصائيات التصنيف
            document.getElementById('toggle-stats-btn').addEventListener('click', () => {
                const panel = document.getElementById('category-stats-panel');
                panel.classList.toggle('hidden');
            });

            // زر مشاركة القائمة عبر واتساب
            document.getElementById('whatsapp-share-btn').addEventListener('click', shareListOnWhatsApp);

            // أزرار إغلاق النوافذ المنبثقة
            document.querySelectorAll('[data-close-modal]').forEach(btn => {
                btn.addEventListener('click', () => {
                    closeModal(btn.dataset.closeModal);
                });
            });

            // 1. أحداث القوالب الجاهزة (Templates)
            const openTemplatesHandler = () => {
                renderTemplatesList();
                openModal('templates-modal');
            };
            document.getElementById('open-templates-btn').addEventListener('click', openTemplatesHandler);
            document.getElementById('load-template-btn').addEventListener('click', openTemplatesHandler);

            document.getElementById('save-current-template-btn').addEventListener('click', () => {
                const nameInput = document.getElementById('new-template-name');
                const tplName = nameInput.value.trim();
                if (!tplName) {
                    showToast('اكتب اسم للقالب قبل ما تحفظه!', 'warning');
                    return;
                }
                if (state.items.length === 0) {
                    showToast('قائمتك الحالية فارغة! زيد حاجات قبل.', 'warning');
                    return;
                }

                const newTpl = {
                    id: 'custom_tpl_' + generateId(),
                    name: tplName,
                    icon: '⭐',
                    isBuiltIn: false,
                    items: state.items.map(i => ({
                        name: i.name,
                        price: parseFloat(i.price) || 0,
                        category: i.category,
                        priority: i.priority
                    }))
                };

                state.customTemplates.unshift(newTpl);
                saveState();
                nameInput.value = '';
                renderTemplatesList();
                showToast(`تحفظ قالب "${tplName}" بنجاح!`, 'success');
            });

            document.getElementById('templates-list-container').addEventListener('click', (e) => {
                const applyBtn = e.target.closest('[data-apply-tpl]');
                if (applyBtn) {
                    applyTemplateById(applyBtn.dataset.applyTpl);
                    return;
                }
                const delBtn = e.target.closest('[data-delete-tpl]');
                if (delBtn) {
                    const id = delBtn.dataset.deleteTpl;
                    state.customTemplates = state.customTemplates.filter(t => t.id !== id);
                    saveState();
                    renderTemplatesList();
                    showToast('تفسخ القالب المخصص.', 'info');
                }
            });

            // 2. أحداث حاسبة الصرف ("قداش نرجّع صرف؟")
            document.getElementById('open-change-calc-btn').addEventListener('click', () => {
                updateChangeCalculator();
                openModal('change-calc-modal');
            });

            document.getElementById('calc-paid-input').addEventListener('input', updateChangeCalculator);

            document.querySelectorAll('.tnd-note-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    document.getElementById('calc-paid-input').value = parseFloat(btn.dataset.note).toFixed(3);
                    updateChangeCalculator();
                });
            });

            const calcModeSpent = document.getElementById('calc-mode-spent');
            const calcModeAll = document.getElementById('calc-mode-all');
            calcModeSpent.addEventListener('click', () => {
                state.calcMode = 'spent';
                calcModeSpent.className = 'calc-mode-btn py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-indigo-700 dark:text-emerald-400 shadow-sm transition';
                calcModeAll.className = 'calc-mode-btn py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 transition';
                updateChangeCalculator();
            });
            calcModeAll.addEventListener('click', () => {
                state.calcMode = 'all';
                calcModeAll.className = 'calc-mode-btn py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-indigo-700 dark:text-emerald-400 shadow-sm transition';
                calcModeSpent.className = 'calc-mode-btn py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 transition';
                updateChangeCalculator();
            });

            // 3. أحداث تصدير القائمة كصورة PNG
            document.getElementById('open-export-img-btn').addEventListener('click', () => {
                if (generateListImageCard()) {
                    openModal('export-img-modal');
                }
            });

            document.getElementById('download-png-btn').addEventListener('click', () => {
                const canvas = document.getElementById('export-canvas');
                const link = document.createElement('a');
                const dateTag = new Date().toISOString().slice(0, 10);
                link.download = `qadhyet-dar-${dateTag}.png`;
                link.href = canvas.toDataURL('image/png');
                link.click();
                showToast('تم تحميل صورة القائمة بنجاح!', 'success');
            });

            // 4. أحداث النسخ الاحتياطي والاسترجاع
            document.getElementById('open-backup-btn').addEventListener('click', () => openModal('backup-modal'));
            document.getElementById('export-backup-btn').addEventListener('click', exportAccountBackup);

            const importFileInput = document.getElementById('import-backup-file');
            document.getElementById('trigger-import-btn').addEventListener('click', () => importFileInput.click());
            importFileInput.addEventListener('change', (e) => {
                if (e.target.files && e.target.files[0]) {
                    importAccountBackup(e.target.files[0]);
                    e.target.value = '';
                }
            });

            // ربط حقل الميزانية
            const budgetInput = document.getElementById('budget-input');
            budgetInput.addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                state.budget = isNaN(val) || val < 0 ? 0 : val;
                saveState();
                updateBudgetDashboard();
            });

            // نموذج إضافة عنصر جديد
            const addForm = document.getElementById('add-item-form');
            addForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const nameInput = document.getElementById('item-name');
                const priceInput = document.getElementById('item-price');
                const categoryInput = document.getElementById('item-category');
                const priorityInput = document.querySelector('input[name="item-priority"]:checked');

                if (!nameInput.value.trim()) return;

                addItem(
                    nameInput.value,
                    priceInput.value,
                    categoryInput.value,
                    priorityInput ? priorityInput.value : 'essential'
                );

                nameInput.value = '';
                priceInput.value = '';
                nameInput.focus();
            });

            // تفويض الأحداث لقائمة القضية (شراء، حذف، تغيير أولوية، تعديل سعر)
            const listContainer = document.getElementById('grocery-list-container');

            listContainer.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-action]');
                if (!btn) return;

                const action = btn.dataset.action;
                const id = btn.dataset.id;
                const itemIndex = state.items.findIndex(i => i.id === id);
                if (itemIndex === -1) return;

                if (action === 'toggle') {
                    state.items[itemIndex].purchased = !state.items[itemIndex].purchased;
                    if (state.items[itemIndex].purchased) {
                        recordPurchasedPrice(state.items[itemIndex].name, state.items[itemIndex].price);
                    }
                    syncApp();
                } else if (action === 'delete') {
                    const deletedName = state.items[itemIndex].name;
                    state.items.splice(itemIndex, 1);
                    syncApp();
                    showToast(`تفسخت "${deletedName}" من القائمة`, 'info');
                } else if (action === 'priority') {
                    state.items[itemIndex].priority = state.items[itemIndex].priority === 'essential' ? 'optional' : 'essential';
                    syncApp();
                }
            });

            listContainer.addEventListener('change', (e) => {
                const input = e.target.closest('input[data-action="price"]');
                if (!input) return;

                const id = input.dataset.id;
                const item = state.items.find(i => i.id === id);
                if (!item) return;

                const newPrice = parseFloat(input.value);
                item.price = isNaN(newPrice) || newPrice < 0 ? 0 : newPrice;
                syncApp();
            });

            // أزرار الفلترة
            document.querySelectorAll('.filter-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    document.querySelectorAll('.filter-btn').forEach(b => {
                        b.classList.remove('bg-blue-700', 'dark:bg-emerald-600', 'text-white');
                        b.classList.add('bg-slate-100', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300');
                    });
                    btn.classList.remove('bg-slate-100', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300');
                    btn.classList.add('bg-blue-700', 'dark:bg-emerald-600', 'text-white');

                    state.currentFilter = btn.dataset.filter;
                    renderGroceryList();
                });
            });

            // زر ترتيب القائمة حسب الأولوية (الضروري الأول وغير المقضي أولاً)
            document.getElementById('sort-priority-btn').addEventListener('click', () => {
                state.items.sort((a, b) => {
                    if (a.purchased !== b.purchased) return a.purchased ? 1 : -1;
                    if (a.priority !== b.priority) return a.priority === 'essential' ? -1 : 1;
                    return 0;
                });
                syncApp();
                showToast('ترتبت القائمة: الضروري والناقص في الأول!', 'info');
            });

            // زر حذف الحاجات اللي تشرات
            document.getElementById('clear-purchased-btn').addEventListener('click', () => {
                const purchasedCount = state.items.filter(i => i.purchased).length;
                if (purchasedCount === 0) {
                    showToast('ما فماش حاجات مقضية باش تفسخها!', 'warning');
                    return;
                }

                showConfirmModal(
                    'تنظيف القائمة',
                    `تحب تفسخ ${purchasedCount} حاجات اللي ديجا تقضاو؟`,
                    () => {
                        state.items = state.items.filter(i => !i.purchased);
                        syncApp();
                        showToast('تنظفت القائمة من الحاجات اللي تشرات!', 'success');
                    }
                );
            });

            // Bottom navigation mirrors the reference layout while reusing existing app actions.
            const heritageNav = document.getElementById('heritage-bottom-nav');
            if (heritageNav) {
                heritageNav.addEventListener('click', (event) => {
                    const control = event.target.closest('[data-nav]');
                    if (!control) return;
                    const action = control.dataset.nav;
                    heritageNav.querySelectorAll('[data-nav]').forEach(item => item.classList.toggle('is-active', item === control));
                    if (action === 'templates') {
                        renderTemplatesList();
                        openModal('templates-modal');
                    } else if (action === 'more') {
                        openModal('backup-modal');
                    } else if (action === 'home') {
                        document.getElementById('app-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    } else if (action === 'account') {
                        document.getElementById('budget-input')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    } else if (action === 'basket') {
                        document.getElementById('grocery-list-container')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                });
            }

            // Category chips mirror the reference form and keep the original select/data values.
            const categorySelect = document.getElementById('item-category');
            const categoryPicker = document.querySelector('.heritage-category-picker');
            if (categorySelect && categoryPicker) {
                const paintCategory = () => {
                    categoryPicker.querySelectorAll('[data-category-value]').forEach(button => {
                        const active = button.dataset.categoryValue === categorySelect.value;
                        button.classList.toggle('is-selected', active);
                        button.setAttribute('aria-pressed', String(active));
                    });
                };
                categoryPicker.addEventListener('click', event => {
                    const button = event.target.closest('[data-category-value]');
                    if (!button) return;
                    categorySelect.value = button.dataset.categoryValue;
                    categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
                    paintCategory();
                });
                categorySelect.addEventListener('change', paintCategory);
                paintCategory();
            }

            // استرجاع جلسة Appwrite المحفوظة؛ لا نعتمد جلسات أو حسابات localStorage القديمة.
            try {
                await openLocalDB();
                const activeGuest = await idbGet('meta', 'activeGuestUser');
                if (activeGuest?.value?.id) {
                    await loginUser({ ...activeGuest.value, isGuest: true });
                    return;
                }
                try {
                    const user = await appwriteAccount.get();
                    await loginUser(user);
                } catch (networkOrSessionError) {
                    const activeGuest = await idbGet('meta', 'activeGuestUser');
                    if (activeGuest?.value?.id) {
                        await loginUser({ ...activeGuest.value, isGuest: true });
                    } else {
                        const cached = await idbGet('meta', 'cachedUser');
                        if (!navigator.onLine && cached?.value?.id) {
                            await loginUser(cached.value);
                            setSyncIndicator('تخدم دون إنترنت؛ المزامنة تستنى رجوع الاتصال', false);
                        } else {
                            console.info('No active Appwrite session:', networkOrSessionError?.message || networkOrSessionError);
                        }
                    }
                }
            } catch (e) { console.warn('Local database unavailable:', e); }
        });
 };
            return `${converted.toFixed(digits)} ${symbols[displayCurrency] || 'د.ت'}`;
        }

        async function refreshCurrencyRates() {
            try {
                const response = await fetch('https://open.er-api.com/v6/latest/TND', { cache: 'no-store' });
                if (!response.ok) throw new Error('Currency service unavailable');
                const payload = await response.json();
                const rates = payload && payload.result === 'success' ? payload.rates : null;
                if (!rates) throw new Error('Invalid currency rates');
                for (const code of ['EUR', 'GBP', 'USD']) {
                    const value = Number(rates[code]);
                    if (Number.isFinite(value) && value > 0) currencyRates[code] = value;
                }
                currencyRates.TND = 1;
                currencyRatesUpdatedAt = payload.time_last_update_utc || new Date().toISOString();
                updateCurrencyDisplayViews();
                document.dispatchEvent(new CustomEvent('app:currencyratesupdated'));
            } catch (error) {
                console.warn('Currency rates could not be refreshed; showing TND or last available rates:', error);
                if (displayCurrency !== 'TND' && !currencyRates[displayCurrency]) {
                    displayCurrency = 'TND';
                    try { localStorage.setItem('chnia_n9os_display_currency', 'TND'); } catch (_) {}
                    const picker = document.getElementById('display-currency');
                    if (picker) picker.value = 'TND';
                    showToast('تعذّر جلب أسعار الصرف. رجّعنا العرض للدينار التونسي.', 'warning');
                }
            }
        }

        function updateCurrencyDisplayViews() {
            // Stored values remain TND; only visible amounts are converted.
            if (typeof updateBudgetDashboard === 'function') updateBudgetDashboard();
            if (typeof renderGroceryList === 'function') renderGroceryList();
            if (typeof renderTemplatesList === 'function') renderTemplatesList();
            if (typeof updateChangeCalculator === 'function') updateChangeCalculator();
        }

        function setDisplayCurrency(code) {
            if (!['TND', 'EUR', 'GBP', 'USD'].includes(code)) return;
            displayCurrency = code;
            try { localStorage.setItem('chnia_n9os_display_currency', code); } catch (_) {}
            updateCurrencyDisplayViews();
            document.dispatchEvent(new CustomEvent('app:currencychange'));
        }

        /**
         * عرض إشعار عائم (Toast)
         */
        function showToast(message, type = 'info') {
            const container = document.getElementById('toast-container');
            if (!container) return;

            const palette = {
                success: 'bg-emerald-600 text-white border-emerald-500',
                danger: 'bg-rose-600 text-white border-rose-500',
                warning: 'bg-amber-500 text-slate-950 border-amber-400',
                info: 'bg-slate-800 dark:bg-slate-900 text-white border-slate-700'
            };

            const toast = document.createElement('div');
            toast.className = `px-4 py-3 rounded-2xl shadow-xl border text-xs sm:text-sm font-bold text-center transition-all duration-300 opacity-0 -translate-y-2 ${palette[type] || palette.info}`;
            toast.textContent = message;

            container.appendChild(toast);

            requestAnimationFrame(() => {
                toast.classList.remove('opacity-0', '-translate-y-2');
                toast.classList.add('opacity-100', 'translate-y-0');
            });

            setTimeout(() => {
                toast.classList.remove('opacity-100', 'translate-y-0');
                toast.classList.add('opacity-0', '-translate-y-2');
                setTimeout(() => {
                    toast.remove();
                }, 300);
            }, 3000);
        }

        /**
         * عرض نافذة تأكيد مخصصة بدون استخدام confirm()
         */
        function showConfirmModal(title, message, onConfirm) {
            const modal = document.getElementById('confirm-modal');
            const titleEl = document.getElementById('confirm-title');
            const msgEl = document.getElementById('confirm-message');
            const okBtn = document.getElementById('confirm-ok-btn');
            const cancelBtn = document.getElementById('confirm-cancel-btn');

            if (!modal || !okBtn || !cancelBtn) {
                if (typeof onConfirm === 'function') onConfirm();
                return;
            }

            titleEl.textContent = title;
            msgEl.textContent = message;

            const closeConfirm = () => {
                modal.classList.add('hidden');
                modal.classList.remove('flex');
                okBtn.removeEventListener('click', handleOk);
                cancelBtn.removeEventListener('click', handleCancel);
            };

            const handleOk = () => {
                closeConfirm();
                if (typeof onConfirm === 'function') onConfirm();
            };

            const handleCancel = () => {
                closeConfirm();
            };

            okBtn.addEventListener('click', handleOk);
            cancelBtn.addEventListener('click', handleCancel);

            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        /**
         * تطبيق الوضع النهاري أو الليلي وتحديث النصوص والأيقونات
         */
        function applyTheme(theme) {
            const isDark = theme === 'dark';
            state.theme = isDark ? 'dark' : 'light';

            if (isDark) {
                document.documentElement.classList.add('dark');
            } else {
                document.documentElement.classList.remove('dark');
            }

            document.querySelectorAll('.theme-label').forEach(el => {
                if (el.closest('#auth-theme-toggle')) {
                    el.textContent = isDark ? 'الوضع النهاري' : 'الوضع الليلي';
                } else {
                    el.textContent = isDark ? 'نهاري' : 'ليلي';
                }
            });

            safeSetItem(STORAGE_KEYS.THEME, state.theme);
        }

        function toggleTheme() {
            applyTheme(state.theme === 'dark' ? 'light' : 'dark');
        }

        /**
         * تفعيل جلسة المستخدم والانتقال الفوري للواجهة الرئيسية
         */
        async function loginUser(user) {
            if (!user || !user.$id && !user.id) return;
            const uid = String(user.$id || user.id);
            const isGuest = Boolean(user.isGuest);
            state.currentUser = { id: uid, name: String(user.name || (isGuest ? 'زائر' : 'مستخدم')), identifier: String(user.email || user.identifier || ''), prefs: user.prefs || {}, isGuest };
            if (isGuest) {
                await idbPut('meta', { key: 'activeGuestUser', value: state.currentUser });
                await idbDelete('meta', 'cachedUser');
            } else {
                await idbPut('meta', { key: 'cachedUser', value: state.currentUser });
                await idbDelete('meta', 'activeGuestUser');
            }
            cloudDocumentId = null;
            const headerNameEl = document.getElementById('header-user-name');
            if (headerNameEl) headerNameEl.textContent = state.currentUser.name;
            await loadUserData();
            const budgetInput = document.getElementById('budget-input');
            if (budgetInput) budgetInput.value = (Number(state.budget) || 0).toFixed(3);
            document.getElementById('auth-screen')?.classList.add('hidden');
            document.getElementById('app-container')?.classList.remove('hidden');
            updateBudgetDashboard();
            renderGroceryList();
            window.Chnowan9osTour?.start();
            if (state.currentUser.isGuest) setSyncIndicator('وضع الزائر - البيانات محفوظة في هذا المتصفح فقط', false);
            else if (navigator.onLine) syncCloudNow();
            else setSyncIndicator('دون إنترنت - البيانات محفوظة في الهاتف', false);
        }

        async function logoutUser() {
            const wasGuest = Boolean(state.currentUser?.isGuest);
            try { await writeLocalData(); if (!wasGuest && navigator.onLine) await syncCloudNow(); } catch (e) { console.warn('Save before logout failed', e); }
            if (!wasGuest) {
                try { await appwriteAccount.deleteSession('current'); } catch (e) { console.warn('Appwrite logout:', e); }
            }
            state.currentUser = null;
            try {
                await idbDelete('meta', 'cachedUser');
                await idbDelete('meta', 'activeGuestUser');
            } catch (_) {}
            document.getElementById('app-container')?.classList.add('hidden');
            document.getElementById('auth-screen')?.classList.remove('hidden');
            showToast(wasGuest ? 'خرجت من وضع الزائر. بياناتك مازالت محفوظة في هذا المتصفح.' : 'تم تسجيل الخروج بنجاح.', 'info');
        }

        async function loadUserData() {
            if (!state.currentUser) return;
            const uid = state.currentUser.id;
            let local = await idbGet('userData', uid);
            if (local && local.data) {
                applyUserData(local.data);
                cloudRestorePending = Boolean(local.restorePending);
                if (!state.currentUser.isGuest && navigator.onLine && !local.dirty && !local.restorePending) {
                    try {
                        const remote = await findCloudDocument(uid);
                        if (remote) {
                            const remoteData = dataFromCloudDocument(remote);
                            if ((Date.parse(remoteData.updatedAt) || 0) > (Date.parse(local.data.updatedAt) || 0)) {
                                applyUserData(remoteData);
                                local = { userId: uid, data: remoteData, dirty: false, restorePending: false };
                                await idbPut('userData', local);
                            }
                        } else {
                            local = { ...local, dirty: true };
                            await idbPut('userData', local);
                        }
                    } catch (error) {
                        console.warn('Cloud refresh failed; retaining the local copy:', error);
                        setSyncIndicator('تعذر التحقق من السحابة؛ احتفظت بالنسخة المحلية', false);
                    }
                }
                return;
            }
            // An account already initialized on another device must not be overwritten by an empty offline cache.
            const wasInitialized = !state.currentUser.isGuest && state.currentUser.prefs?.chniaN9osFreshStartV1 === true;
            if (wasInitialized) {
                state.budget = 0;
                state.items = [];
                state.customTemplates = [];
                state.priceHistory = {};
                cloudRestorePending = true;
                await idbPut('userData', { userId: uid, data: currentDataSnapshot(), dirty: false, restorePending: true });
                if (navigator.onLine) {
                try {
                    const remote = await findCloudDocument(uid);
                    if (remote) {
                        const remoteData = dataFromCloudDocument(remote);
                        applyUserData(remoteData);
                        cloudRestorePending = false;
                        await idbPut('userData', { userId: uid, data: remoteData, dirty: false, restorePending: false });
                    } else {
                        cloudRestorePending = false;
                        await idbPut('userData', { userId: uid, data: currentDataSnapshot(), dirty: true, restorePending: false });
                    }
                } catch (error) {
                    console.warn('Cloud restore failed; leaving restore pending:', error);
                    setSyncIndicator('تعذّر استرجاع السحابة؛ لن أستبدل بياناتها', false);
                }
                }
                return;
            }
            state.budget = 0;
            state.items = [];
            state.customTemplates = [];
            state.priceHistory = {};
            cloudRestorePending = false;
            await idbPut('userData', { userId: uid, data: currentDataSnapshot(), dirty: !state.currentUser.isGuest, restorePending: false });
            if (!state.currentUser.isGuest && state.currentUser.prefs?.chniaN9osFreshStartV1 !== true && navigator.onLine) {
                try {
                    await appwriteAccount.updatePrefs({ ...(state.currentUser.prefs || {}), chniaN9osFreshStartV1: true });
                    state.currentUser.prefs = { ...(state.currentUser.prefs || {}), chniaN9osFreshStartV1: true };
                    await idbPut('meta', { key: 'cachedUser', value: state.currentUser });
                } catch (error) { console.warn('Could not mark fresh start in Appwrite prefs:', error); }
            }
        }

        function saveState() {
            if (!state.currentUser) return;
            lastLocalWrite = lastLocalWrite.then(() => writeLocalData()).catch(err => {
                console.error('IndexedDB save error:', err);
                setSyncIndicator('مشكلة في التخزين المحلي', false);
            });
            scheduleCloudSync();
        }

        function normalizeItemKey(name) {
            return (name || '').trim().toLowerCase();
        }

        /**
         * تحديث سجل الأسعار عند شراء منتج بسعر فعلي
         */
        function recordPurchasedPrice(name, price) {
            const key = normalizeItemKey(name);
            const numPrice = parseFloat(price) || 0;
            if (key && numPrice > 0) {
                state.priceHistory[key] = numPrice;
            }
        }

        /**
         * الحصول على شارة مقارنة السعر (Price Tracker Badge)
         */
        function getPriceComparisonBadge(item) {
            const key = normalizeItemKey(item.name);
            const lastPrice = state.priceHistory[key];
            const currentPrice = parseFloat(item.price) || 0;

            if (lastPrice === undefined || lastPrice <= 0 || currentPrice <= 0) return '';

            const diff = currentPrice - lastPrice;
            if (Math.abs(diff) < 0.005) {
                return `<span title="نفس آخر سوم مسجل" class="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/70 dark:border-slate-700">= نفس السوم</span>`;
            } else if (diff > 0) {
                return `<span title="السوم طلع! كان ${lastPrice.toFixed(3)} د.ت" class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">▲ غلا +${diff.toFixed(3)} (كان ${lastPrice.toFixed(3)})</span>`;
            } else {
                return `<span title="السوم هبط! كان ${lastPrice.toFixed(3)} د.ت" class="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">▼ رخص -${Math.abs(diff).toFixed(3)} (كان ${lastPrice.toFixed(3)})</span>`;
            }
        }

        /**
         * تحديث حسابات الميزانية وشريط التقدم والتنبيهات
         */
        function updateBudgetDashboard() {
            // الحساب بالمليم الصحيح (1 د.ت = 1000 مليم) لتفادي أخطاء الكسور العشرية.
            const toMilli = value => {
                const n = Number(value);
                return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0;
            };
            const fromMilli = value => value / 1000;
            const budgetMilli = toMilli(state.budget);
            const items = Array.isArray(state.items) ? state.items : [];
            const priceMilli = item => toMilli(item?.price);
            const spentMilli = items.filter(item => item.purchased).reduce((sum, item) => sum + priceMilli(item), 0);
            const plannedMilli = items.reduce((sum, item) => sum + priceMilli(item), 0);
            const remainingMilli = budgetMilli - spentMilli;
            const spentTotal = fromMilli(spentMilli);
            const plannedTotal = fromMilli(plannedMilli);
            const remainingActual = fromMilli(remainingMilli);

            const spentEl = document.getElementById('spent-amount');
            const plannedEl = document.getElementById('planned-amount');
            const remainingEl = document.getElementById('remaining-amount');
            const remainingLabel = document.getElementById('remaining-label');
            const remainingCard = document.getElementById('remaining-card');
            if (spentEl) spentEl.textContent = formatTND(spentTotal);
            if (plannedEl) plannedEl.textContent = formatTND(plannedTotal);

            if (remainingEl && remainingLabel && remainingCard) {
                if (budgetMilli <= 0) {
                    remainingLabel.textContent = 'حدّد ميزانيتك';
                    remainingLabel.className = 'text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 block';
                    remainingEl.textContent = '—';
                    remainingEl.className = 'text-sm sm:text-lg font-extrabold text-slate-600 dark:text-slate-300 mt-1 block';
                    remainingCard.className = 'bg-slate-50 dark:bg-slate-700/30 rounded-2xl p-3 text-center border border-slate-200 dark:border-slate-600 transition-colors';
                } else if (remainingMilli < 0) {
                    remainingLabel.textContent = 'تجاوزت المصروفات الميزانية';
                    remainingLabel.className = 'text-[11px] sm:text-xs font-semibold text-rose-700 dark:text-rose-300 block';
                    remainingEl.textContent = '-' + formatTND(Math.abs(remainingActual));
                    remainingEl.className = 'text-sm sm:text-lg font-extrabold text-rose-600 dark:text-rose-400 mt-1 block';
                    remainingCard.className = 'bg-rose-50 dark:bg-rose-500/15 rounded-2xl p-3 text-center border border-rose-200 dark:border-rose-500/30 transition-colors';
                } else {
                    remainingLabel.textContent = 'المتبقي من الميزانية';
                    remainingLabel.className = 'text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-300 block';
                    remainingEl.textContent = formatTND(remainingActual);
                    remainingEl.className = 'text-sm sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 block';
                    remainingCard.className = 'bg-emerald-50/80 dark:bg-emerald-500/10 rounded-2xl p-3 text-center border border-emerald-100 dark:border-emerald-500/20 transition-colors';
                }
            }

            // الاستهلاك الفعلي = ما تم شراؤه فقط، وليس كامل القائمة المخطط لها.
            const hasBudget = budgetMilli > 0;
            const percentage = hasBudget ? Math.round((spentMilli / budgetMilli) * 100) : 0;
            const progressBar = document.getElementById('budget-progress-bar');
            const progressText = document.getElementById('budget-percentage-text');
            const alertBox = document.getElementById('budget-alert-box');
            const alertIcon = document.getElementById('budget-alert-icon');
            const alertText = document.getElementById('budget-alert-text');
            const width = Math.min(percentage, 100);
            if (progressBar) {
                progressBar.style.width = (hasBudget ? width : 0) + '%';
                progressBar.className = 'h-full rounded-full transition-all duration-500 ' + (!hasBudget ? 'bg-slate-300 dark:bg-slate-600' : percentage > 100 ? 'bg-rose-500' : percentage >= 80 ? 'bg-amber-500' : 'bg-emerald-600');
            }
            if (progressText) {
                progressText.textContent = hasBudget ? percentage + '%' : '—';
                progressText.className = 'font-extrabold ' + (!hasBudget ? 'text-slate-500' : percentage > 100 ? 'text-rose-600' : percentage >= 80 ? 'text-amber-600' : 'text-emerald-700');
            }
            if (alertBox && alertIcon && alertText) {
                const plannedOver = hasBudget && plannedMilli > budgetMilli;
                alertBox.className = 'mt-3.5 rounded-2xl p-3 text-xs sm:text-sm font-semibold flex items-center gap-2.5 ' +
                    (!hasBudget ? 'bg-slate-50 dark:bg-slate-700/30 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600' :
                    remainingMilli < 0 ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-500/30' :
                    plannedOver ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30' :
                    percentage >= 80 ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30' :
                    'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-500/30');
                alertIcon.textContent = !hasBudget ? '💡' : remainingMilli < 0 ? '🚨' : (plannedOver || percentage >= 80) ? '⚠️' : '✨';
                alertText.textContent = !hasBudget ? 'أدخل ميزانيتك باش نحسبولك المصروف والمتبقي.' :
                    remainingMilli < 0 ? 'المصروف الفعلي تجاوز الميزانية بـ ' + formatTND(Math.abs(remainingActual)) + '.' :
                    plannedOver ? 'مجموع القائمة يفوق الميزانية بـ ' + formatTND(fromMilli(plannedMilli - budgetMilli)) + '؛ موش الكلّ تشرا، راجع القائمة قبل ما تكمل.' :
                    percentage >= 80 ? 'استهلكت فعلياً ' + percentage + '%؛ المتبقي ' + formatTND(remainingActual) + '.' :
                    'أمورك مريڨلة! المصروف الفعلي ' + formatTND(spentTotal) + ' والمتبقي ' + formatTND(remainingActual) + '.';
            }
            renderCategoryStats(plannedTotal);
        }

        /**
         * عرض إحصائيات المصروف حسب التصنيف
         */
        function renderCategoryStats(totalListCost) {
            const container = document.getElementById('category-stats-list');
            if (!container) return;

            const categories = Object.keys(CATEGORY_BADGES);
            container.innerHTML = '';

            if (totalListCost <= 0 || state.items.length === 0) {
                container.innerHTML = '<p class="text-xs text-slate-400 text-center py-2">ما فماش مصاريف مسجلة في القائمة حالياً.</p>';
                return;
            }

            categories.forEach(cat => {
                const catItems = state.items.filter(i => i.category === cat);
                const catTotal = catItems.reduce((sum, i) => sum + (parseFloat(i.price) || 0), 0);
                const pct = Math.round((catTotal / totalListCost) * 100);
                const badge = CATEGORY_BADGES[cat];

                const row = document.createElement('div');
                row.className = 'bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-2.5 border border-slate-100 dark:border-slate-800';
                row.innerHTML = `
                    <div class="flex items-center justify-between text-xs font-bold mb-1.5">
                        <span class="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                            <span>${badge.emoji}</span>
                            <span>${cat}</span>
                            <span class="text-[10px] text-slate-400 font-semibold">(${catItems.length})</span>
                        </span>
                        <div class="flex items-center gap-2">
                            <span class="text-slate-500 dark:text-slate-400">${pct}%</span>
                            <span class="text-slate-900 dark:text-white font-extrabold" dir="ltr">${formatTND(catTotal)}</span>
                        </div>
                    </div>
                    <div class="w-full h-2 bg-slate-200/70 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div class="h-full ${badge.bar} rounded-full transition-all duration-500" style="width: ${pct}%"></div>
                    </div>
                `;
                container.appendChild(row);
            });
        }

        /**
         * مشاركة القائمة عبر واتساب ونسخها للحافظة
         */
        function shareListOnWhatsApp() {
            const unpurchasedItems = state.items.filter(i => !i.purchased);
            const itemsToShare = unpurchasedItems.length > 0 ? unpurchasedItems : state.items;

            if (itemsToShare.length === 0) {
                showToast('القفة فارغة! زيد حاجات قبل ما تبعث القائمة.', 'warning');
                return;
            }

            const title = unpurchasedItems.length > 0
                ? '🛒 *قضية الدار الناقصة (شنية نقص اليوم؟)*'
                : '🛒 *قائمة قضية الدار الكاملة*';

            let messageLines = [title, ''];
            let totalCost = 0;

            itemsToShare.forEach((item, idx) => {
                const price = parseFloat(item.price) || 0;
                totalCost += price;
                const priorityTag = item.priority === 'essential' ? '🔴' : '🟡';
                messageLines.push(`${idx + 1}. ${priorityTag} ${item.name} — *${price.toFixed(3)} د.ت*`);
            });

            messageLines.push('');
            messageLines.push(`💰 *المجموع التقديري:* ${totalCost.toFixed(3)} د.ت`);
            messageLines.push(`📊 *الميزانية المرصودة:* ${state.budget.toFixed(3)} د.ت`);

            const fullText = messageLines.map(line => window.tr ? window.tr(line) : line).join('\n');

            const tempTextArea = document.createElement('textarea');
            tempTextArea.value = fullText;
            document.body.appendChild(tempTextArea);
            tempTextArea.select();
            try {
                document.execCommand('copy');
                showToast('تنسخت القائمة وجاري فتح واتساب...', 'success');
            } catch (err) {
                showToast('جاري فتح واتساب لمشاركة القائمة...', 'info');
            }
            document.body.removeChild(tempTextArea);

            const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
            window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
        }

        /**
         * عرض أزرار الاختصارات التونسية السريعة
         */
        function renderPresets() {
            const container = document.getElementById('presets-container');
            if (!container) return;
            container.innerHTML = '';

            TUNISIAN_PRESETS.forEach(preset => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'flex-shrink-0 bg-slate-50 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-emerald-500/15 hover:border-blue-300 dark:hover:border-emerald-500/40 active:scale-95 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition flex items-center gap-1.5 shadow-sm';
                btn.innerHTML = `
                    <span>${preset.icon}</span>
                    <span>${preset.name}</span>
                    <span class="text-[10px] text-blue-700 dark:text-amber-300 font-extrabold bg-blue-100/70 dark:bg-amber-500/15 px-1.5 py-0.5 rounded-lg" dir="ltr">${preset.price.toFixed(3)}</span>
                `;
                btn.addEventListener('click', () => {
                    addItem(preset.name, preset.price, preset.category, preset.priority);
                });
                container.appendChild(btn);
            });
        }

        /**
         * عرض قائمة القضية حسب الفلتر المختار
         */
        function renderGroceryList() {
            const container = document.getElementById('grocery-list-container');
            const emptyState = document.getElementById('empty-state');
            const countBadge = document.getElementById('items-count-badge');
            if (!container || !emptyState || !countBadge) return;

            const filteredItems = state.items.filter(item => {
                if (state.currentFilter === 'essential') return item.priority === 'essential';
                if (state.currentFilter === 'pending') return !item.purchased;
                if (state.currentFilter === 'purchased') return item.purchased;
                return true;
            });

            countBadge.textContent = filteredItems.length;
            container.innerHTML = '';

            if (filteredItems.length === 0) {
                emptyState.classList.remove('hidden');
                return;
            } else {
                emptyState.classList.add('hidden');
            }

            filteredItems.forEach(item => {
                const catStyle = CATEGORY_BADGES[item.category] || CATEGORY_BADGES['أخرى'];
                const isEssential = item.priority === 'essential';
                const priceTrackerBadge = getPriceComparisonBadge(item);

                const card = document.createElement('div');
                card.className = `group flex items-center justify-between gap-2.5 p-3 sm:p-3.5 rounded-2xl border transition-all ${
                    item.purchased
                        ? 'bg-slate-50/80 dark:bg-slate-800/30 border-slate-200/70 dark:border-slate-800/80 opacity-75'
                        : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-emerald-500/50 shadow-sm'
                }`;

                card.innerHTML = `
                    <!-- الجزء الأيمن: زر الشراء + الاسم + الشارات -->
                    <div class="flex items-center gap-3 flex-1 min-w-0">
                        <button
                            type="button"
                            data-action="toggle"
                            data-id="${escapeHTML(item.id)}"
                            aria-label="تحديد كمقضي"
                            class="w-7 h-7 rounded-xl flex-shrink-0 flex items-center justify-center border-2 transition ${
                                item.purchased
                                    ? 'bg-blue-600 dark:bg-emerald-500 border-blue-600 dark:border-emerald-500 text-white'
                                    : 'border-slate-300 dark:border-slate-600 hover:border-blue-500 dark:hover:border-emerald-400 bg-white dark:bg-slate-900'
                            }"
                        >
                            ${item.purchased ? '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>' : ''}
                        </button>

                        <div class="min-w-0 flex-1">
                            <p class="text-sm sm:text-base font-bold truncate ${item.purchased ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-100'}">
                                ${escapeHTML(item.name)}
                            </p>
                            <div class="flex flex-wrap items-center gap-1.5 mt-1">
                                <!-- شارة الأولوية (قابلة للتبديل بالضغط) -->
                                <button
                                    type="button"
                                    data-action="priority"
                                    data-id="${escapeHTML(item.id)}"
                                    title="اضغط لتبديل الأولوية"
                                    class="text-[11px] font-bold px-2 py-0.5 rounded-lg border transition ${
                                        isEssential
                                            ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30 hover:bg-rose-100'
                                            : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100'
                                    }"
                                >
                                    ${isEssential ? '🔴 ضروري' : '🟡 كي يفضل فلوس'}
                                </button>

                                <!-- شارة التصنيف -->
                                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-lg border ${catStyle.bg} ${catStyle.text} ${catStyle.border}">
                                    ${catStyle.emoji} ${escapeHTML(item.category || 'أخرى')}
                                </span>

                                <!-- شارة مقارنة السعر -->
                                ${priceTrackerBadge}
                            </div>
                        </div>
                    </div>

                    <!-- الجزء الأيسر: السوم القابل للتعديل + زر الحذف -->
                    <div class="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                        <div class="flex items-center bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 focus-within:border-blue-600 dark:focus-within:border-emerald-500 rounded-xl px-2 py-1">
                            <input
                                type="number"
                                step="0.050"
                                min="0"
                                value="${(parseFloat(item.price) || 0).toFixed(3)}"
                                data-action="price"
                                data-id="${escapeHTML(item.id)}"
                                aria-label="تعديل سوم ${escapeHTML(item.name)}"
                                dir="ltr"
                                class="w-16 sm:w-20 bg-transparent text-left text-xs sm:text-sm font-extrabold text-slate-800 dark:text-amber-300 focus:outline-none"
                            >
                            <span class="text-[10px] font-bold text-slate-400 mr-1 select-none">د.ت</span>
                        </div>

                        <button
                            type="button"
                            data-action="delete"
                            data-id="${escapeHTML(item.id)}"
                            aria-label="حذف"
                            class="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-xl transition"
                        >
                            <svg class="w-4 h-4 sm:w-5 sm:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                            </svg>
                        </button>
                    </div>
                `;

                container.appendChild(card);
            });
        }

        /**
         * حماية النصوص من حقن HTML
         */
        function escapeHTML(str) {
            const div = document.createElement('div');
            div.textContent = str;
            return div.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
        }

        /**
         * إضافة عنصر جديد للقائمة
         */
        function addItem(name, price, category, priority) {
            const cleanName = name.trim();
            const parsedPrice = parseFloat(price) || 0;
            const prevPrice = state.priceHistory[normalizeItemKey(cleanName)];

            const newItem = {
                id: generateId(),
                name: cleanName,
                price: parsedPrice,
                category: category || 'مواد غذائية',
                priority: priority || 'essential',
                purchased: false
            };

            state.items.unshift(newItem);
            syncApp();

            if (prevPrice !== undefined && parsedPrice > 0 && Math.abs(parsedPrice - prevPrice) >= 0.005) {
                if (parsedPrice > prevPrice) {
                    showToast(`تزادت "${newItem.name}" — رد بالك السوم طلع (+${(parsedPrice - prevPrice).toFixed(3)} د.ت)!`, 'warning');
                } else {
                    showToast(`تزادت "${newItem.name}" — ممتاز السوم هبط (-${(prevPrice - parsedPrice).toFixed(3)} د.ت)!`, 'success');
                }
            } else {
                showToast(`تزادت "${newItem.name}" للقفة!`, 'success');
            }
        }

        /**
         * =========================================================
         * وظائف الميزات المتقدمة (Templates, Change Calc, PNG, Backup)
         * =========================================================
         */

        function openModal(modalId) {
            const modal = document.getElementById(modalId);
            if (!modal) return;
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        function closeModal(modalId) {
            const modal = document.getElementById(modalId);
            if (!modal) return;
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        /**
         * 1. عرض وإدارة القوالب الجاهزة (Templates)
         */
        function renderTemplatesList() {
            const container = document.getElementById('templates-list-container');
            if (!container) return;

            const allTemplates = [...state.customTemplates, ...DEFAULT_TEMPLATES];
            container.innerHTML = '';

            allTemplates.forEach(tpl => {
                const totalTplPrice = tpl.items.reduce((sum, i) => sum + (parseFloat(i.price) || 0), 0);
                const card = document.createElement('div');
                card.className = 'bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 flex items-center justify-between gap-3';

                card.innerHTML = `
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2">
                            <span class="text-lg">${escapeHTML(tpl.icon || '📋')}</span>
                            <h5 class="text-sm font-extrabold text-slate-800 dark:text-white truncate">${escapeHTML(tpl.name)}</h5>
                            ${!tpl.isBuiltIn ? '<span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300">مخصص</span>' : ''}
                        </div>
                        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            ${tpl.items.length} حاجات • المجموع التقديري: <strong class="text-slate-700 dark:text-amber-300" dir="ltr">${formatTND(totalTplPrice)}</strong>
                        </p>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                        <button type="button" data-apply-tpl="${escapeHTML(tpl.id)}" class="bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition">
                            + أدرج
                        </button>
                        ${!tpl.isBuiltIn ? `
                            <button type="button" data-delete-tpl="${escapeHTML(tpl.id)}" title="حذف القالب" class="p-2 text-slate-400 hover:text-rose-500 rounded-xl transition">
                                🗑️
                            </button>
                        ` : ''}
                    </div>
                `;
                container.appendChild(card);
            });
        }

        function applyTemplateById(tplId) {
            const allTemplates = [...state.customTemplates, ...DEFAULT_TEMPLATES];
            const tpl = allTemplates.find(t => t.id === tplId);
            if (!tpl) return;

            const newItems = tpl.items.map(item => ({
                id: generateId(),
                name: item.name,
                price: parseFloat(item.price) || 0,
                category: item.category || 'مواد غذائية',
                priority: item.priority || 'essential',
                purchased: false
            }));

            state.items = [...newItems, ...state.items];
            syncApp();
            closeModal('templates-modal');
            showToast(`تم إدراج "${tpl.name}" (${newItems.length} حاجات) في قفتك!`, 'success');
        }

        /**
         * 2. تحديث حاسبة "قداش نرجّع صرف؟"
         */
        function updateChangeCalculator() {
            const billTotal = state.calcMode === 'spent'
                ? state.items.filter(i => i.purchased).reduce((s, i) => s + (parseFloat(i.price) || 0), 0)
                : state.items.reduce((s, i) => s + (parseFloat(i.price) || 0), 0);

            document.getElementById('calc-bill-total').textContent = formatTND(billTotal);

            const paidVal = parseFloat(document.getElementById('calc-paid-input').value) || 0;
            const diff = paidVal - billTotal;

            const resultBox = document.getElementById('calc-result-box');
            const resultLabel = document.getElementById('calc-result-label');
            const resultAmount = document.getElementById('calc-result-amount');

            if (paidVal <= 0) {
                resultBox.className = 'rounded-2xl p-4 text-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-all';
                resultLabel.className = 'text-xs font-bold text-slate-500 dark:text-slate-400 block';
                resultLabel.textContent = 'حط المبلغ اللي مديتو الفوق باش تشوف الصرف';
                resultAmount.className = 'text-2xl sm:text-3xl font-black text-slate-700 dark:text-slate-200 mt-1 block';
                resultAmount.textContent = '0.000 د.ت';
            } else if (diff < -0.0001) {
                resultBox.className = 'rounded-2xl p-4 text-center bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 transition-all';
                resultLabel.className = 'text-xs font-bold text-rose-700 dark:text-rose-300 block';
                resultLabel.textContent = '⚠️ المبلغ ناقص! مازلت تزيد تخلص:';
                resultAmount.className = 'text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 mt-1 block';
                resultAmount.textContent = formatTND(Math.abs(diff));
            } else {
                resultBox.className = 'rounded-2xl p-4 text-center bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 transition-all';
                resultLabel.className = 'text-xs font-bold text-emerald-700 dark:text-emerald-300 block';
                resultLabel.textContent = '✅ لازم يرجّعلك صرف بالضبط:';
                resultAmount.className = 'text-2xl sm:text-3xl font-black text-emerald-700 dark:text-emerald-400 mt-1 block';
                resultAmount.textContent = formatTND(diff);
            }
        }

        /**
         * 3. توليد بطاقة قائمة القضية كصورة PNG عالية الدقة (HTML5 Canvas)
         */
        function generateListImageCard() {
            const itemsToExport = state.items.filter(i => !i.purchased).length > 0
                ? state.items.filter(i => !i.purchased)
                : state.items;

            if (itemsToExport.length === 0) {
                showToast('قفتك فارغة! زيد حاجات قبل ما تصدر الصورة.', 'warning');
                return false;
            }

            const sortedItems = [...itemsToExport].sort((a, b) => {
                if (a.priority !== b.priority) return a.priority === 'essential' ? -1 : 1;
                return 0;
            });

            const canvas = document.getElementById('export-canvas');
            const ctx = canvas.getContext('2d');

            const width = 800;
            const headerHeight = 190;
            const rowHeight = 58;
            const footerHeight = 160;
            const height = headerHeight + (sortedItems.length * rowHeight) + footerHeight;

            canvas.width = width;
            canvas.height = height;

            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(0, 0, width, height);

            const grad = ctx.createLinearGradient(0, 0, width, headerHeight);
            grad.addColorStop(0, '#1e3a8a');
            grad.addColorStop(1, '#312e81');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, width, headerHeight);

            ctx.direction = 'rtl';
            ctx.textAlign = 'right';

            ctx.fillStyle = '#ffffff';
            ctx.font = '900 38px Cairo, sans-serif';
            ctx.fillText('🛒 شنية نقص اليوم؟', width - 45, 72);

            const todayStr = new Date().toLocaleDateString(window.appLocale ? window.appLocale() : 'ar-TN', { year: 'numeric', month: 'long', day: 'numeric' });
            ctx.fillStyle = '#bae6fd';
            ctx.font = '700 21px Cairo, sans-serif';
            ctx.fillText(`قائمة قضية: ${state.currentUser ? state.currentUser.name : 'الدار'}  •  ${todayStr}`, width - 45, 118);

            ctx.fillStyle = '#e0e7ff';
            ctx.font = '600 18px Cairo, sans-serif';
            ctx.fillText(`عدد الحاجات: ${sortedItems.length}   |   الميزانية المرصودة: ${state.budget.toFixed(3)} د.ت`, width - 45, 155);

            let totalSum = 0;
            sortedItems.forEach((item, idx) => {
                const y = headerHeight + 18 + (idx * rowHeight);
                const price = parseFloat(item.price) || 0;
                totalSum += price;

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(36, y, width - 72, rowHeight - 10);
                ctx.strokeStyle = '#e2e8f0';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(36, y, width - 72, rowHeight - 10);

                const isEss = item.priority === 'essential';
                ctx.fillStyle = isEss ? '#e11d48' : '#d97706';
                ctx.beginPath();
                ctx.arc(width - 62, y + 24, 7, 0, Math.PI * 2);
                ctx.fill();

                ctx.textAlign = 'right';
                ctx.fillStyle = '#0f172a';
                ctx.font = '700 22px Cairo, sans-serif';
                ctx.fillText(`${item.name}`, width - 82, y + 31);

                ctx.textAlign = 'left';
                ctx.fillStyle = '#1d4ed8';
                ctx.font = '800 22px Cairo, sans-serif';
                ctx.fillText(`${price.toFixed(3)} د.ت`, 56, y + 31);
            });

            const footerY = headerHeight + (sortedItems.length * rowHeight) + 32;
            ctx.fillStyle = '#eff6ff';
            ctx.fillRect(36, footerY, width - 72, 76);
            ctx.strokeStyle = '#93c5fd';
            ctx.lineWidth = 2;
            ctx.strokeRect(36, footerY, width - 72, 76);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#1e3a8a';
            ctx.font = '800 24px Cairo, sans-serif';
            ctx.fillText('💰 المجموع التقديري للقائمة:', width - 58, footerY + 46);

            ctx.textAlign = 'left';
            ctx.fillStyle = '#047857';
            ctx.font = '900 28px Cairo, sans-serif';
            ctx.fillText(`${totalSum.toFixed(3)} د.ت`, 58, footerY + 47);

            ctx.textAlign = 'center';
            ctx.fillStyle = '#64748b';
            ctx.font = '600 16px Cairo, sans-serif';
            ctx.fillText('تم التوليد عبر تطبيق "شنية نقص اليوم؟" — قضية الدار والميزانية الذكية', width / 2, height - 22);

            const dataUrl = canvas.toDataURL('image/png');
            document.getElementById('exported-preview-img').src = dataUrl;
            return true;
        }

        function isStrongPassword(p) {
            return typeof p === 'string' && p.length >= 10 && p.length <= 256 && /\p{L}/u.test(p) && /\p{N}/u.test(p);
        }

        // يقبل من ملف النسخة الاحتياطية كان الأنواع الصحيحة
        function sanitizeBackup(data) {
            const obj = v => v && typeof v === 'object' && !Array.isArray(v);
            const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e9) : 0; };
            const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
            const list = (v, max) => (Array.isArray(v) ? v.filter(obj).slice(0, max) : []);
            const item = i => ({ ...i, id: text(i.id, 64) || 'id_' + crypto.randomUUID(), name: text(i.name, 120), category: text(i.category, 40), priority: text(i.priority, 20), price: num(i.price), purchased: i.purchased === true });
            const items = list(data.items, 500).map(item).filter(i => i.name);
            const customTemplates = list(data.customTemplates, 50).map(t => ({ ...t, id: text(t.id, 64) || 'id_' + crypto.randomUUID(), name: text(t.name, 80), icon: text(t.icon, 8), items: list(t.items, 200).map(item).filter(i => i.name) }));
            const priceHistory = {};
            if (obj(data.priceHistory)) {
                for (const [k, v] of Object.entries(data.priceHistory).slice(0, 2000)) {
                    if (k !== '__proto__' && num(v)) priceHistory[k.slice(0, 120)] = num(v);
                }
            }
            return { budget: num(data.budget), items, customTemplates, priceHistory };
        }

        /**
         * 4. تصدير واسترجاع النسخة الاحتياطية (JSON Backup & Restore)
         */
        function exportAccountBackup() {
            if (!state.currentUser) return;

            const backupPayload = {
                app: 'chnia-n9os-lyoum',
                version: 2,
                exportedAt: new Date().toISOString(),
                userName: state.currentUser.name,
                data: {
                    budget: state.budget,
                    items: state.items,
                    customTemplates: state.customTemplates,
                    priceHistory: state.priceHistory
                }
            };

            const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const dateTag = new Date().toISOString().slice(0, 10);
            a.href = url;
            a.download = `chnia-n9os-backup-${dateTag}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            showToast('تم تحميل ملف النسخة الاحتياطية بنجاح!', 'success');
        }

        function importAccountBackup(file) {
            if (!file) return;
            if (file.size > 1024 * 1024) return showToast('الملف كبير برشة.', 'danger');
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const parsed = JSON.parse(event.target.result);
                    if (!parsed || parsed.app !== 'chnia-n9os-lyoum' || !parsed.data) {
                        showToast('الملف هذا موش نسخة احتياطية صالحة للتطبيق!', 'danger');
                        return;
                    }

                    const clean = sanitizeBackup(parsed.data);
                    state.budget = clean.budget;
                    state.items = clean.items;
                    state.customTemplates = clean.customTemplates;
                    state.priceHistory = clean.priceHistory;

                    document.getElementById('budget-input').value = state.budget.toFixed(3);
                    syncApp();
                    closeModal('backup-modal');
                    showToast('تم استرجاع معطياتك وقوالبك بنجاح! 🎉', 'success');
                } catch (err) {
                    showToast('صار خطأ في قراءة الملف، ثبت إنه ملف JSON صحيح.', 'danger');
                }
            };
            reader.readAsText(file);
        }

        /**
         * تحديث الواجهة بالكامل وحفظ المعطيات
         */
        function syncApp() {
            saveState();
            updateBudgetDashboard();
            renderGroceryList();
        }

        /**
         * تهيئة الأحداث عند تحميل الصفحة
         */
        document.addEventListener('DOMContentLoaded', async () => {
            // Register immediately so the PWA shell can cache while the account session check is in flight.
            if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(err => console.warn('SW registration failed', err));

            // 0. استرجاع الثيم المحفوظ مسبقاً (نهاري أو ليلي)
            const savedTheme = safeGetItem(STORAGE_KEYS.THEME);
            if (savedTheme === 'dark' || savedTheme === 'light') {
                applyTheme(savedTheme);
            } else {
                applyTheme('light');
            }

            // ربط أزرار تبديل الثيم (في شاشة الدخول وفي الهيدر الرئيسي)
            document.getElementById('theme-toggle-btn').addEventListener('click', toggleTheme);
            document.getElementById('auth-theme-toggle').addEventListener('click', toggleTheme);

            renderPresets();

            // 1. إعداد تبويبات شاشة تسجيل الدخول / حساب جديد
            const tabLogin = document.getElementById('tab-login');
            const tabSignup = document.getElementById('tab-signup');
            const loginForm = document.getElementById('login-form');
            const signupForm = document.getElementById('signup-form');

            tabLogin.addEventListener('click', () => {
                tabLogin.className = 'auth-tab-btn py-2.5 rounded-xl text-sm font-bold bg-white dark:bg-slate-900 text-blue-700 dark:text-emerald-400 shadow-sm transition';
                tabSignup.className = 'auth-tab-btn py-2.5 rounded-xl text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition';
                loginForm.classList.remove('hidden');
                signupForm.classList.add('hidden');
            });

            tabSignup.addEventListener('click', () => {
                tabSignup.className = 'auth-tab-btn py-2.5 rounded-xl text-sm font-bold bg-white dark:bg-slate-900 text-blue-700 dark:text-emerald-400 shadow-sm transition';
                tabLogin.className = 'auth-tab-btn py-2.5 rounded-xl text-sm font-bold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition';
                signupForm.classList.remove('hidden');
                loginForm.classList.add('hidden');
            });

            // تسجيل الدخول عبر Appwrite (البريد الإلكتروني وكلمة السر)
            loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const email = document.getElementById('login-identifier').value.trim().toLowerCase();
                const password = document.getElementById('login-password').value;
                if (!email || !password) return showToast('اكتب البريد الإلكتروني وكلمة السر.', 'warning');
                try {
                    await appwriteAccount.createEmailPasswordSession(email, password);
                    const user = await appwriteAccount.get();
                    loginForm.reset();
                    await loginUser(user);
                    showToast('مرحبا بيك من جديد!', 'success');
                } catch (error) {
                    console.error(error);
                    showToast('تعذر الدخول. ثبت البريد وكلمة السر وإعدادات Appwrite.', 'danger');
                }
            });

            // إنشاء حساب Appwrite ثم فتح جلسة مباشرة دون انتظار تأكيد البريد
            signupForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const name = document.getElementById('signup-name').value.trim();
                const email = document.getElementById('signup-identifier').value.trim().toLowerCase();
                const password = document.getElementById('signup-password').value;
                if (!name || !email || !isStrongPassword(password)) return showToast('اكتب اسمك وبريدك، وكلمة السر 10 أحرف على الأقل فيها حروف وأرقام.', 'warning');
                try {
                    await appwriteAccount.create(appwriteID.unique(), email, password, name);
                    await appwriteAccount.createEmailPasswordSession(email, password);
                    const user = await appwriteAccount.get();
                    signupForm.reset();
                    appwriteAccount.createVerification(location.origin + '/?flow=verify').catch(e => console.warn('Verification mail:', e?.message));
                    await loginUser(user);
                    showToast('تم إنشاء الحساب والدخول مباشرة!', 'success');
                } catch (error) {
                    console.error(error);
                    const msg = 'تعذر إنشاء الحساب. ثبت البيانات، وإذا عندك حساب جرّب تسجيل الدخول.';
                    showToast(msg, 'danger');
                }
            });

            // الدخول كزائر ينشئ مساحة محلية منفصلة ولا يتصل بـ Appwrite للحفظ أو المزامنة.
            document.getElementById('guest-login-btn').addEventListener('click', async () => {
                try {
                    await openLocalDB();
                    const savedGuest = await idbGet('meta', 'guestUser');
                    let guest = savedGuest?.value;
                    if (!guest?.id) {
                        const token = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                        guest = { id: `guest_${token.replace(/[^a-zA-Z0-9_-]/g, '')}`, name: 'زائر', email: '', prefs: {}, isGuest: true };
                        await idbPut('meta', { key: 'guestUser', value: guest });
                    }
                    guest = { ...guest, isGuest: true };
                    await idbPut('meta', { key: 'activeGuestUser', value: guest });
                    await loginUser(guest);
                    showToast('دخلت كزائر؛ بياناتك محلية ولن تُزامن مع السحابة.', 'info');
                } catch (error) {
                    console.error('Guest access failed:', error);
                    showToast('تعذر بدء وضع الزائر. تأكد من تفعيل التخزين في المتصفح.', 'danger');
                }
            });

            // زر تسجيل الخروج
            document.getElementById('logout-btn').addEventListener('click', () => {
                showConfirmModal(
                    'تسجيل الخروج',
                    state.currentUser?.isGuest ? 'تحب تخرج من وضع الزائر؟ بياناتك تبقى محفوظة في هذا المتصفح، وما تتنقلش لجهاز آخر.' : 'تحب تخرج من حسابك الحالي؟ معطياتك تبقى محفوظة وقت ما ترجع.',
                    () => logoutUser()
                );
            });

            // زر إظهار/إخفاء إحصائيات التصنيف
            document.getElementById('toggle-stats-btn').addEventListener('click', () => {
                const panel = document.getElementById('category-stats-panel');
                panel.classList.toggle('hidden');
            });

            // زر مشاركة القائمة عبر واتساب
            document.getElementById('whatsapp-share-btn').addEventListener('click', shareListOnWhatsApp);

            // أزرار إغلاق النوافذ المنبثقة
            document.querySelectorAll('[data-close-modal]').forEach(btn => {
                btn.addEventListener('click', () => {
                    closeModal(btn.dataset.closeModal);
                });
            });

            // 1. أحداث القوالب الجاهزة (Templates)
            const openTemplatesHandler = () => {
                renderTemplatesList();
                openModal('templates-modal');
            };
            document.getElementById('open-templates-btn').addEventListener('click', openTemplatesHandler);
            document.getElementById('load-template-btn').addEventListener('click', openTemplatesHandler);

            document.getElementById('save-current-template-btn').addEventListener('click', () => {
                const nameInput = document.getElementById('new-template-name');
                const tplName = nameInput.value.trim();
                if (!tplName) {
                    showToast('اكتب اسم للقالب قبل ما تحفظه!', 'warning');
                    return;
                }
                if (state.items.length === 0) {
                    showToast('قائمتك الحالية فارغة! زيد حاجات قبل.', 'warning');
                    return;
                }

                const newTpl = {
                    id: 'custom_tpl_' + generateId(),
                    name: tplName,
                    icon: '⭐',
                    isBuiltIn: false,
                    items: state.items.map(i => ({
                        name: i.name,
                        price: parseFloat(i.price) || 0,
                        category: i.category,
                        priority: i.priority
                    }))
                };

                state.customTemplates.unshift(newTpl);
                saveState();
                nameInput.value = '';
                renderTemplatesList();
                showToast(`تحفظ قالب "${tplName}" بنجاح!`, 'success');
            });

            document.getElementById('templates-list-container').addEventListener('click', (e) => {
                const applyBtn = e.target.closest('[data-apply-tpl]');
                if (applyBtn) {
                    applyTemplateById(applyBtn.dataset.applyTpl);
                    return;
                }
                const delBtn = e.target.closest('[data-delete-tpl]');
                if (delBtn) {
                    const id = delBtn.dataset.deleteTpl;
                    state.customTemplates = state.customTemplates.filter(t => t.id !== id);
                    saveState();
                    renderTemplatesList();
                    showToast('تفسخ القالب المخصص.', 'info');
                }
            });

            // 2. أحداث حاسبة الصرف ("قداش نرجّع صرف؟")
            document.getElementById('open-change-calc-btn').addEventListener('click', () => {
                updateChangeCalculator();
                openModal('change-calc-modal');
            });

            document.getElementById('calc-paid-input').addEventListener('input', updateChangeCalculator);

            document.querySelectorAll('.tnd-note-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    document.getElementById('calc-paid-input').value = parseFloat(btn.dataset.note).toFixed(3);
                    updateChangeCalculator();
                });
            });

            const calcModeSpent = document.getElementById('calc-mode-spent');
            const calcModeAll = document.getElementById('calc-mode-all');
            calcModeSpent.addEventListener('click', () => {
                state.calcMode = 'spent';
                calcModeSpent.className = 'calc-mode-btn py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-indigo-700 dark:text-emerald-400 shadow-sm transition';
                calcModeAll.className = 'calc-mode-btn py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 transition';
                updateChangeCalculator();
            });
            calcModeAll.addEventListener('click', () => {
                state.calcMode = 'all';
                calcModeAll.className = 'calc-mode-btn py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-indigo-700 dark:text-emerald-400 shadow-sm transition';
                calcModeSpent.className = 'calc-mode-btn py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 transition';
                updateChangeCalculator();
            });

            // 3. أحداث تصدير القائمة كصورة PNG
            document.getElementById('open-export-img-btn').addEventListener('click', () => {
                if (generateListImageCard()) {
                    openModal('export-img-modal');
                }
            });

            document.getElementById('download-png-btn').addEventListener('click', () => {
                const canvas = document.getElementById('export-canvas');
                const link = document.createElement('a');
                const dateTag = new Date().toISOString().slice(0, 10);
                link.download = `qadhyet-dar-${dateTag}.png`;
                link.href = canvas.toDataURL('image/png');
                link.click();
                showToast('تم تحميل صورة القائمة بنجاح!', 'success');
            });

            // 4. أحداث النسخ الاحتياطي والاسترجاع
            document.getElementById('open-backup-btn').addEventListener('click', () => openModal('backup-modal'));
            document.getElementById('export-backup-btn').addEventListener('click', exportAccountBackup);

            const importFileInput = document.getElementById('import-backup-file');
            document.getElementById('trigger-import-btn').addEventListener('click', () => importFileInput.click());
            importFileInput.addEventListener('change', (e) => {
                if (e.target.files && e.target.files[0]) {
                    importAccountBackup(e.target.files[0]);
                    e.target.value = '';
                }
            });

            // ربط حقل الميزانية
            const budgetInput = document.getElementById('budget-input');
            budgetInput.addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                state.budget = isNaN(val) || val < 0 ? 0 : val;
                saveState();
                updateBudgetDashboard();
            });

            // نموذج إضافة عنصر جديد
            const addForm = document.getElementById('add-item-form');
            addForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const nameInput = document.getElementById('item-name');
                const priceInput = document.getElementById('item-price');
                const categoryInput = document.getElementById('item-category');
                const priorityInput = document.querySelector('input[name="item-priority"]:checked');

                if (!nameInput.value.trim()) return;

                addItem(
                    nameInput.value,
                    priceInput.value,
                    categoryInput.value,
                    priorityInput ? priorityInput.value : 'essential'
                );

                nameInput.value = '';
                priceInput.value = '';
                nameInput.focus();
            });

            // تفويض الأحداث لقائمة القضية (شراء، حذف، تغيير أولوية، تعديل سعر)
            const listContainer = document.getElementById('grocery-list-container');

            listContainer.addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-action]');
                if (!btn) return;

                const action = btn.dataset.action;
                const id = btn.dataset.id;
                const itemIndex = state.items.findIndex(i => i.id === id);
                if (itemIndex === -1) return;

                if (action === 'toggle') {
                    state.items[itemIndex].purchased = !state.items[itemIndex].purchased;
                    if (state.items[itemIndex].purchased) {
                        recordPurchasedPrice(state.items[itemIndex].name, state.items[itemIndex].price);
                    }
                    syncApp();
                } else if (action === 'delete') {
                    const deletedName = state.items[itemIndex].name;
                    state.items.splice(itemIndex, 1);
                    syncApp();
                    showToast(`تفسخت "${deletedName}" من القائمة`, 'info');
                } else if (action === 'priority') {
                    state.items[itemIndex].priority = state.items[itemIndex].priority === 'essential' ? 'optional' : 'essential';
                    syncApp();
                }
            });

            listContainer.addEventListener('change', (e) => {
                const input = e.target.closest('input[data-action="price"]');
                if (!input) return;

                const id = input.dataset.id;
                const item = state.items.find(i => i.id === id);
                if (!item) return;

                const newPrice = parseFloat(input.value);
                item.price = isNaN(newPrice) || newPrice < 0 ? 0 : newPrice;
                syncApp();
            });

            // أزرار الفلترة
            document.querySelectorAll('.filter-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    document.querySelectorAll('.filter-btn').forEach(b => {
                        b.classList.remove('bg-blue-700', 'dark:bg-emerald-600', 'text-white');
                        b.classList.add('bg-slate-100', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300');
                    });
                    btn.classList.remove('bg-slate-100', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300');
                    btn.classList.add('bg-blue-700', 'dark:bg-emerald-600', 'text-white');

                    state.currentFilter = btn.dataset.filter;
                    renderGroceryList();
                });
            });

            // زر ترتيب القائمة حسب الأولوية (الضروري الأول وغير المقضي أولاً)
            document.getElementById('sort-priority-btn').addEventListener('click', () => {
                state.items.sort((a, b) => {
                    if (a.purchased !== b.purchased) return a.purchased ? 1 : -1;
                    if (a.priority !== b.priority) return a.priority === 'essential' ? -1 : 1;
                    return 0;
                });
                syncApp();
                showToast('ترتبت القائمة: الضروري والناقص في الأول!', 'info');
            });

            // زر حذف الحاجات اللي تشرات
            document.getElementById('clear-purchased-btn').addEventListener('click', () => {
                const purchasedCount = state.items.filter(i => i.purchased).length;
                if (purchasedCount === 0) {
                    showToast('ما فماش حاجات مقضية باش تفسخها!', 'warning');
                    return;
                }

                showConfirmModal(
                    'تنظيف القائمة',
                    `تحب تفسخ ${purchasedCount} حاجات اللي ديجا تقضاو؟`,
                    () => {
                        state.items = state.items.filter(i => !i.purchased);
                        syncApp();
                        showToast('تنظفت القائمة من الحاجات اللي تشرات!', 'success');
                    }
                );
            });

            // Bottom navigation mirrors the reference layout while reusing existing app actions.
            const heritageNav = document.getElementById('heritage-bottom-nav');
            if (heritageNav) {
                heritageNav.addEventListener('click', (event) => {
                    const control = event.target.closest('[data-nav]');
                    if (!control) return;
                    const action = control.dataset.nav;
                    heritageNav.querySelectorAll('[data-nav]').forEach(item => item.classList.toggle('is-active', item === control));
                    if (action === 'templates') {
                        renderTemplatesList();
                        openModal('templates-modal');
                    } else if (action === 'more') {
                        openModal('backup-modal');
                    } else if (action === 'home') {
                        document.getElementById('app-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    } else if (action === 'account') {
                        document.getElementById('budget-input')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    } else if (action === 'basket') {
                        document.getElementById('grocery-list-container')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }
                });
            }

            // Category chips mirror the reference form and keep the original select/data values.
            const categorySelect = document.getElementById('item-category');
            const categoryPicker = document.querySelector('.heritage-category-picker');
            if (categorySelect && categoryPicker) {
                const paintCategory = () => {
                    categoryPicker.querySelectorAll('[data-category-value]').forEach(button => {
                        const active = button.dataset.categoryValue === categorySelect.value;
                        button.classList.toggle('is-selected', active);
                        button.setAttribute('aria-pressed', String(active));
                    });
                };
                categoryPicker.addEventListener('click', event => {
                    const button = event.target.closest('[data-category-value]');
                    if (!button) return;
                    categorySelect.value = button.dataset.categoryValue;
                    categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
                    paintCategory();
                });
                categorySelect.addEventListener('change', paintCategory);
                paintCategory();
            }

            // استرجاع جلسة Appwrite المحفوظة؛ لا نعتمد جلسات أو حسابات localStorage القديمة.
            try {
                await openLocalDB();
                const activeGuest = await idbGet('meta', 'activeGuestUser');
                if (activeGuest?.value?.id) {
                    await loginUser({ ...activeGuest.value, isGuest: true });
                    return;
                }
                try {
                    const user = await appwriteAccount.get();
                    await loginUser(user);
                } catch (networkOrSessionError) {
                    const activeGuest = await idbGet('meta', 'activeGuestUser');
                    if (activeGuest?.value?.id) {
                        await loginUser({ ...activeGuest.value, isGuest: true });
                    } else {
                        const cached = await idbGet('meta', 'cachedUser');
                        if (!navigator.onLine && cached?.value?.id) {
                            await loginUser(cached.value);
                            setSyncIndicator('تخدم دون إنترنت؛ المزامنة تستنى رجوع الاتصال', false);
                        } else {
                            console.info('No active Appwrite session:', networkOrSessionError?.message || networkOrSessionError);
                        }
                    }
                }
            } catch (e) { console.warn('Local database unavailable:', e); }
        });
