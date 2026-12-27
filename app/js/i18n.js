/**
 * Bilingual Internationalization Module (Arabic RTL / English LTR)
 * File: app/js/i18n.js
 * Public Family Edition: "Adam Growth" — Created by Dr. Ali Hegazy
 */

export const LANG_META_KEY = "ui_language";
export const SUPPORTED_LANGS = Object.freeze(["ar", "en"]);

let _currentLang = "ar";

export const TRANSLATIONS = Object.freeze({
  ar: {
    app_title_doc: "Adam Growth — متابعة نمو الأطفال",
    brand_title: "Adam Growth",
    brand_sub: "متابعة نمو الأطفال • WHO / CDC",
    lang_toggle_label: "EN",
    lang_toggle_title: "Switch to English",
    btn_add_child_top: "+ طفل",
    select_child_empty: "لا يوجد ملفات بعد",
    select_child_aria: "اختيار ملف الطفل",

    // Navigation (5 crisp tabs)
    nav_quick: "⚡ فحص سريع",
    nav_overview: "ملفاتي والمتابعة",
    nav_charts: "المنحنيات",
    nav_backup: "المشاركة والنسخ",
    nav_guide: "الدليل",
    bnav_quick: "فحص سريع",
    bnav_overview: "المتابعة",
    bnav_charts: "المنحنيات",
    bnav_backup: "المشاركة",
    bnav_guide: "الدليل",

    // Trust Banner & Parent/Doctor Mode
    trust_strip_text: "مجاني 100% • بدون إعلانات • بدون تسجيل حساب • بيانات طفلك لا تغادر هاتفك",
    toggle_doctor_details: "🩺 تفاصيل للطبيب (Z-score)",
    toggle_doctor_details_hint: "إظهار Z-score والمؤشرات الإحصائية التفصيلية",

    // One-time Medical Disclaimer Modal
    disc_badge: "تنويه قبل البدء",
    disc_title: "مرحبًا بك في Adam Growth",
    disc_p1: "أداة مجانية وخاصة لمتابعة نمو الأطفال وفق جداول منظمة الصحة العالمية (WHO) ومراكز السيطرة على الأمراض (CDC) مع المنحنى المصري الاسترشادي.",
    disc_p2: "جميع البيانات تُحفظ محليًا على هاتفك فقط ولا تُرفع لأي سيرفر. هذه الأداة للمتابعة الأسرية وتجهيز البيانات للزيارة الطبية، ولا تُعد تشخيصًا طبيًا بديلاً عن فحص طبيب الأطفال.",
    disc_credit: "إشراف وتطوير: د. علي حجازي (Dr. Ali Hegazy)",
    btn_disc_accept: "فهمت — ابدأ الاستخدام",

    // Quick Check Mode (No Profile Required)
    qc_title: "فحص سريع لنمو طفلك (بدون إنشاء ملف)",
    qc_sub: "أدخل تاريخ الميلاد والوزن أو الطول لمعرفة موقع طفلك على منحنى النمو فورًا، ويمكنك حفظه كملف للمتابعة لاحقًا.",
    qc_lbl_sex: "الجنس",
    qc_lbl_dob: "تاريخ الميلاد",
    qc_lbl_date: "تاريخ القياس",
    qc_lbl_ga: "عمر الحمل بالأسابيع (للخدّج أقل من 37 — اختياري)",
    qc_lbl_weight: "الوزن (kg)",
    qc_lbl_height: "الطول (cm)",
    qc_lbl_hc: "محيط الرأس (cm — حتى 5 سنوات)",
    qc_btn_check: "⚡ احسب واعرض المنحنى",
    qc_btn_reset: "مسح الحقول",
    qc_results_title: "نتيجة الفحص السريع",
    qc_btn_save_profile: "💾 احفظ كملف للمتابعة المستمرة",
    qc_btn_share_png: "📤 مشاركة صورة المنحنى",
    qc_age_summary: "العمر المحسوب: {age} • المرجع: {std}",
    qc_save_modal_title: "حفظ الفحص كملف طفل جديد",
    qc_save_modal_hint: "أدخل اسم الطفل فقط وسنحفظ بياناته وهذا القياس مباشرة في قسم «المتابعة».",
    qc_err_dob: "يرجى إدخال تاريخ ميلاد صحيح (غير مستقبلي).",
    qc_err_metric: "يرجى إدخال قيمة واحدة على الأقل (الوزن أو الطول أو محيط الرأس).",
    qc_err_date: "تاريخ القياس لا يمكن أن يسبق الميلاد أو يكون في المستقبل.",
    qc_status_normal: "ضمن النطاق الطبيعي المعتاد",
    qc_status_watch_low: "قريب من الحد الأدنى — يُفضّل المتابعة الدورية",
    qc_status_watch_high: "قريب من الحد الأعلى — يُفضّل تنظيم التغذية والمتابعة",
    qc_status_alert_low: "أقل من النطاق المعتاد — تأكد من القياس واعرضه على الطبيب",
    qc_status_alert_high: "أعلى من النطاق المعتاد — تأكد من القياس واعرضه على الطبيب",
    qc_status_out: "خارج نطاق الجدول المرجعي لهذا العمر",

    // Home Measurement Accuracy Tips
    meas_tips_title: "📏 نصيحة سريعة لدقة القياس في المنزل:",
    meas_tips_body: "أقل من سنتين: يُقاس الطول مستلقيًا مع فرد الركبتين. من سنتين فأكثر: واقفًا بدون حذاء والظهر والكعبان ملاصقان للحائط. للوزن: بملابس خفيفة وعلى نفس الميزان.",

    // Startup & Reminders
    banner_loading: "جارٍ تهيئة قاعدة البيانات المحلية وتحميل جداول WHO / CDC...",
    banner_load_error: "تنبيه: تعذر تحميل جداول WHO/CDC ({msg}). تأكد من وجود ملفات app/data/*.json.",
    reminder_title: "تذكير لطيف بالنسخ الاحتياطي:",
    reminder_first_msg: "لم تأخذ نسخة احتياطية لبيانات أطفالك بعد — احفظ نسخة JSON على واتساب لضمان عدم فقدانها.",
    reminder_days_msg: "مرّ {days} يومًا منذ آخر نسخة احتياطية — يُنصح بتصدير نسخة JSON جديدة.",
    btn_reminder_now: "أخذ نسخة الآن",
    btn_reminder_later: "لاحقًا",

    // Empty state & Child profile header
    empty_welcome_title: "لا يوجد ملفات أطفال محفوظة بعد",
    empty_welcome_desc: "يمكنك استخدام «⚡ الفحص السريع» فورًا بدون ملف، أو إنشاء ملف دائم لطفلك لمتابعة مسار نموه شهرًا بشهر على جهازك.",
    btn_empty_add_child: "+ إنشاء ملف طفل جديد",
    btn_empty_quick: "⚡ جرّب الفحص السريع",
    btn_empty_import: "استيراد نسخة العائلة (JSON)",
    badge_preterm: "خديج (العمر المصحح)",
    btn_add_measurement: "+ قياس جديد",
    btn_edit_child: "تعديل الملف",
    mph_label: "الطول العائلي المتوقع (Mid-Parental Height):",
    sex_male: "ذكر (Male)",
    sex_female: "أنثى (Female)",
    sex_male_short: "ولد",
    sex_female_short: "بنت",
    meta_dob: "الميلاد: {dob}",
    meta_age_now: "العمر الحالي: {age}",
    meta_age_corrected: "العمر الحالي: {chrono} (المصحح: {corr})",
    meta_ga: "عمر الحمل: {ga} أسبوع",

    // Overview & Measurements
    meas_section_title: "سجل القياسات التاريخي",
    meas_count_label: "{count} قياس مسجّل",
    btn_add_meas_inline: "+ إضافة قياس",
    meas_empty_text: "لم يتم تسجيل أي قياس لهذا الطفل بعد.",
    btn_first_meas: "تسجيل أول قياس الآن",
    kpi_wfa: "آخر وزن",
    kpi_lfa: "آخر طول (مستلقيًا)",
    kpi_hfa: "آخر طول (واقفًا)",
    kpi_bmi: "مؤشر الكتلة (BMI)",
    kpi_wfl: "تناسق الوزن/الطول",
    kpi_hc: "محيط الرأس",
    kpi_not_recorded: "غير مسجّل بعد",
    trend_first: "— قياس أول",
    trend_switch_24m: "↔ انتقال طبيعي لعمر سنتين",
    trend_up: "صعود بالمسار",
    trend_down: "انخفاض بالمسار",
    trend_stable: "مسار ثابت",
    velocity_title: "معدل النمو (Growth Velocity):",
    velocity_weight_pill: "الوزن:",
    velocity_height_pill: "الطول:",
    velocity_hc_pill: "الرأس:",
    velocity_need_two: "يلزم قياسان بفاصل زمني كافٍ لحساب معدل النمو.",
    quick_alert_stable: "✓ المسار مطمئن ومستقر:",
    quick_alert_stable_desc: "لا توجد ملاحظات تستدعي القلق حاليًا وفق جداول WHO/CDC.",
    btn_view_chart: "عرض المنحنى",
    chip_wfa: "الوزن (WFA)",
    chip_lfa: "الطول (LFA)",
    chip_hfa: "الطول (HFA)",
    chip_bmi: "BMI-for-Age",
    chip_wfl: "الوزن/الطول (WFL)",
    chip_hc: "محيط الرأس (HC)",
    out_of_range: "خارج المدى",
    percentile_word: "المئوي:",
    note_prefix: "ملاحظة:",
    override_tag: "✓ تم تأكيد الرقم يدويًا بعد المراجعة",
    btn_edit: "تعديل",
    btn_delete: "حذف",
    age_corrected_inline: "{chrono} (مصحح: {corr})",

    // Severities (Calmer parent labels)
    sev_normal: "طبيعي",
    sev_info: "معلومة",
    sev_watch: "متابعة",
    sev_alert: "ينصح بمراجعة الطبيب",
    sev_normal_long: "طبيعي ومستقر",
    sev_info_long: "معلومة مطمئنة",
    sev_watch_long: "يُفضّل المتابعة",
    sev_alert_long: "ينصح بالمراجعة مع الطبيب",

    // Charts Tab
    fs_title_fallback: "منحنى النمو — وضع ملء الشاشة",
    btn_exit_fullscreen: "✕ إغلاق ملء الشاشة",
    chart_btn_wfa: "الوزن للعمر",
    chart_btn_height: "الطول للعمر",
    chart_btn_wfl: "الوزن/الطول",
    chart_btn_bmi: "مؤشر الكتلة (BMI)",
    chart_btn_hc: "محيط الرأس",
    view_mode_who: "WHO / CDC (العالمي)",
    view_mode_egypt: "المنحنى المصري (7 خطوط)",
    zoom_period_label: "الفترة:",
    zoom_auto: "تلقائي",
    zoom_all: "الكل",
    zoom_in_title: "تكبير (+)",
    zoom_out_title: "تصغير (−)",
    zoom_reset_title: "إعادة ضبط التكبير",
    zoom_fs_enter: "⛶ ملء الشاشة",
    zoom_fs_exit: "✕ تصغير",
    btn_share_png: "📤 صورة PNG",
    chart_footnote: "اضغط على أي نقطة للتفاصيل • استخدم + / − أو الإصبعين (Pinch) للتكبير والسحب للتحريك، أو زر ملء الشاشة.",
    chart_render_err: "تعذر رسم المنحنى: {msg}",

    // Observations / Alerts Section inside Overview
    alerts_panel_title: "ملاحظات المسار والنمو (WHO / CDC)",
    alerts_panel_sub: "تذكر دائمًا: المسار المستقر مع الوقت أهم من قراءة واحدة منفردة.",
    alerts_none_badge: "✓ مستقر ومطمئن",
    alerts_none_title: "القراءات ضمن النطاق المعتاد",
    alerts_none_desc: "أحدث قياس ({date}) يسير بشكل مطمئن وفق معايير WHO/CDC.",
    alerts_disclaimer_title: "تذكير مهم للأهل:",
    alerts_disclaimer_body: "إذا ظهرت ملاحظة متابعة، تأكد أولاً من دقة الميزان والقياس، وشارك صورة المنحنى مع طبيب الأطفال في الزيارة القادمة. التطبيق للمتابعة ولا يغني عن الفحص الطبي.",

    // Backup & Share Tab
    bk_card1_title: "1. مشاركة التقارير مع الطبيب والعائلة",
    bk_card1_sub: "تصدير تقرير منسّق للطفل المختار حاليًا مع المنحنيات وسجل القياسات والملاحظات.",
    bk_pdf_include_charts: "تضمين صور المنحنيات داخل التقرير",
    bk_pdf_include_egypt: "استخدام المنحنى المصري (7 خطوط) داخل صور التقرير بدلاً من WHO/CDC",
    btn_export_pdf: "📄 تقرير PDF للطبيب (A4)",
    btn_backup_png: "🖼️ مشاركة المنحنى الحالي PNG",
    bk_pdf_hint_ready: "التقرير سيصدر للطفل المختار حاليًا: {name}.",
    bk_pdf_hint_empty: "أنشئ ملف طفل أولاً (أو احفظ نتيجة الفحص السريع) لتصدير تقرير PDF.",
    bk_card2_title: "2. النسخ الاحتياطي وتبادل البيانات عبر واتساب (JSON)",
    bk_card2_sub: "ملف واحد آمن يشمل جميع ملفات الأطفال وقياساتهم لنقله بين موبايل الأب والأم أو للاحتفاظ به.",
    bk_stats_html: "المحفوظ على جهازك الآن: <strong>{children}</strong> ملف طفل و <strong>{meas}</strong> قياس.<br />آخر نسخة احتياطية: <strong>{last}</strong>",
    bk_never: "لم تُؤخذ بعد",
    btn_export_json: "💾 تصدير نسخة احتياطية (JSON)",
    bk_card3_title: "3. استيراد نسخة احتياطية من جهاز آخر",
    bk_card3_sub: "اختر ملف growth_backup_v1_*.json المستلم عبر واتساب؛ ستظهر معاينة قبل تعديل أي بيانات.",
    btn_pick_json: "📂 اختيار ملف JSON للاستيراد",
    import_no_file: "لم يتم اختيار ملف بعد",
    import_invalid_title: "ملف النسخة الاحتياطية غير صالح (لم يتم تعديل بياناتك):",
    import_source_info: "المصدر: {device} • تاريخ التصدير: {date}",
    import_mode_smart: "الدمج الذكي (Smart Merge — الموصى به)",
    import_mode_replace: "الاستبدال الكامل (Replace All)",
    import_replace_hint: "يُحفظ تلقائيًا نسخة أمان قبل الاستبدال للتراجع بضغطة واحدة.",
    import_stat_children: "أطفال جدد: <strong>{added}</strong> (وتحديث {updated})",
    import_stat_meas: "قياسات جديدة: <strong>{added}</strong> (وتحديث {updated})",
    import_stat_total: "الإجمالي بعد الدمج: <strong>{children} طفل</strong> و <strong>{meas} قياس</strong>",
    btn_apply_import: "تنفيذ الاستيراد المحدد",
    btn_cancel_import: "إلغاء المعاينة",
    recovery_title: "توجد نسخة استرداد أمان تلقائية:",
    recovery_meta: "محفوظة بتاريخ {date} ({children} طفل، {meas} قياس).",
    btn_restore_snapshot: "↩ تراجع واستعادة النسخة السابقة",

    // Child Modal
    modal_child_add_title: "إضافة ملف طفل جديد",
    modal_child_edit_title: "تعديل ملف الطفل — {name}",
    lbl_child_name: "اسم الطفل",
    ph_child_name: "مثال: آدم",
    lbl_child_sex: "الجنس",
    lbl_child_dob: "تاريخ الميلاد",
    lbl_child_ga: "عمر الحمل عند الولادة بالأسابيع (اختياري للخدّج)",
    ph_child_ga: "مثال: 39 (أو 34 للخدّج)",
    hint_child_ga: "للأطفال المولودين قبل 37 أسبوعًا يُحسب العمر المصحح تلقائيًا حتى سن سنتين.",
    lbl_father_h: "طول الأب (cm — اختياري)",
    ph_father_h: "مثال: 176",
    lbl_mother_h: "طول الأم (cm — اختياري)",
    ph_mother_h: "مثال: 162",
    lbl_child_notes: "ملاحظات عامة (اختياري)",
    ph_child_notes: "أي ملاحظات عامة عن الطفل...",
    btn_delete_child: "حذف الملف",
    btn_cancel: "إلغاء",
    btn_save_child: "حفظ الملف",

    // Measurement Modal
    modal_meas_add_title: "قياس جديد — {name}",
    modal_meas_edit_title: "تعديل قياس ({date})",
    lbl_meas_age_at: "العمر عند القياس:",
    meas_invalid_date_preview: "تاريخ غير صالح (قبل الميلاد)",
    meas_bad_date_pill: "خطأ بالتاريخ",
    meas_over_18_pill: "أكبر من 18 سنة",
    meas_partial_helper: "يمكن إدخال قيمة واحدة فقط (مثل الوزن فقط) أو جميع القيم معًا.",
    lbl_meas_date: "تاريخ القياس",
    lbl_meas_weight: "الوزن (kg)",
    ph_meas_weight: "مثال: 9.45",
    lbl_meas_height: "الطول (cm)",
    ph_meas_height: "مثال: 75.5",
    lbl_meas_posture: "وضعية قياس الطول",
    opt_recumbent: "مستلقيًا (الموصى به أقل من سنتين)",
    opt_standing: "واقفًا (الموصى به من سنتين فأكثر)",
    lbl_meas_hc: "محيط الرأس (cm)",
    ph_meas_hc: "مثال: 46.2",
    hint_meas_hc: "يظهر تلقائيًا حتى سن 5 سنوات وفق معيار WHO.",
    btn_show_hc: "+ إظهار حقل محيط الرأس (أكبر من 5 سنوات — للحفظ فقط)",
    lbl_meas_note: "ملاحظة (اختياري — تظهر على المنحنى)",
    ph_meas_note: "مثال: بعد دور برد / ميزان العيادة / فترة تسنين",
    btn_save_meas: "فحص وحفظ القياس",
    meas_blocking_header: "يرجى تصحيح الملاحظات التالية قبل الحفظ:",

    // Sanity & Confirm Modals
    modal_sanity_title: "مراجعة سريعة للأرقام قبل الحفظ",
    sanity_intro: "تأكد سريعًا من الأرقام التالية لتفادي أخطاء الكتابة أو الميزان، ويمكنك تأكيد الحفظ إذا كانت صحيحة بالفعل:",
    btn_sanity_edit_existing: "تعديل القياس المسجّل بنفس التاريخ",
    btn_sanity_back: "رجوع للتعديل",
    btn_sanity_confirm: "الأرقام صحيحة — احفظ",
    modal_confirm_title: "تأكيد الإجراء",
    btn_confirm_ok: "تأكيد",

    // Validation & Toasts
    err_name_req: "يرجى إدخال اسم الطفل.",
    err_dob_req: "يرجى إدخال تاريخ الميلاد.",
    err_dob_future: "تاريخ الميلاد لا يمكن أن يكون في المستقبل.",
    err_ga_range: "عمر الحمل يجب أن يكون بين 22 و 45 أسبوعًا.",
    err_father_range: "طول الأب يجب أن يكون بين 81 و 250 سم.",
    err_mother_range: "طول الأم يجب أن يكون بين 81 و 250 سم.",
    toast_child_updated: "تم تحديث ملف الطفل بنجاح.",
    toast_child_added: "تم حفظ ملف ({name}) بنجاح.",
    toast_qc_saved: "تم إنشاء ملف ({name}) وحفظ القياس للمتابعة المستمرة.",
    toast_child_deleted: "تم حذف ملف \"{name}\".",
    toast_meas_updated: "تم تحديث القياس بنجاح.",
    toast_meas_saved: "تم حفظ القياس بنجاح.",
    toast_meas_deleted: "تم حذف القياس.",
    toast_need_child: "يرجى اختيار أو إنشاء ملف طفل أولاً.",
    toast_png_ready: "تم تجهيز صورة المنحنى بنجاح.",
    toast_pdf_ready: "تم تجهيز تقرير PDF للطباعة أو الحفظ.",
    toast_json_exported: "تم تصدير النسخة الاحتياطية بنجاح.",
    toast_merge_done: "تم الدمج الذكي بنجاح: +{children} طفل، +{meas} قياس.",
    toast_replace_done: "تم الاستبدال الكامل وحفظ نسخة استرداد أمان تلقائيًا.",
    toast_restored: "تمت استعادة النسخة السابقة بنجاح.",
    toast_no_snapshot: "لا توجد نسخة استرداد متاحة.",
    confirm_del_child_title: "حذف ملف الطفل",
    confirm_del_child_msg: "هل أنت متأكد من حذف ملف \"{name}\" وجميع قياساته المسجلة؟",
    confirm_del_child_btn: "نعم، احذف الملف",
    confirm_del_meas_title: "حذف القياس",
    confirm_del_meas_msg: "هل تريد حذف القياس المسجّل بتاريخ ({date})؟",
    confirm_del_meas_btn: "حذف القياس",
    confirm_replace_title: "تأكيد الاستبدال الكامل",
    confirm_replace_msg: "سيتم استبدال جميع البيانات الحالية بمحتوى الملف المستورد (مع حفظ نسخة استرداد تلقائية للتراجع). هل تريد المتابعة؟",
    confirm_replace_btn: "نعم، استبدل الكل",
    confirm_restore_title: "استعادة النسخة السابقة",
    confirm_restore_msg: "هل تريد التراجع عن آخر استبدال كامل واستعادة النسخة السابقة؟",
    confirm_restore_btn: "استعادة النسخة",

    // Footer & PWA
    footer_credit: "Adam Growth • تطوير وإشراف: د. علي حجازي — Dr. Ali Hegazy",
    btn_install_pwa: "⬇ تثبيت",
    btn_install_pwa_title: "تثبيت Adam Growth على الجهاز للعمل أوفلاين",
    toast_pwa_installed: "تم تثبيت Adam Growth بنجاح — يعمل الآن أوفلاين بالكامل.",
    offline_pill_label: "وضع أوفلاين (يعمل بدون إنترنت)",
    sw_update_msg: "يتوفر تحديث جديد لتطبيق Adam Growth.",
    btn_sw_reload: "تحديث الآن",
  },

  en: {
    app_title_doc: "Adam Growth — Child Growth Tracker",
    brand_title: "Adam Growth",
    brand_sub: "Child Growth Tracker • WHO / CDC",
    lang_toggle_label: "عربي",
    lang_toggle_title: "التبديل إلى العربية",
    btn_add_child_top: "+ Child",
    select_child_empty: "No profiles yet",
    select_child_aria: "Select child profile",

    // Navigation (5 crisp tabs)
    nav_quick: "⚡ Quick Check",
    nav_overview: "My Children",
    nav_charts: "Charts",
    nav_backup: "Share & Backup",
    nav_guide: "Guide",
    bnav_quick: "Quick",
    bnav_overview: "Tracking",
    bnav_charts: "Charts",
    bnav_backup: "Share",
    bnav_guide: "Guide",

    // Trust Banner & Parent/Doctor Mode
    trust_strip_text: "100% Free • No Ads • No Account Required • Your child's data never leaves your device",
    toggle_doctor_details: "🩺 Pediatrician Details (Z-score)",
    toggle_doctor_details_hint: "Show Z-scores and detailed clinical metrics",

    // One-time Medical Disclaimer Modal
    disc_badge: "Before You Start",
    disc_title: "Welcome to Adam Growth",
    disc_p1: "A free, private, offline pediatric growth tracker based on official WHO (0–2y / HC 0–5y) and CDC 2000 (2–18y) standards, plus an optional 7-line Egyptian visual chart.",
    disc_p2: "All records stay strictly on your own device with zero server uploads. This tool is designed to support family tracking and clinic visits and does not replace direct pediatric evaluation.",
    disc_credit: "Created & Supervised by Dr. Ali Hegazy",
    btn_disc_accept: "I Understand — Get Started",

    // Quick Check Mode (No Profile Required)
    qc_title: "Quick Growth Check (No Profile Needed)",
    qc_sub: "Enter date of birth and weight or height to instantly see where your child plots on the growth curve — save as a profile anytime.",
    qc_lbl_sex: "Sex",
    qc_lbl_dob: "Date of Birth",
    qc_lbl_date: "Measurement Date",
    qc_lbl_ga: "Gestational Age in weeks (if preterm < 37w — optional)",
    qc_lbl_weight: "Weight (kg)",
    qc_lbl_height: "Length / Height (cm)",
    qc_lbl_hc: "Head Circumference (cm — up to 5y)",
    qc_btn_check: "⚡ Check & Plot Now",
    qc_btn_reset: "Clear",
    qc_results_title: "Quick Check Summary",
    qc_btn_save_profile: "💾 Save as Child Profile",
    qc_btn_share_png: "📤 Share Chart PNG",
    qc_age_summary: "Calculated Age: {age} • Standard: {std}",
    qc_save_modal_title: "Save Quick Check as Child Profile",
    qc_save_modal_hint: "Enter your child's name to save this profile and reading directly into My Children for ongoing tracking.",
    qc_err_dob: "Please enter a valid date of birth (not in the future).",
    qc_err_metric: "Please enter at least one value (Weight, Length/Height, or Head Circumference).",
    qc_err_date: "Measurement date cannot be before birth or in the future.",
    qc_status_normal: "Within typical range for age",
    qc_status_watch_low: "Near lower range — monitor periodically",
    qc_status_watch_high: "Near upper range — monitor nutrition & trend",
    qc_status_alert_low: "Below typical range — verify reading & discuss with pediatrician",
    qc_status_alert_high: "Above typical range — verify reading & discuss with pediatrician",
    qc_status_out: "Outside reference table range for this age",

    // Home Measurement Accuracy Tips
    meas_tips_title: "📏 Quick Home Measurement Tips:",
    meas_tips_body: "Under 2y: measure length lying flat with knees gently straight. 2y+: stand barefoot with heels and back against a flat wall. Weight: light clothing on the same scale.",

    // Startup & Reminders
    banner_loading: "Initializing local storage and loading official WHO / CDC tables...",
    banner_load_error: "Notice: Could not load WHO/CDC tables ({msg}). Ensure app/data/*.json files exist.",
    reminder_title: "Friendly Backup Reminder:",
    reminder_first_msg: "You haven't exported a backup yet — save a JSON backup via WhatsApp to keep your records safe.",
    reminder_days_msg: "It has been {days} days since your last backup — consider exporting a fresh JSON backup.",
    btn_reminder_now: "Backup Now",
    btn_reminder_later: "Later",

    // Empty state & Child profile header
    empty_welcome_title: "No Saved Child Profiles Yet",
    empty_welcome_desc: "Use Quick Check instantly without creating a profile, or create a permanent profile to track growth month by month locally on your device.",
    btn_empty_add_child: "+ Create Child Profile",
    btn_empty_quick: "⚡ Try Quick Check",
    btn_empty_import: "Import Family Backup (JSON)",
    badge_preterm: "Preterm (Corrected Age)",
    btn_add_measurement: "+ New Reading",
    btn_edit_child: "Edit Profile",
    mph_label: "Mid-Parental Target Height:",
    sex_male: "Male",
    sex_female: "Female",
    sex_male_short: "Boy",
    sex_female_short: "Girl",
    meta_dob: "DOB: {dob}",
    meta_age_now: "Current Age: {age}",
    meta_age_corrected: "Current Age: {chrono} (Corrected: {corr})",
    meta_ga: "Gestational Age: {ga} wks",

    // Overview & Measurements
    meas_section_title: "Measurements History",
    meas_count_label: "{count} recorded reading(s)",
    btn_add_meas_inline: "+ Add Reading",
    meas_empty_text: "No measurements recorded for this child yet.",
    btn_first_meas: "Record First Reading",
    kpi_wfa: "Latest Weight",
    kpi_lfa: "Latest Length",
    kpi_hfa: "Latest Height",
    kpi_bmi: "Body Mass Index (BMI)",
    kpi_wfl: "Weight-for-Length",
    kpi_hc: "Head Circumference",
    kpi_not_recorded: "Not recorded yet",
    trend_first: "— First reading",
    trend_switch_24m: "↔ Expected 24m switch",
    trend_up: "Upward trend",
    trend_down: "Downward trend",
    trend_stable: "Steady channel",
    velocity_title: "Growth Velocity:",
    velocity_weight_pill: "Weight:",
    velocity_height_pill: "Height:",
    velocity_hc_pill: "Head:",
    velocity_need_two: "At least two readings with a sufficient interval are needed to calculate velocity.",
    quick_alert_stable: "✓ Steady & Reassuring Trajectory:",
    quick_alert_stable_desc: "No concerns flagged under WHO/CDC standards.",
    btn_view_chart: "View Chart",
    chip_wfa: "Weight (WFA)",
    chip_lfa: "Length (LFA)",
    chip_hfa: "Height (HFA)",
    chip_bmi: "BMI-for-Age",
    chip_wfl: "Weight/Length (WFL)",
    chip_hc: "Head Circ. (HC)",
    out_of_range: "Out of range",
    percentile_word: "Percentile:",
    note_prefix: "Note:",
    override_tag: "✓ Manually confirmed after review",
    btn_edit: "Edit",
    btn_delete: "Delete",
    age_corrected_inline: "{chrono} (Corrected: {corr})",

    // Severities (Calmer parent labels)
    sev_normal: "Normal",
    sev_info: "Info",
    sev_watch: "Follow-up",
    sev_alert: "Discuss w/ Doctor",
    sev_normal_long: "Normal & Steady",
    sev_info_long: "Reassuring Info",
    sev_watch_long: "Worth Monitoring",
    sev_alert_long: "Discuss with Pediatrician",

    // Charts Tab
    fs_title_fallback: "Growth Chart — Fullscreen",
    btn_exit_fullscreen: "✕ Exit Fullscreen",
    chart_btn_wfa: "Weight-for-Age",
    chart_btn_height: "Length/Height",
    chart_btn_wfl: "Weight/Length",
    chart_btn_bmi: "BMI-for-Age",
    chart_btn_hc: "Head Circ.",
    view_mode_who: "WHO / CDC (Global)",
    view_mode_egypt: "Egyptian Chart (7 Lines)",
    zoom_period_label: "Window:",
    zoom_auto: "Auto",
    zoom_all: "All",
    zoom_in_title: "Zoom In (+)",
    zoom_out_title: "Zoom Out (−)",
    zoom_reset_title: "Reset Zoom",
    zoom_fs_enter: "⛶ Fullscreen",
    zoom_fs_exit: "✕ Exit",
    btn_share_png: "📤 Share PNG",
    chart_footnote: "Tap any point for details • Use + / − or 2-finger pinch to zoom and drag to pan, or press Fullscreen.",
    chart_render_err: "Unable to render chart: {msg}",

    // Observations / Alerts Section inside Overview
    alerts_panel_title: "Growth Trajectory Observations (WHO / CDC)",
    alerts_panel_sub: "Remember: a steady trajectory over time matters far more than a single isolated reading.",
    alerts_none_badge: "✓ Steady & On Track",
    alerts_none_title: "Readings Within Typical Range",
    alerts_none_desc: "The latest reading ({date}) tracks steadily under WHO/CDC standards.",
    alerts_disclaimer_title: "Note for Parents:",
    alerts_disclaimer_body: "If a follow-up note appears, double-check the scale or measuring posture first, and share the chart with your pediatrician at your next visit. This app does not replace clinical care.",

    // Backup & Share Tab
    bk_card1_title: "1. Share Reports with Pediatrician & Family",
    bk_card1_sub: "Generate a clean A4 report for the active child including growth charts, velocity, notes, and history.",
    bk_pdf_include_charts: "Include high-resolution growth charts in the report",
    bk_pdf_include_egypt: "Render report charts using the 7-line Egyptian visual chart (instead of WHO/CDC)",
    btn_export_pdf: "📄 Pediatrician PDF Report (A4)",
    btn_backup_png: "🖼️ Share Current Chart PNG",
    bk_pdf_hint_ready: "Report will be generated for the currently selected child: {name}.",
    bk_pdf_hint_empty: "Create a child profile first (or save a Quick Check) to export a PDF report.",
    bk_card2_title: "2. Offline Backup & Family Sync via WhatsApp (JSON)",
    bk_card2_sub: "A single private file containing all profiles and readings to back up or share across parents' devices.",
    bk_stats_html: "Stored locally on this device: <strong>{children}</strong> profile(s) and <strong>{meas}</strong> reading(s).<br />Last backup: <strong>{last}</strong>",
    bk_never: "Never backed up",
    btn_export_json: "💾 Export Backup (JSON)",
    bk_card3_title: "3. Import Backup from Another Device",
    bk_card3_sub: "Select a growth_backup_v1_*.json file received via WhatsApp; a full preview is shown before applying.",
    btn_pick_json: "📂 Choose JSON File to Import",
    import_no_file: "No file selected yet",
    import_invalid_title: "Invalid backup file (your local data was NOT modified):",
    import_source_info: "Source: {device} • Exported: {date}",
    import_mode_smart: "Smart Merge (Recommended)",
    import_mode_replace: "Replace All",
    import_replace_hint: "An automatic safety snapshot is saved first so you can undo with one tap.",
    import_stat_children: "New children: <strong>{added}</strong> ({updated} updated)",
    import_stat_meas: "New readings: <strong>{added}</strong> ({updated} updated)",
    import_stat_total: "Total after merge: <strong>{children} child(ren)</strong> & <strong>{meas} reading(s)</strong>",
    btn_apply_import: "Apply Selected Import",
    btn_cancel_import: "Cancel Preview",
    recovery_title: "Automatic pre-replace safety snapshot available:",
    recovery_meta: "Saved on {date} ({children} child(ren), {meas} reading(s)).",
    btn_restore_snapshot: "↩ Undo & Restore Previous Data",

    // Child Modal
    modal_child_add_title: "Add New Child Profile",
    modal_child_edit_title: "Edit Child Profile — {name}",
    lbl_child_name: "Child Name",
    ph_child_name: "e.g. Adam",
    lbl_child_sex: "Sex",
    lbl_child_dob: "Date of Birth",
    lbl_child_ga: "Gestational Age at Birth in weeks (optional for preterm)",
    ph_child_ga: "e.g. 39 (or 34 if preterm)",
    hint_child_ga: "If born before 37 weeks, Corrected Age is applied automatically under 24 months.",
    lbl_father_h: "Father's Height (cm — optional)",
    ph_father_h: "e.g. 176",
    lbl_mother_h: "Mother's Height (cm — optional)",
    ph_mother_h: "e.g. 162",
    lbl_child_notes: "General Notes (optional)",
    ph_child_notes: "Any general notes...",
    btn_delete_child: "Delete Profile",
    btn_cancel: "Cancel",
    btn_save_child: "Save Profile",

    // Measurement Modal
    modal_meas_add_title: "New Reading — {name}",
    modal_meas_edit_title: "Edit Reading ({date})",
    lbl_meas_age_at: "Age at reading:",
    meas_invalid_date_preview: "Invalid date (before DOB)",
    meas_bad_date_pill: "Invalid Date",
    meas_over_18_pill: "Over 18 years",
    meas_partial_helper: "You can enter a single metric (e.g. weight only) or all metrics together.",
    lbl_meas_date: "Measurement Date",
    lbl_meas_weight: "Weight (kg)",
    ph_meas_weight: "e.g. 9.45",
    lbl_meas_height: "Length / Height (cm)",
    ph_meas_height: "e.g. 75.5",
    lbl_meas_posture: "Measurement Posture",
    opt_recumbent: "Recumbent Length (recommended under 2 years)",
    opt_standing: "Standing Height (recommended 2 years and older)",
    lbl_meas_hc: "Head Circumference (cm)",
    ph_meas_hc: "e.g. 46.2",
    hint_meas_hc: "Shown automatically up to 5 years per WHO.",
    btn_show_hc: "+ Show Head Circumference field (over 5y — log only)",
    lbl_meas_note: "Context Note (optional — shown on chart)",
    ph_meas_note: "e.g. After flu / clinic scale / teething",
    btn_save_meas: "Check & Save Reading",
    meas_blocking_header: "Please fix the following before saving:",

    // Sanity & Confirm Modals
    modal_sanity_title: "Quick Check Before Saving",
    sanity_intro: "Please verify the following numbers to avoid typos or scale errors — you may still save if the numbers are accurate:",
    btn_sanity_edit_existing: "Edit Existing Reading on Same Date",
    btn_sanity_back: "Go Back & Edit",
    btn_sanity_confirm: "Values Are Accurate — Save",
    modal_confirm_title: "Confirm Action",
    btn_confirm_ok: "Confirm",

    // Validation & Toasts
    err_name_req: "Please enter the child's name.",
    err_dob_req: "Please enter the date of birth.",
    err_dob_future: "Date of birth cannot be in the future.",
    err_ga_range: "Gestational age must be between 22 and 45 weeks.",
    err_father_range: "Father's height must be between 81 and 250 cm.",
    err_mother_range: "Mother's height must be between 81 and 250 cm.",
    toast_child_updated: "Child profile updated successfully.",
    toast_child_added: "Profile ({name}) saved successfully.",
    toast_qc_saved: "Saved profile ({name}) and your reading for ongoing tracking.",
    toast_child_deleted: "Deleted profile \"{name}\".",
    toast_meas_updated: "Reading updated successfully.",
    toast_meas_saved: "Reading saved successfully.",
    toast_meas_deleted: "Reading deleted.",
    toast_need_child: "Please select or create a child profile first.",
    toast_png_ready: "Chart PNG image ready.",
    toast_pdf_ready: "A4 PDF report ready for printing or saving.",
    toast_json_exported: "Backup JSON exported successfully.",
    toast_merge_done: "Smart Merge completed: +{children} child(ren), +{meas} reading(s).",
    toast_replace_done: "Replace All completed (safety snapshot saved).",
    toast_restored: "Previous data restored from safety snapshot.",
    toast_no_snapshot: "No recovery snapshot available.",
    confirm_del_child_title: "Delete Child Profile",
    confirm_del_child_msg: "Are you sure you want to delete \"{name}\" and all recorded measurements?",
    confirm_del_child_btn: "Yes, Delete Profile",
    confirm_del_meas_title: "Delete Reading",
    confirm_del_meas_msg: "Delete the reading recorded on ({date})?",
    confirm_del_meas_btn: "Delete Reading",
    confirm_replace_title: "Confirm Replace All",
    confirm_replace_msg: "All current local records will be replaced (an automatic safety snapshot is saved first so you can undo). Continue?",
    confirm_replace_btn: "Yes, Replace All",
    confirm_restore_title: "Restore Previous Snapshot",
    confirm_restore_msg: "Undo the last Replace All and restore your previous data?",
    confirm_restore_btn: "Restore Data",

    // Footer & PWA
    footer_credit: "Adam Growth • Created & Supervised by Dr. Ali Hegazy",
    btn_install_pwa: "⬇ Install",
    btn_install_pwa_title: "Install Adam Growth for 100% offline use",
    toast_pwa_installed: "Adam Growth installed — ready for 100% offline use.",
    offline_pill_label: "Offline Mode (Local Only)",
    sw_update_msg: "A new version of Adam Growth is ready.",
    btn_sw_reload: "Update Now",
  },
});

