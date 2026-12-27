# Adam Growth — متابعة نمو الأطفال (النسخة الأسرية العامة)

**تطوير وإشراف:** د. علي حجازي (**Dr. Ali Hegazy**)

تطبيق ويب أوفلاين (`PWA`) مجاني بالكامل وبدون إعلانات لمتابعة نمو الأطفال من الولادة حتى 18 سنة وفق جداول **WHO 2006** و**CDC 2000** مع **المنحنى المصري المستقل (7 خطوط)**، بواجهة ثنائية اللغة (**العربية / English**) وميزة **الفحص السريع بدون إنشاء ملف**.

## المزايا الرئيسية للنسخة العامة
* **⚡ فحص سريع بدون ملف:** احسب الـ Percentile وشاهد المنحنى فورًا بدون تسجيل، مع زر حفظ بضغطة واحدة لإنشاء ملف متابعة مستمرة.
* **وضع الأهل الهادئ + تفاصيل الطبيب:** يعرض لغة مطمئنة وواضحة للأهل، مع مفتاح `🩺 تفاصيل للطبيب (Z-score)` عند عرض الشاشة على طبيب الأطفال.
* **خصوصية 100% بدون سيرفرات:** كل البيانات تُحفظ محليًا على هاتف المستخدم داخل `IndexedDB` ولا تُرفع لأي سحابة.
* **أوفلاين بالكامل (PWA):** يُثبّت على أندرويد وآيفون والويندوز ويعمل بدون إنترنت.
* **تقارير جاهزة للطبيب والواتساب:** تصدير صورة منحنى عالية الدقة (`PNG`) وتقرير `PDF (A4)` وتبادل بيانات العائلة عبر `JSON Smart Merge`.

---

## النشر المجاني على Cloudflare Pages (خطوة بخطوة)

### 1) تجهيز المستودع الجديد على GitHub
1. انسخ ملفي الجداول الرسمية من مشروعك السابق إلى مجلد `app/data/` في هذا المشروع:
   * `app/data/who_lms_0_24m.json`
   * `app/data/cdc_lms_2_18y.json`
   *(ملف `app/data/egypt_overlay_guide.json` مرفق بالفعل داخل الحزمة).*
2. أنشئ مستودعًا جديدًا على GitHub (مثلاً `adam-growth`) بخوارزمية **SHA-1** الافتراضية، ثم ارفع الملفات:
   ```powershell
   git init --object-format=sha1 -b main
   git add .
   git commit -m "Initial release - Adam Growth Public Family Edition by Dr. Ali Hegazy"
   git remote add origin https://github.com/<USERNAME>/adam-growth.git
   git push -u origin main
   ```

### 2) الربط والنشر التلقائي على Cloudflare Pages (دقيقة واحدة)
1. ادخل على [dash.cloudflare.com](https://dash.cloudflare.com) ← من القائمة الجانبية اختر **Workers & Pages** ← **Create** ← تبويب **Pages** ← **Connect to Git**.
2. اختر مستودعك الجديد (`adam-growth`).
3. اضبط إعدادات البناء كالتالي فقط:
   * **Project name:** `adam-growth` *(سيصبح الرابط `https://adam-growth.pages.dev`)*
   * **Production branch:** `main`
   * **Framework preset:** `None`
   * **Build command:** *(اتركه فارغًا)*
   * **Build output directory:** `app`
4. اضغط **Save and Deploy** — خلال 30 ثانية سيكون الرابط العام جاهزًا، وكل تحديث ترفعه لـ `main` سيُحدَّث الموقع تلقائيًا، كما سيظهر الرابط تلقائيًا في تذييل صور الـ `PNG` وتقارير الـ `PDF` المُشاركة!
