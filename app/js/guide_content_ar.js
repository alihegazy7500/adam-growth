/**
 * Public Family Edition Guide & About Developer Card
 * File: app/js/guide_content_ar.js
 * App: Adam Growth — Created by Dr. Ali Hegazy
 */

export const GUIDE_SECTIONS_AR = Object.freeze([
  {
    id: "quick_and_install",
    icon: "⚡",
    title: "1. الفحص السريع وتثبيت التطبيق على هاتفك (أوفلاين)",
    badge: "مجاني وبدون إعلانات",
    intro:
      "يعمل تطبيق Adam Growth فورًا من المتصفح بدون إنشاء حساب، ويمكنك تثبيته على الشاشة الرئيسية ليعمل أوفلاين بالكامل.",
    steps: [
      {
        heading: "الفحص السريع vs المتابعة الشهرية",
        items: [
          "من تبويب «⚡ فحص سريع»: أدخل الجنس وتاريخ الميلاد والوزن أو الطول لمعرفة موقع طفلك على المنحنى فورًا بدون تسجيل أي ملف.",
          "إذا أردت الاحتفاظ بسجل النمو مع الوقت، اضغط «حفظ كملف للمتابعة» لتسجيل القياسات شهريًا ورؤية مسار الطفل كاملاً.",
        ],
      },
      {
        heading: "تثبيت التطبيق على موبايلك أو الكمبيوتر (PWA)",
        items: [
          "على أندرويد (Chrome): اضغط زر «⬇ تثبيت» في أعلى التطبيق أو افتح القائمة (⋮) واختر «تثبيت التطبيق / Install App».",
          "على آيفون / آيباد (Safari): اضغط زر المشاركة (⬆️) أسفل الشاشة ثم اختر «إضافة إلى الشاشة الرئيسية / Add to Home Screen».",
          "على الويندوز (Chrome / Edge): اضغط زر «⬇ تثبيت» في شريط التطبيق أو أيقونة (+) في شريط العنوان.",
        ],
      },
    ],
    tip: "بيانات طفلك لا تُرفع لأي سيرفر وتبقى محفوظة على جهازك فقط بنسبة 100%.",
  },
  {
    id: "home_measurement",
    icon: "📏",
    title: "2. كيف تقيس وزن وطول طفلك بدقة في المنزل؟",
    badge: "دقة القياس",
    intro:
      "أغلب القراءات المقلقة في البيت سببها فرق بسيط في طريقة القياس؛ اتّباع هذه الخطوات يضمن قراءة دقيقة ومطمئنة:",
    steps: [
      {
        heading: "قياس الطول بشكل صحيح",
        items: [
          "أقل من سنتين: يُقاس الطول مستلقيًا (Recumbent Length) على سطح مستوٍ مع فرد الركبتين بلطف، ويُقيَّم تلقائيًا على منحنى WHO.",
          "من سنتين فأكثر: يقف الطفل بدون حذاء وظهره وكعباه ورأسه ملاصقون للحائط مع النظر للأمام، ويُقيَّم تلقائيًا على منحنى CDC.",
          "محيط الرأس: يُقاس بشريط مرن حول أكبر محيط للرأس (فوق الحاجبين مباشرة)، ويظهر حقله تلقائيًا حتى 5 سنوات.",
        ],
      },
      {
        heading: "قياس الوزن والطفال الخدّج",
        items: [
          "استخدم نفس الميزان قدر الإمكان وبملابس خفيفة (أو بحفاض جاف للرضع).",
          "للأطفال الخدّج المولودين قبل 37 أسبوعًا: أدخل عمر الحمل بالأسابيع ليحسب التطبيق «العمر المصحح» تلقائيًا حتى سن سنتين.",
        ],
      },
    ],
    tip: "يمكنك تفعيل «🩺 تفاصيل للطبيب» في صفحة المتابعة لإظهار الـ Z-score والمؤشرات الإحصائية عند عرض الشاشة على طبيب الأطفال.",
  },
  {
    id: "reading_charts",
    icon: "📈",
    title: "3. كيف تقرأ المنحنى والـ Percentile بهدوء؟",
    badge: "إرشاد أسري",
    intro:
      "الأهم في طب الأطفال ليس رقمًا واحدًا في يوم واحد، بل أن يسير الطفل بثبات على مساره الطبيعي مع الوقت.",
    steps: [
      {
        heading: "معنى المئوي (Percentile) ببساطة",
        items: [
          "المئوي 50th هو المتوسط؛ وجود طفلك عند 15th أو 25th أو 75th أو 85th أمر طبيعي تمامًا طالما يسير بثبات على نفس الخط ويتطور بصحة ونشاط.",
          "لا تقارن طفلك بطفل آخر من نفس العمر؛ الطول والوزن يتأثران ببنية الأبوين الوراثية (يمكنك إدخال طول الأب والأم لرؤية النطاق العائلي المتوقع).",
          "المنحنى المصري (7 خطوط): يمكنك التبديل إليه من شريط المنحنيات للمقارنة البصرية المستقلة بجانب معيار WHO/CDC العالمي.",
        ],
      },
      {
        heading: "التكبير والتفاعل مع المنحنى",
        items: [
          "اضغط على أي نقطة في المنحنى لمعرفة التاريخ والعمر والمئوي والملاحظات.",
          "استخدم أزرار (+ / −) أو الإصبعين (Pinch) للتكبير، أو اضغط «⛶ ملء الشاشة» لرؤية أوضح.",
        ],
      },
    ],
    tip: "التطبيق أداة توعية ومتابعة أسرية بإشراف د. علي حجازي، ولا يغني أبدًا عن الفحص المباشر لدى طبيب الأطفال.",
  },
  {
    id: "sharing_sync",
    icon: "👨‍👩‍👧‍👦",
    title: "4. مشاركة المنحنى مع الطبيب ومزامنة العائلة عبر واتساب",
    badge: "خصوصية كاملة",
    intro:
      "شارك صورة المنحنى أو تقرير PDF منسّق لطبيب الأطفال بضغطة واحدة، أو انقل البيانات بين موبايل الأب والأم عبر واتساب.",
    steps: [
      {
        heading: "مشاركة للطبيب أو العائلة",
        items: [
          "صورة المنحنى (PNG): من شاشة «المنحنيات» أو «الفحص السريع» اضغط «📤 صورة PNG» لإرسالها فورًا على واتساب.",
          "تقرير PDF شامل: من تبويب «المشاركة والنسخ» اضغط «📄 تقرير PDF للطبيب (A4)» لحفظ أو طباعة ملخص كامل بالمنحنيات والجدول التاريخي.",
        ],
      },
      {
        heading: "مزامنة البيانات بين جهازين (الدمج الذكي)",
        items: [
          "من الجهاز الأول: «المشاركة والنسخ» ← «💾 تصدير نسخة احتياطية (JSON)» وأرسل الملف على واتساب.",
          "على الجهاز الثاني: احفظ الملف ثم «المشاركة والنسخ» ← «📂 اختيار ملف JSON للاستيراد» ← اختر «الدمج الذكي (Smart Merge)» لإضافة الجديد دون مسح بياناتك.",
        ],
      },
    ],
    tip: "احتفظ بنسخة JSON احتياطية شهرية على واتساب لحماية ذكريات وقياسات نمو أطفالك لسنوات طويلة.",
  },
]);