export function getLanguage() {
  return _currentLang;
}

export function isEnglish(lang = _currentLang) {
  return lang === "en";
}

export function setLanguage(lang) {
  _currentLang = lang === "en" ? "en" : "ar";
  if (typeof document !== "undefined") {
    document.documentElement.lang = _currentLang;
    document.documentElement.dir = _currentLang === "en" ? "ltr" : "rtl";
    document.title = t("app_title_doc");
  }
  return _currentLang;
}

export function t(key, params = {}, langOverride = null) {
  const lang = langOverride === "en" || langOverride === "ar" ? langOverride : _currentLang;
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.ar;
  let str = dict[key] ?? TRANSLATIONS.ar[key] ?? key;
  if (params && typeof params === "object") {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v ?? ""));
    }
  }
  return str;
}

export function applyStaticTranslations(root = document) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (key) el.setAttribute("placeholder", t(key));
  });
  root.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    if (key) el.setAttribute("title", t(key));
  });
  root.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria");
    if (key) el.setAttribute("aria-label", t(key));
  });
}

export function pickLangField(obj, baseField, langOverride = null) {
  if (!obj) return "";
  const lang = langOverride || _currentLang;
  if (lang === "en") return obj[`${baseField}_en`] || obj[`${baseField}_ar`] || "";
  return obj[`${baseField}_ar`] || obj[`${baseField}_en`] || "";
}