export const GUIDE_SECTIONS_EN = Object.freeze([
  {
    id: "quick_and_install",
    icon: "⚡",
    title: "1. Quick Check & Installing Offline (PWA)",
    badge: "Free & Ad-Free",
    intro:
      "Adam Growth works immediately in your browser with zero sign-up, and installs onto your home screen for 100% offline use.",
    steps: [
      {
        heading: "Quick Check vs. Ongoing Tracking",
        items: [
          "In the '⚡ Quick Check' tab: enter sex, date of birth, and weight or height to plot your child instantly without creating a profile.",
          "Want to keep tracking over time? Tap 'Save as Child Profile' to store readings month by month on your device.",
        ],
      },
      {
        heading: "Install on Android, iPhone, or Windows (PWA)",
        items: [
          "Android (Chrome): tap '⬇ Install' in the top bar or open menu (⋮) → 'Install App'.",
          "iPhone / iPad (Safari): tap the Share button (⬆️) → 'Add to Home Screen'.",
          "Windows (Chrome / Edge): tap '⬇ Install' in the app bar or the (+) icon in the address bar.",
        ],
      },
    ],
    tip: "Your child's data never leaves your phone — 100% local privacy with zero servers.",
  },
  {
    id: "home_measurement",
    icon: "📏",
    title: "2. How to Measure Accurately at Home",
    badge: "Measurement Tips",
    intro:
      "Most unexpected home readings come from small measurement differences. Following these steps keeps curves accurate:",
    steps: [
      {
        heading: "Measuring Length & Height",
        items: [
          "Under 2 years: measure Recumbent Length lying flat with knees gently straight (evaluated automatically on WHO 2006).",
          "2 years and older: stand barefoot with heels, back, and head touching a flat wall (evaluated automatically on CDC 2000).",
          "Head Circumference: wrap a flexible tape around the widest part just above the eyebrows (auto-shown up to 5 years).",
        ],
      },
      {
        heading: "Weight & Preterm Infants",
        items: [
          "Weigh in light clothing (or dry diaper for infants) on the same scale whenever possible.",
          "Preterm (< 37 weeks): enter Gestational Age in weeks so Corrected Age is applied automatically until 24 months.",
        ],
      },
    ],
    tip: "Toggle '🩺 Pediatrician Details (Z-score)' anytime when showing the screen to your child's doctor.",
  },
  {
    id: "reading_charts",
    icon: "📈",
    title: "3. Understanding Percentiles & Growth Curves",
    badge: "Parent Guide",
    intro:
      "In pediatrics, steady tracking along a child's own curve over time matters far more than a single isolated reading.",
    steps: [
      {
        heading: "What Percentiles Mean",
        items: [
          "50th is the median; tracking steadily along the 15th, 25th, 75th, or 85th percentile is completely normal for healthy children.",
          "Enter both parents' heights in the child's profile to display the expected Mid-Parental Target Height range.",
          "Switch cleanly between WHO/CDC (Global) and the standalone 7-line Egyptian visual chart anytime.",
        ],
      },
      {
        heading: "Zooming & Exploring Points",
        items: [
          "Tap any plotted dot to view date, age, percentile, and context notes.",
          "Use + / − buttons, 2-finger pinch-to-zoom, drag-to-pan, or Fullscreen for a closer look.",
        ],
      },
    ],
    tip: "Adam Growth is an educational family tracking aid created by Dr. Ali Hegazy and does not replace direct pediatric care.",
  },
  {
    id: "sharing_sync",
    icon: "👨‍👩‍👧‍👦",
    title: "4. Sharing Reports & Family Sync via WhatsApp",
    badge: "100% Private",
    intro:
      "Export a crisp PNG chart or A4 pediatrician PDF in one tap, or sync records across parents' phones via WhatsApp JSON backup.",
    steps: [
      {
        heading: "Sharing with Your Pediatrician",
        items: [
          "Chart PNG: tap '📤 Share PNG' in Charts or Quick Check to send a high-res image directly on WhatsApp.",
          "A4 PDF Report: in 'Share & Backup', tap '📄 Pediatrician PDF Report (A4)' for a printable summary with charts and history.",
        ],
      },
      {
        heading: "Syncing Between Parents' Devices (Smart Merge)",
        items: [
          "Device 1: 'Share & Backup' → '💾 Export Backup (JSON)' and send via WhatsApp.",
          "Device 2: save the file → 'Share & Backup' → '📂 Choose JSON File to Import' → pick 'Smart Merge' to combine new readings safely.",
        ],
      },
    ],
    tip: "Save a monthly JSON backup to a family chat to preserve your children's growth records long-term.",
  },
]);

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderGuideView(containerEl, lang = "ar") {
  if (!containerEl) return;

  const isEn = lang === "en";
  const sections = isEn ? GUIDE_SECTIONS_EN : GUIDE_SECTIONS_AR;

  const aboutCardHtml = `
    <section class="about-dev-card card">
      <div class="about-dev-top">
        <div>
          <span class="pill pill-normal">${isEn ? "Free Public Family Edition" : "النسخة الأسرية المجانية"}</span>
          <h2 class="about-app-name">Adam Growth</h2>
          <p class="about-dev-author">
            ${isEn ? "Created & Supervised by" : "تطوير وإشراف:"}
            <strong dir="ltr">Dr. Ali Hegazy</strong>
            ${isEn ? "" : " (د. علي حجازي)"}
          </p>
        </div>
        <div class="about-badges" dir="ltr">
          <span class="pill pill-info">WHO 2006 (0–2y / HC 0–5y)</span>
          <span class="pill pill-normal">CDC 2000 (2–18y)</span>
          <span class="pill pill-watch">Egyptian 7-Line Visual</span>
        </div>
      </div>
      <p class="about-desc">
        ${
          isEn
            ? "100% free, ad-free, and offline-first pediatric growth tracker designed to empower parents and simplify clinic visits. Your child's records never leave your device."
            : "أداة مجانية بالكامل وبدون إعلانات تعمل أوفلاين لمتابعة نمو الأطفال بهدوء ودقة وتسهيل الزيارات الطبية. بيانات طفلك تبقى على جهازك فقط ولا تُرفع لأي سيرفر."
        }
      </p>
    </section>
  `;

  const sectionsHtml = sections
    .map((sec, idx) => {
      const blocksHtml = sec.steps
        .map(
          (blk) => `
            <div class="guide-subblock">
              <h4 class="guide-subheading">${escapeHtml(blk.heading)}</h4>
              <ol class="guide-step-list">
                ${blk.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
              </ol>
            </div>
          `
        )
        .join("");

      return `
        <details class="guide-accordion card" ${idx === 0 ? "open" : ""}>
          <summary class="guide-summary">
            <div class="guide-summary-title">
              <span class="guide-icon" aria-hidden="true">${sec.icon}</span>
              <span>${escapeHtml(sec.title)}</span>
            </div>
            <span class="pill pill-normal">${escapeHtml(sec.badge)}</span>
          </summary>
          <div class="guide-body">
            <p class="guide-intro">${escapeHtml(sec.intro)}</p>
            ${blocksHtml}
            <div class="guide-tip">
              <strong>${isEn ? "Tip:" : "ملاحظة عملية:"}</strong> ${escapeHtml(sec.tip)}
            </div>
          </div>
        </details>
      `;
    })
    .join("");

  containerEl.innerHTML = `
    ${aboutCardHtml}
    <div class="guide-header-card card">
      <h3 class="section-title">${
        isEn
          ? "Parent Guide (Quick Check • Home Measuring • Sharing)"
          : "دليل الأهل السريع (الفحص السريع • القياس الدقيق • المشاركة)"
      }</h3>
      <p class="muted-text" style="margin:6px 0 0;font-size:13.5px;">
        ${
          isEn
            ? "Tap any section below to expand or collapse."
            : "اضغط على أي قسم لفتحه أو طيّه."
        }
      </p>
    </div>
    <div class="guide-stack">
      ${sectionsHtml}
    </div>
  `;
}
