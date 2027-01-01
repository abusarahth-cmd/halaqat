/**
 * ============================================================================
 * Katateeb Engine v2 — المحرك الشامل لبرنامج كتاتيب لإدارة حلقات التحفيظ (الإصدار 2)
 * - نقاط الحضور: حاضر (10) | متأخر (7) | مستأذن مع تسميع ودرجة > 0 (10) أو بدون تسميع/درجة 0 (2) | غائب (0)
 * - تقييم الحفظ اليومي = درجة من 10
 * - نقاط التحفيز = 5 نقاط لكل نقطة تميز
 * - التميز الشامل = الحضور + الحفظ + نقاط التحفيز
 * - شهادات PDF احترافية مع نصوص إسلامية تحفيزية عبر الواتساب (تختلف بين الحلقة وجميع الحلقات)
 * ============================================================================
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'katateeb_app_data_v1';
  const TERMS_KEY = 'katateeb_terms_accepted_v1';
  const SAVED_DESKTOP_PINS_KEY = 'katateeb_desktop_saved_pins_v1';
  const PRIMARY_BACKUP_KEY = 'katateeb_primary_device_backup_v1';
  const LAST_SEEN_VER_KEY = 'katateeb_last_seen_version_v1';
  const ATTENDANCE_POINTS_PRESENT = 10;
  const ATTENDANCE_POINTS_LATE = 7;
  const ATTENDANCE_POINTS_EXCUSED_HIGH = 10;
  const ATTENDANCE_POINTS_EXCUSED_MID = 2;
  const ATTENDANCE_POINTS_EXCUSED_ZERO = 0;
  const ATTENDANCE_POINTS_ABSENT = 0;
  const DEFAULT_MOTIVATION_POINTS = 5;

  const BUILTIN_CHANGELOGS = {
    '31.0.0': [
      'إخفاء حقل «رابط تطبيق الجوال (PWA)» الثابت من واجهة الإعدادات لتبسيط الواجهة مع إبقاء عمله التلقائي الداخلي كما هو دون أي تأثير على روابط المعلمين وأولياء الأمور.'
    ],
    '30.0.0': [
      'قصر صلاحية «نسخ كود ربط الجهاز الثاني» على الجهاز الأساسي فقط (وإخفاء الزر ومنعه بالكامل في الجهاز الإضافي).',
      'إضافة خيار «استعادة الجهاز الأساسي» في نافذة إعداد السحابة، وحفظ نسخة أمان تلقائية لحساب المشرف الأساسي على نفس الجهاز مع زر «العودة إلى حساب المشرف الأساسي المحفوظ» في شاشة الدخول عند فصل الجهاز الإضافي.'
    ],
    '29.0.0': [
      'إضافة إدارة «الأجهزة الإضافية المرتبطة بالمجمع» داخل الإعدادات في الجهاز الأساسي، مع عرض قائمة الأجهزة الإضافية التي تم ربطها عبر كود ربط الجهاز الثاني وإمكانية تسجيل خروج جهاز محدد أو تسجيل خروج جميع الأجهزة الإضافية عن بُعد فوراً.'
    ],
    '28.0.0': [
      'إصلاح جذري لمشكلة دخول المشرف العام من جهاز ثانٍ على السحابات المنشأة سابقاً بدون الحاجة لإعادة تشغيل أي كود SQL (توافق تلقائي مباشر عبر ktb_mobile_login).',
      'إضافة زر «نسخ كود ربط الجهاز الثاني» في الإعدادات لربط الجهاز الثاني بلصق كود واحد والرقم السري فقط دون الحاجة لإعادة كتابة رابط السحابة أو مفتاحها.'
    ],
    '27.0.0': [
      'تطوير زر «مسح جميع البيانات» ليفرّغ السجلات فعلياً من البرنامج ومن قاعدة بيانات السحابة (Supabase) مع الحفاظ الكامل 100% على جميع السنوات والمحفوظات في تبويب «الأرشيف».',
      'إضافة تبويب «شاشة التميز» تحت لوحة التحكم لعرض أول 30 طالباً حسب نقاط التميز الشامل بتصميم مخصص للشاشات الكبيرة داخل المسجد مع وضع ملء الشاشة والتحديث التلقائي المباشر.',
      'تمكين دخول برنامج المشرف العام على جهازين أو أكثر بنفس الوقت عبر إدخال «رمز المجمع والرقم السري» مع مزامنة ثنائية آمنة دون تعارض.',
      'إضافة تنبيه واضح في تعليمات إنشاء السحابة لحذف الزيادة /rest/v1 من نهاية الرابط عند اللصق، مع تنظيف الرابط تلقائياً داخل البرنامج.'
    ],
    '26.0.0': [
      'تحسين ذكي للمزامنة السحابية يخفض الضغط واستهلاك باقة السحابة بأكثر من 95% (إيقاف التحديث في الخلفية، وتحديث ذكي لولي الأمر كل 60 ثانية وفوراً عند الفتح والتنقل، والمعلم كل 18 ثانية مع رفع فوري عند كل حفظ، وضغط الشعار) ليعمل 300 ولي أمر و20 معلماً بثبات تام.',
      'إلزام كل مستخدم جديد بإنشاء وربط سحابته الخاصة المجانية على Supabase عبر نافذة إعداد إجبارية واضحة تضم شرحاً مفصلاً وقابلاً للطباعة لكيفية إنشاء الحساب والمشروع وأين يجد رابط السحابة (Project URL) ومفتاحها (Anon Public Key) وتنبيهاً مهماً عن حدود السحابة المجانية والأرشفة السنوية.'
    ],
    '25.0.0': [
      'إضافة تبويب مستقل «آلية الاستخدام» يشرح بشكل مفصل هيكلة الأدوار الأربعة، خطوات التأسيس، معادلة احتساب النقاط، بوابة الجوال وولي الأمر، الشهادات، السحابة الخاصة، والأرشيف السنوي مع إمكانية المعاينة والطباعة وحفظ الدليل PDF أو Word.'
    ],
    '24.0.0': [
      'جعل رقم الهوية الوطنية للطالب اختيارياً (غير إلزامي) مع بقاء التحقق من 10 أرقام في حال إدخاله، والإبقاء على إلزام رقم الجوال (10 أرقام).'
    ],
    '23.0.0': [
      'إلزام أن يكون رقم الجوال ورقم الهوية الوطنية مكوناً من 10 أرقام بالضبط (لا يزيد ولا يقل) عند الإدخال أو التعديل للطلاب والمعلمين ومشرفي الحلقات.',
      'إصلاح جذري لقراءة واستيراد ملفات إكسل (XLSX / XLS / CSV) في تبويب الطلاب والمعلمين ومشرفي الحلقات مع دعم عمود «الرقم» التلقائي وإعادة الصفر البادئ لأرقام الجوالات القادمة من إكسل.',
      'تحديث قالب واستيراد المعلمين ليكون (اسم المعلم، رقم الجوال، الحلقة المسندة) وقالب واستيراد مشرفي الحلقات ليكون (اسم المشرف، رقم الجوال) مع التوليد التلقائي للرقم السري.'
    ],
    '22.0.0': [
      'إضافة شرح واضح ومختصر داخل رسالة واتساب ولي الأمر لطريقة تثبيت تطبيق بوابة ولي الأمر على الشاشة الرئيسية لأجهزة الآيفون (Safari) وأجهزة الجالاكسي والأندرويد (Chrome) ليظهر كتطبيق مستقل.'
    ],
    '21.0.0': [
      'تطوير تبويب «الأرشيف» ليصبح مستودعاً سنوياً غير محدود يُحفظ في ملف مستقل على القرص الصلب (archives_vault.json) معزول تماماً عن السحابة وعن بيانات السنة الحالية.',
      'إضافة زر «استيراد نسخة سنة إلى الأرشيف» لاستيراد ملفات النسخ الاحتياطية للسنوات السابقة مباشرة داخل الأرشيف دون المساس ببيانات السنة الحالية أو السحابة، مع زر «تصدير ملف السنة (JSON)» لكل سنة مؤرشفة.',
      'إضافة زر «آلية عمل الأرشيف (الشرح المفصل)» داخل تبويب الأرشيف مع إمكانية طباعة الدليل أو حفظه PDF.'
    ],
    '20.0.0': [
      'إضافة زر «إعداد سحابة خاصة (الشرح المفصل + SQL)» في الإعدادات يعرض الخطوات التفصيلية لإنشاء سحابة Supabase مجانية وربطها بالبرنامج مع إمكانية طباعة الشرح أو حفظه PDF ونسخ كود SQL بضغطة زر.',
      'قفل وتعطيل خانة «رابط تطبيق الجوال (PWA)» في الإعدادات حتى لا يخطئ أي مستخدم ويحذفها أو يعدّلها.'
    ],
    '19.0.0': [
      'فتح البرنامج بالكامل للجميع بدون تفعيل، وحذف رقم الحساب البنكي، واستبدال شارة الفترة التجريبية بعبارة «لا تنسونا من دعائكم» مع تنظيم الهيدر بشكل احترافي.',
      'استبدال تبويب الاشتراك بتبويب «قواعد التميز» لتحديد مسميات ونقاط التميز لكل حلقات (مثل تميز 1 = 10 نقاط، تميز 2 = 20 نقطة...) وانعكاسها الفوري لدى المعلمين وفي حساب المجموع الكلي مع الحضور والحفظ.',
      'إضافة «تطبيق وبوابة ولي الأمر» برقم سري خاص ولون بنفسجي مميز يختلف عن المعلم والمشرف (للاطلاع فقط على الحضور والتأخر والغياب والاستئذان والحفظ ونقاط التميز لكل الأيام والمجموع الكلي)، مع دمج الأبناء الذين يشتركون في نفس رقم الجوال في تطبيق واحد تلقائياً.',
      'تطوير دعم «السحابة الخاصة المجانية» لكل حلقات من الإعدادات مع اختبار الاتصال الفوري ودليل خطوات إنشاء مشروع Supabase ونسخ كود التأسيس (SQL) بضغطة زر.',
      'إنشاء تبويب «الأرشيف» في حساب المشرف العام مع زر «حفظ في الأرشيف» في الهيدر لحفظ جميع التبويبات لفترة زمنية (من - إلى)، والاطلاع والطباعة دون تعديل، وإعادة البيانات للبرنامج دون تأثر البيانات السابقة أو اللاحقة للفترة.'
    ],
    '17.0.0': [
      'تحويل التاريخ في كامل البرنامج وتطبيق المعلم ومشرف الحلقات والتقارير والشهادات إلى التاريخ الهجري الديناميكي (تقويم أم القرى) مع اسم اليوم (مثل: الأربعاء 14 / 7 / 1448هـ) وإمكانية زيادة أو إنقاص الأيام عند دخول الشهر من الإعدادات.',
      'إضافة شريط التاريخ الهجري واليوم أسفل الحلقة والتاريخ في تطبيق المعلم ومشرف الحلقات، وإظهار اسم اليوم والتاريخ الهجري بجانب التواريخ في برنامج المشرف العام.',
      'تطوير تصدير واستعادة النسخة الاحتياطية لتشمل جميع تبويبات وبيانات البرنامج بالكامل مع المزامنة الفورية للسحابة عند الاستعادة.',
      'إضافة زر «مسح جميع البيانات» أعلى كل تبويب (للمشرف العام فقط) مع رسالة تأكيد أمان يمسح البيانات نهائياً من البرنامج ومن السحابة.'
    ],
    '16.0.0': [
      'إعادة تصميم وتنظيم تبويب «الاشتراك والتفعيل» بشكل احترافي متكامل، واستعادة بطاقة بيانات التحويل البنكي المعتمدة (مصرف الراجحي: رقم الحساب والآيبان الدولي مع أزرار النسخ الفوري وخطوات التفعيل السريع).'
    ],
    '15.0.0': [
      'تنظيم هيدر تطبيق مشرف الحلقات بشكل أنيق واحترافي: إزالة أسماء الحلقات المسندة من الهيدر وإبراز اسم المشرف بوضوح، وإزالة عبارة «برمجة أبو حمد» من تطبيق الجوال للمعلم والمشرف مع إبقائها في برنامج المشرف العام.'
    ],
    '14.0.0': [
      'تطوير التحديث السحابي الفوري في برنامج المشرف العام ليتحدث بسرعة فائقة وتلقائياً مثل برنامج مشرف الحلقات (جلب كامل بدون تأثر بفروق توقيت الجوالات + فك قفل التحديث عند اختيار القوائم + تحديث فوري عند تبديل التبويبات).',
      'تنظيم الهيدر في تطبيق المعلم ومشرف الحلقات بشكل احترافي وضبط الواجهة بالكامل لتلائم جميع مقاسات شاشات الجوال دون أي خروج أفقي.',
      'نقل توقيع «برمجة أبو حمد» إلى مكان شارة الفترة التجريبية في الهيدر العلوي بخط أنيق ومتناسق.',
      'تكبير الشعار المرفوع من الإعدادات في الهيدر العلوي وجعله أكثر وضوحاً ودقة على خلفية بيضاء مؤطرة بالذهبي.'
    ],
    '13.0.0': [
      'حل جذري نهائي للتحديث الفوري للبيانات في تطبيق مشرف الحلقات والمعلم بدون الحاجة للخروج من التطبيق (إضافة مهلة AbortController لمنع تعليق المزامنة + اعتماد اللقطة السحابية الموثوقة + تحديث فوري عند تبديل التبويبات).',
      'تصميم الهيدر العلوي بشكل احترافي موحّد بنفس لون خلفية القائمة الجانبية مع إبراز توقيع «برمجة أبو حمد» في مكان مميز وخط واضح.',
      'قفل تبويب «حضور المعلمين» على وضع الاطلاع فقط للمشرف العام حتى الضغط على «تفعيل التعديل»، مع عرض شريط تاريخ اليوم واليوم تلقائياً كل يوم وإمكانية تحديد فترة العرض (من - إلى) للجميع أو لمعلم محدد.'
    ],
    '12.0.0': [
      'إضافة تبويب مستقل «حضور المعلمين» للمشرف العام لمتابعة الحضور والتأخر والاستئذان والغياب، مع تحديد معلم محدد أو فترة (من - إلى) ومعاينة وطباعة السجل وإرسال شهادة شكر PDF عبر الواتساب.',
      'تعديل دقيق لنقاط الاستئذان: درجة حفظ أكثر من 5 من 10 تُحتسب (10 نقاط)، درجة حفظ من 1 إلى 5 تُحتسب (نقطتان 2)، ودرجة حفظ 0 من 10 تُحتسب (0 نقاط).',
      'تمكين المشرف العام عند فتح التعديل من تعديل حالة الطالب (حاضر/غائب/متأخر/مستأذن) ودرجة الحفظ مباشرة في الجداول وسجل الطالب التاريخي.',
      'تسجيل اسم البرنامج في الواتساب عند الربط ليظهر في قائمة الأجهزة المرتبطة.',
      'إصلاح التحديث التلقائي المباشر للبيانات والتحديثات الجديدة في تطبيق المعلم ومشرف الحلقات دون الحاجة للخروج من التطبيق وإعادة الدخول، مع تقييد مشرف الحلقات باليوم الحالي فقط.'
    ],
    '11.0.0': [
      'إصلاح جذري نهائي لعدم خروج الواتساب عند إغلاق البرنامج وإعادة فتحه: إغلاق نافذة الواتساب بلطف وحفظ ملفات الجلسة و IndexedDB و Cookies بالكامل على القرص قبل خروج التطبيق بدلاً من الإغلاق القسري السريع.',
      'قصر التعامل في حساب المعلم (ومشرف الحلقات) على اليوم الحالي فقط ومنع الرجوع للأيام السابقة أو القادمة (الرجوع للأيام السابقة متاح للمشرف العام فقط في الكمبيوتر والجوال).',
      'إضافة ميزة اختيار طالب محدد وتحديد فترة زمنية (من تاريخ — إلى تاريخ) داخل جميع التبويبات (الحضور، الحفظ، نقاط التحفيز، التميز الشامل) لعرض سجل الطالب الكامل بجميع تواريخه مع إمكانية طباعة التقرير مباشرة.'
    ],
    '10.0.0': [
      'تحديث نظام احتساب نقاط الحضور بدقة: الحضور (10 نقاط)، التأخر (7 نقاط)، الاستئذان في حال سمّع الطالب وأُعطي درجة أكبر من صفر (10 نقاط) وإذا لم يُسمّع أو درجته صفر (نقطتان 2)، والغياب (0 نقاط).'
    ],
    '9.0.0': [
      'إصلاح جذري نهائي لمشكلة خروج الواتساب بعد الربط: إنشاء جلسة تخزين نظيفة تماماً ومستقلة (persist:whatsapp_katateeb_session) خالية من أي بقايا قديمة، وإزالة أي اعتراض على الترويسات أو الصلاحيات، ومطابقة آلية الجلسة المستقرة في برنامج لجان مع حماية زر تحديث الرمز من إعادة التحميل أثناء الاتصال.'
    ],
    '8.0.0': [
      'إصلاح جذري نهائي لعدم تسجيل خروج الواتساب بعد الربط (توحيد User-Agent لتطبيق Electron و Service Workers وترويسات Client Hints وحفظ مفاتيح الجلسة دورياً ومنع تجميد مؤقتات الخلفية).',
      'عرض «اسم البرنامج» و«اسم الحلقات» و«اسم المشرف العام» المسجلين في الإعدادات مباشرة في أعلى القائمة الجانبية مكان عبارة كتاتيب.',
      'تفعيل المزامنة السحابية الفورية كل 3 ثوانٍ (رفع وجلب) للمعلم ومشرف الحلقات والمشرف العام بدون مقاطعة الكتابة أو النوافذ المفتوحة.',
      'ضبط التحديث التلقائي بحيث لا يُعيد تشغيل البرنامج أبداً إلا عند الضغط على زر «تحديث وإعادة التشغيل».',
      'إصلاح وتطوير تطبيق مشرف الحلقات بالكامل: لون أزرق ملكي مميز عن المعلم، تبويب «تحضير المعلمين» مع اسم المعلم والحلقة المسندة له وأزرار تحضير فعّالة ومزامنة فورية لأسماء المعلمين، وتبويب مستقل «حضور الطلاب»، مع إظهار رقم الإصدار في تطبيق المعلم والمشرف.'
    ],
    '7.0.0': [
      'إصلاح جذري لثبات ربط الواتساب (تحديث User-Agent حديث ونظيف ومنع فك الارتباط بعد دقائق).',
      'تسريع إرسال رسائل وشهادات الواتساب عبر فتح المحادثات داخل الصفحة مباشرة (In-SPA) ودعم أزرار الإرسال الحديثة والتحقق الفعلي من الإرسال.',
      'تحديث واجهة تطبيق المعلم ومشرف الحلقات لتعرض «اسم البرنامج — اسم الحلقة / الحلقات المشرف عليها» وأسفلها «اسم الحلقات المسجل في الإعدادات» تلقائياً.'
    ],
    '6.0.0': [
      'إصلاح جذري لمشكلة تجمد خانات الإدخال في نوافذ الإضافة اليدوية (استبدال النوافذ التقليدية بنوافذ آمنة ومنع تحديث الخلفية أثناء الكتابة).',
      'تفعيل وضع الاطلاع فقط للمشرف العام في تبويبات الحضور والحفظ ونقاط التحفيز، مع زر «تفعيل التعديل» في كل تبويب.',
      'إضافة معاينة فورية لأي رسالة واتساب أو شهادة PDF قبل الإرسال مع إمكانية تعديل نص الرسالة واختيار الصيغة.',
      'إصلاح توحيد عدّ أيام الغياب ومنع تسجيل درجة حفظ أو نقاط تميز للطالب الغائب في نفس اليوم.',
      'استبدال «بسم الله الرحمن الرحيم» بشعار الحلقة في جميع التقارير والشهادات، وتحديث مسميات «اسم البرنامج» و«اسم الحلقات».',
      'تطوير تطبيق المعلم ومشرف الحلقات: إظهار اسم البرنامج واسم الحلقة بالعنوان، واختيار نقطة التميز من قائمة منسدلة مع ظهور الصيغة المختارة بجانب اسم الطالب.'
    ],
    '5.0.0': [
      'إعادة بناء محرك التحديث التلقائي المباشر (التحميل الكامل الموثوق + نافذة تقدم التحديث الحية + التثبيت وإعادة التشغيل التلقائي فور اكتمال التحميل).',
      'معاينة طباعة احترافية وتقارير رسمية في جميع التبويبات مع خيارات الطباعة وحفظ PDF و Word.',
      'حفظ تلقائي لرمز المجمع والرقم السري للمعلمين ومشرفي الحلقات في الجوال والكمبيوتر للدخول بضغطة زر.',
      'تثبيت درجة الحفظ (من 10) والسورة والحضور والملاحظات يومياً في تطبيق المعلم مع زر «حفظ»، وضبط نقاط التميز بحد أقصى نقطة واحدة (+5) يومياً مع التعديل والحذف.'
    ],
    '4.0.0': [
      'تفعيل التحميل والتثبيت التلقائي المباشر للتحديثات الجديدة مع شريط تقدم حي، وإظهار رسالة «ما تم تحديثه» لمرة واحدة بعد التحديث.',
      'تطوير تطبيق المعلم على الجوال: تثبيت درجة الحفظ (من 10) والسورة والحضور والمراجعة والملاحظات يومياً مع زر «حفظ» لكل طالب وزر «حفظ الكل» وأزرار التنقل بين الأيام.',
      'تطوير نقاط التميز للمعلم: إمكانية الإضافة والتعديل والحذف مع منع إعطاء الطالب أكثر من نقطة تميز واحدة (+5) في اليوم الواحد.',
      'معاينة طباعة احترافية وتقارير رسمية في جميع التبويبات مع حفظ تلقائي لبيانات الدخول.'
    ],
    '3.0.0': [
      'إضافة زر «معاينة وطباعة تقرير احترافي» في جميع التبويبات.',
      'حفظ رمز المجمع والرقم السري تلقائياً للمعلمين ومشرفي الحلقات.'
    ]
  };

  let currentPrintPreview = {
    title: 'تقرير كتاتيب',
    fileBase: 'تقرير_كتاتيب',
    bodyHtml: '',
    landscape: false,
    isRawHtml: false,
    rawHtml: ''
  };

  let currentSession = {
    role: 'admin',          // 'admin' | 'supervisor' | 'teacher'
    userId: 'admin',
    userName: 'المشرف العام',
    allowedCircleIds: null  // null = جميع الحلقات
  };
  let selectedLoginRole = 'admin';
  let activeCirclesSubTab = 'circles';
  let activeAttendanceSubTab = 'students';
  let syncInProgress = false;
  let hasLocalStructuralChanges = false;
  let lastDesktopSyncAt = 0;
  let syncAutoTimer = null;
  let cancelCertSending = false;
  let pendingUiRefresh = false;
  let adminEditMode = { attendance: false, teachersAtt: false, hifz: false, points: false };
  let activeWaPreviewJob = null;
  let activeDialogResolver = null;

  // =========================================================================
  // 1. بنية البيانات والحفظ التلقائي
  // =========================================================================
  function randomHex(len) {
    const chars = 'abcdef0123456789';
    let out = '';
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function generateCenterCode() {
    return `KTB-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function defaultCriteria() {
    return [
      { id: 'c_discipline', name: 'الانضباط والحضور المبكر', points: 5, color: '#059669' },
      { id: 'c_tajweed', name: 'جودة التلاوة والأداء', points: 5, color: '#d97706' },
      { id: 'c_morals', name: 'الانضباط الأخلاقي والأدب', points: 5, color: '#0284c7' },
      { id: 'c_calm', name: 'الهدوء وقت الحلقة', points: 5, color: '#7c3aed' },
      { id: 'c_initiative', name: 'المبادرة والتميز', points: 5, color: '#0f766e' }
    ];
  }

  function createDefaultData() {
    return {
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      center: {
        centerCode: generateCenterCode(),
        syncSecret: randomHex(32),
        name: 'مجمع حلقات تحفيظ القرآن الكريم',
        organization: 'الجمعية الخيرية لتحفيظ القرآن الكريم',
        gender: 'boys',
        generalSupervisor: 'المشرف العام',
        hijriOffset: 0,
        clearedAt: {},
        pin: '2129',
        logo: '',
        mobileUrl: 'https://abusarahth-cmd.github.io/halaqat/',
        cloudUrl: '',
        cloudAnonKey: '',
        privateCloudConfirmed: false,
        isSecondaryDevice: false,
        secondaryLinkedAt: null,
        linkedDevices: [],
        revokedDevices: [],
        secondaryRevokeBefore: null,
        autoSync: true,
        lastSyncAt: null
      },
      supervisors: [],
      circles: [],
      teachers: [],
      students: [],
      pointCriteria: defaultCriteria(),
      guardianAccounts: {},
      archives: [],
      dailyLogs: [],
      teacherLogs: [],
      pointLogs: [],
      syncMeta: { lastServerPullAt: null, pendingCount: 0 }
    };
  }

  let appData = createDefaultData();

  function mergeDefaults(parsed) {
    const def = createDefaultData();
    const merged = Object.assign({}, def, parsed || {});
    merged.center = Object.assign({}, def.center, (parsed && parsed.center) || {});
    if (!merged.center.centerCode) merged.center.centerCode = generateCenterCode();
    if (!merged.center.syncSecret) merged.center.syncSecret = randomHex(32);
    if (!merged.center.pin) merged.center.pin = '2129';
    if (window.KatateebCloud && typeof window.KatateebCloud.isLegacySharedCloud === 'function' && window.KatateebCloud.isLegacySharedCloud(merged.center)) {
      merged.center.cloudUrl = '';
      merged.center.cloudAnonKey = '';
      merged.center.privateCloudConfirmed = false;
    }
    if (!Array.isArray(merged.supervisors)) merged.supervisors = [];
    if (!Array.isArray(merged.center.linkedDevices)) merged.center.linkedDevices = [];
    if (!Array.isArray(merged.center.revokedDevices)) merged.center.revokedDevices = [];
    if (!Array.isArray(merged.circles)) merged.circles = [];
    if (!Array.isArray(merged.teachers)) merged.teachers = [];
    if (!Array.isArray(merged.students)) merged.students = [];
    if (!Array.isArray(merged.pointCriteria) || merged.pointCriteria.length === 0) {
      merged.pointCriteria = defaultCriteria();
    } else {
      // ترقية معيار جودة الحفظ القديم إن كان 10 إلى 5 حسب معيار نقاط التميز الجديد (5 نقاط لكل نقطة تميز)
      if (!parsed || (parsed.schemaVersion || 1) < 2) {
        merged.pointCriteria.forEach((c) => {
          if (c.id === 'c_hifz' && Number(c.points) === 10) c.points = 5;
        });
      }
    }
    if (!Array.isArray(merged.dailyLogs)) merged.dailyLogs = [];
    merged.dailyLogs = deduplicateDailyLogs(merged.dailyLogs, merged.students);
    if (!Array.isArray(merged.teacherLogs)) merged.teacherLogs = [];
    if (!Array.isArray(merged.pointLogs)) merged.pointLogs = [];
    if (!merged.guardianAccounts || typeof merged.guardianAccounts !== 'object' || Array.isArray(merged.guardianAccounts)) {
      merged.guardianAccounts = {};
    }
    if (!Array.isArray(merged.archives)) merged.archives = [];
    merged.schemaVersion = 2;
    merged.syncMeta = Object.assign({}, def.syncMeta, (parsed && parsed.syncMeta) || {});
    return merged;
  }

  // توحيد وإزالة أي تكرار لسجلات الحضور لنفس الطالب ونفس اليوم (يضمن دقة عدّ الحضور والغياب 100%)
  function deduplicateDailyLogs(logs, studentsList) {
    const validStudents = Array.isArray(studentsList) && studentsList.length > 0
      ? new Set(studentsList.map((s) => s.id))
      : null;
    const byKey = new Map();
    (logs || []).forEach((log) => {
      if (!log || !log.studentId || !log.date) return;
      if (String(log.id || '').startsWith('TATT_') || String(log.hifzSurah || '').startsWith('TCH_ATT:')) return;
      if (validStudents && !validStudents.has(log.studentId)) return;
      const key = `${log.studentId}_${log.date}`;
      const normalized = Object.assign({}, log, { id: key });
      const prev = byKey.get(key);
      if (!prev) {
        byKey.set(key, normalized);
      } else {
        const pt = Date.parse(prev.updatedAt || 0) || 0;
        const nt = Date.parse(normalized.updatedAt || 0) || 0;
        if (nt >= pt) byKey.set(key, normalized);
      }
    });
    return Array.from(byKey.values());
  }

  function loadArchivesVaultFromDisk() {
    let diskArchives = [];
    try {
      if (typeof require === 'function') {
        const { ipcRenderer } = require('electron');
        const res = ipcRenderer.sendSync('get-archives-vault-sync');
        if (res && res.success && Array.isArray(res.data)) {
          diskArchives = res.data;
        }
      }
    } catch (e) {}

    // دمج وترحيل أي أرشيفات قديمة كانت داخل appData.archives مع ملف القرص المستقل بدون تكرار
    const mergedMap = new Map();
    diskArchives.forEach((a) => { if (a && a.id) mergedMap.set(a.id, a); });
    let migrated = false;
    (appData.archives || []).forEach((a) => {
      if (a && a.id && !mergedMap.has(a.id)) {
        mergedMap.set(a.id, a);
        migrated = true;
      }
    });
    appData.archives = Array.from(mergedMap.values()).sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
    if (migrated) saveArchivesVaultToDisk();
  }

  function saveArchivesVaultToDisk() {
    const list = Array.isArray(appData.archives) ? appData.archives : [];
    try {
      if (window.electronAPI && window.electronAPI.saveArchivesVault) {
        window.electronAPI.saveArchivesVault(list);
        return;
      }
    } catch (e) {}
    try {
      localStorage.setItem('katateeb_archives_vault_fallback_v1', JSON.stringify(list));
    } catch (e) {}
  }

  function writeActiveDataToLocalStorage() {
    // حفظ البيانات النشطة في localStorage بدون مصفوفة الأرشيف الضخمة حتى لا تمتلئ ذاكرة المتصفح أبداً مع تعدد السنوات
    const lightCopy = Object.assign({}, appData, { archives: [] });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lightCopy));
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        appData = mergeDefaults(JSON.parse(raw));
        loadArchivesVaultFromDisk();
        syncGuardianAccountsFromStudents(true);
        return;
      }
    } catch (e) {}

    try {
      if (typeof require === 'function') {
        const { ipcRenderer } = require('electron');
        const res = ipcRenderer.sendSync('get-backup-json-sync');
        if (res && res.success && res.data && res.data.center) {
          appData = mergeDefaults(res.data);
          loadArchivesVaultFromDisk();
          syncGuardianAccountsFromStudents(true);
          writeActiveDataToLocalStorage();
          return;
        }
      }
    } catch (e) {}

    appData = createDefaultData();
    loadArchivesVaultFromDisk();
    saveData(true);
  }

  function saveData(skipAutoSync) {
    appData.updatedAt = new Date().toISOString();
    if (!skipAutoSync) hasLocalStructuralChanges = true;
    try {
      writeActiveDataToLocalStorage();
    } catch (e) {
      showToast('تنبيه: اقتربت مساحة التخزين المحلي من الامتلاء.', 'warning');
    }
    try {
      if (window.electronAPI && window.electronAPI.saveBackupJson) {
        const activeCopy = Object.assign({}, appData, { archives: [] });
        window.electronAPI.saveBackupJson(activeCopy);
      }
    } catch (e) {}
    if (!skipAutoSync && appData.center.autoSync) {
      scheduleBackgroundSync();
    }
  }
  window.saveKatateebData = saveData;

  let bgSyncDebounce = null;
  function scheduleBackgroundSync() {
    if (bgSyncDebounce) clearTimeout(bgSyncDebounce);
    bgSyncDebounce = setTimeout(() => {
      if (navigator.onLine && window.KatateebCloud && window.KatateebCloud.getConfig(appData.center).configured) {
        triggerCloudSync(false);
      }
    }, 700);
  }

  // =========================================================================
  // 2. دوال مساعدة وحساب النقاط الشامل (الحضور + الحفظ + التحفيز)
  // =========================================================================
  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type || 'info'}`;
    const icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-times-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle';
    el.innerHTML = `<i class="fas ${icon}"></i><span>${escapeHtml(msg)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(10px)';
      el.style.transition = '0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }
  window.showToast = showToast;

  // نوافذ تأكيد وإدخال آمنة (تمنع تجمد خانات الإدخال في Electron على ويندوز نهائياً)
  function appConfirm(message, title) {
    return new Promise((resolve) => {
      activeDialogResolver = resolve;
      document.getElementById('app-dialog-title').textContent = title || 'تأكيد';
      document.getElementById('app-dialog-message').textContent = message || '';
      const inp = document.getElementById('app-dialog-input');
      inp.style.display = 'none';
      inp.value = '';
      document.getElementById('app-dialog-cancel').style.display = 'inline-flex';
      openModal('modal-app-dialog');
    });
  }

  function appPrompt(message, defaultVal, title) {
    return new Promise((resolve) => {
      activeDialogResolver = (ok) => {
        const val = document.getElementById('app-dialog-input').value;
        resolve(ok ? val : null);
      };
      document.getElementById('app-dialog-title').textContent = title || 'إدخال';
      document.getElementById('app-dialog-message').textContent = message || '';
      const inp = document.getElementById('app-dialog-input');
      inp.style.display = 'block';
      inp.value = defaultVal !== undefined ? String(defaultVal) : '';
      document.getElementById('app-dialog-cancel').style.display = 'inline-flex';
      openModal('modal-app-dialog');
      setTimeout(() => { inp.focus(); inp.select(); }, 60);
    });
  }

  window.resolveAppDialog = function (result) {
    closeModal('modal-app-dialog');
    const cb = activeDialogResolver;
    activeDialogResolver = null;
    if (typeof cb === 'function') cb(Boolean(result));
  };

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    try { window.focus(); } catch (e) {}
    // ضمان أن جميع حقول الإدخال داخل النافذة قابلة للكتابة ومفكوكة التركيز
    el.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), textarea, select').forEach((f) => {
      if (!f.hasAttribute('data-locked')) {
        f.disabled = false;
        f.readOnly = false;
      }
    });
    setTimeout(() => {
      const firstInput = el.querySelector('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([disabled]), textarea:not([disabled])');
      if (firstInput && firstInput.offsetParent !== null) {
        try { firstInput.focus(); } catch (e) {}
      }
    }, 55);
  }

  function closeModal(id) {
    if (id === 'modal-mandatory-cloud') {
      const cfg = window.KatateebCloud ? window.KatateebCloud.getConfig(appData.center) : { configured: false };
      if (!cfg.configured) return;
    }
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
    if (pendingUiRefresh && !document.querySelector('.modal-backdrop.open')) {
      pendingUiRefresh = false;
      refreshAllUI();
    }
  }
  window.openModal = openModal;
  window.closeModal = closeModal;

  function copyTextQuick(text, toastMsg) {
    const val = String(text || '');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(val).then(() => showToast(toastMsg || 'تم النسخ', 'success'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = val;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast(toastMsg || 'تم النسخ', 'success');
    }
  }
  window.copyTextQuick = copyTextQuick;

  function getXlsxLib() {
    if (typeof window !== 'undefined' && window.XLSX && typeof window.XLSX.read === 'function' && window.XLSX.utils) {
      return window.XLSX;
    }
    try {
      if (typeof require === 'function') {
        const lib = require('xlsx');
        if (lib && typeof lib.read === 'function') {
          if (typeof window !== 'undefined') window.XLSX = lib;
          return lib;
        }
      }
    } catch (e) {}
    return (typeof XLSX !== 'undefined' && XLSX && typeof XLSX.read === 'function') ? XLSX : null;
  }

  function downloadXlsxWorkbook(wb, filename) {
    const xls = getXlsxLib();
    if (!xls) return false;
    const arr = xls.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {} }, 1000);
    return true;
  }

  function toAsciiDigits(raw) {
    if (raw === null || raw === undefined) return '';
    const ar = '٠١٢٣٤٥٦٧٨٩', fa = '۰۱۲۳۴۵۶۷۸۹';
    const s = String(raw).trim();
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const ai = ar.indexOf(ch);
      if (ai >= 0) { out += String(ai); continue; }
      const fi = fa.indexOf(ch);
      if (fi >= 0) { out += String(fi); continue; }
      if (ch >= '0' && ch <= '9') out += ch;
    }
    return out;
  }

  window.enforceDigitsOnly = function (inputEl, maxLen) {
    if (!inputEl) return;
    let digits = toAsciiDigits(inputEl.value);
    if (maxLen && digits.length > maxLen) digits = digits.slice(0, maxLen);
    if (inputEl.value !== digits) inputEl.value = digits;
  };

  function isExact10Digits(val) {
    return /^\d{10}$/.test(String(val || ''));
  }

  function normalizeExcelPhone(raw) {
    let d = toAsciiDigits(raw);
    if (!d || /^0+$/.test(d)) return '';
    if (d.startsWith('00966') && d.length === 14) d = '0' + d.slice(5);
    else if (d.startsWith('966') && d.length === 12) d = '0' + d.slice(3);
    else if (d.length === 9 && d.startsWith('5')) d = '0' + d;
    return d;
  }

  function normalizeExcelNationalId(raw) {
    const d = toAsciiDigits(raw);
    if (!d || /^0+$/.test(d)) return '';
    return d;
  }

  function normalizeArabicHeader(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ');
  }

  function findExcelHeaderAndCols(rows, colDefs) {
    const maxScan = Math.min(rows.length, 10);
    let bestRowIdx = 0;
    let bestScore = -1;
    let bestMap = {};

    for (let rIdx = 0; rIdx < maxScan; rIdx++) {
      const row = Array.isArray(rows[rIdx]) ? rows[rIdx] : [];
      const normCells = row.map((c) => normalizeArabicHeader(c));
      const matched = {};
      const usedCols = new Set();
      let score = 0;

      colDefs.forEach((def) => {
        const kws = (def.keywords || []).map(normalizeArabicHeader);
        const idx = normCells.findIndex((cell, ci) => {
          if (!cell || usedCols.has(ci)) return false;
          if (def.excludeExact && def.excludeExact.map(normalizeArabicHeader).includes(cell)) return false;
          return kws.some((k) => cell.includes(k));
        });
        if (idx >= 0) {
          matched[def.key] = idx;
          usedCols.add(idx);
          score += def.required ? 3 : 1;
        }
      });

      if (score > bestScore) {
        bestScore = score;
        bestRowIdx = rIdx;
        bestMap = matched;
      }
    }

    // تطبيق البديل (fallback) فقط إذا لم يُعثر على العمود ولم يكن العمود البديل محجوزاً لعمود آخر أو لعمود التسلسل
    const headerRow = Array.isArray(rows[bestRowIdx]) ? rows[bestRowIdx].map(normalizeArabicHeader) : [];
    const firstIsSerial = headerRow.length > 0 && ['الرقم', 'رقم', 'م', '#', 'ت', 'التسلسل', 'no', 'id'].includes(headerRow[0]);
    const offset = firstIsSerial ? 1 : 0;
    const used = new Set(Object.values(bestMap));

    colDefs.forEach((def) => {
      if (bestMap[def.key] === undefined && def.fallback !== undefined && def.fallback !== null) {
        const fbIdx = def.fallback + offset;
        if (!used.has(fbIdx)) {
          bestMap[def.key] = fbIdx;
          used.add(fbIdx);
        }
      }
    });

    return { headerRowIdx: bestRowIdx, cols: bestMap };
  }

  function normalizeGuardianPhone(raw) {
    if (window.KatateebCloud && typeof window.KatateebCloud.normalizePhoneKey === 'function') {
      return window.KatateebCloud.normalizePhoneKey(raw);
    }
    if (!raw) return '';
    const ar = '٠١٢٣٤٥٦٧٨٩', fa = '۰۱۲۳۴۵۶۷۸۹';
    let s = String(raw).trim(), out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const ai = ar.indexOf(ch);
      if (ai >= 0) { out += String(ai); continue; }
      const fi = fa.indexOf(ch);
      if (fi >= 0) { out += String(fi); continue; }
      if (ch >= '0' && ch <= '9') out += ch;
    }
    if (out.startsWith('00')) out = out.slice(2);
    return out.length >= 9 ? out.slice(-9) : out;
  }

  function generateUniquePin() {
    const used = new Set([String(appData.center.pin || '2129')]);
    appData.teachers.forEach((t) => used.add(String(t.pin)));
    appData.supervisors.forEach((s) => used.add(String(s.pin)));
    Object.values(appData.guardianAccounts || {}).forEach((g) => { if (g && g.pin) used.add(String(g.pin)); });
    for (let i = 0; i < 400; i++) {
      const c = String(Math.floor(1000 + Math.random() * 9000));
      if (!used.has(c)) return c;
    }
    for (let i = 0; i < 400; i++) {
      const c = String(Math.floor(10000 + Math.random() * 89999));
      if (!used.has(c)) return c;
    }
    return String(Math.floor(100000 + Math.random() * 899999));
  }
  window.generateUniquePin = generateUniquePin;

  function ensureGuardianAccount(rawPhone) {
    const key = normalizeGuardianPhone(rawPhone);
    if (!key) return null;
    if (!appData.guardianAccounts || typeof appData.guardianAccounts !== 'object') appData.guardianAccounts = {};
    let acc = appData.guardianAccounts[key];
    if (!acc || !acc.pin) {
      acc = {
        phoneKey: key,
        phone: String(rawPhone || '').trim(),
        pin: generateUniquePin(),
        updatedAt: new Date().toISOString()
      };
      appData.guardianAccounts[key] = acc;
    } else if (rawPhone && !acc.phone) {
      acc.phone = String(rawPhone).trim();
    }
    return acc;
  }

  function syncGuardianAccountsFromStudents(silent) {
    let changed = false;
    (appData.students || []).forEach((st) => {
      if (!st || !st.guardianPhone) return;
      const key = normalizeGuardianPhone(st.guardianPhone);
      if (!key) return;
      if (!appData.guardianAccounts[key] || !appData.guardianAccounts[key].pin) {
        ensureGuardianAccount(st.guardianPhone);
        changed = true;
      }
    });
    if (changed && !silent) saveData(true);
  }

  function getGuardianStudentsByPhoneKey(phoneKey) {
    if (!phoneKey) return [];
    return (appData.students || []).filter((s) => normalizeGuardianPhone(s.guardianPhone) === phoneKey);
  }

  function getAccessibleCircles() {
    if (currentSession.allowedCircleIds === null) return appData.circles;
    const set = new Set(currentSession.allowedCircleIds);
    return appData.circles.filter((c) => set.has(c.id));
  }

  function getAccessibleStudents(circleFilter) {
    const allowedSet = new Set(getAccessibleCircles().map((c) => c.id));
    return appData.students.filter((s) => {
      if (currentSession.allowedCircleIds !== null && !allowedSet.has(s.circleId)) return false;
      if (circleFilter && circleFilter !== 'all') {
        if (circleFilter === 'unassigned') return !s.circleId;
        return s.circleId === circleFilter;
      }
      return true;
    });
  }

  function getAccessibleTeachers() {
    if (currentSession.allowedCircleIds === null) return appData.teachers;
    const allowedSet = new Set(currentSession.allowedCircleIds);
    return appData.teachers.filter((t) => {
      const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
      return cIds.some((id) => allowedSet.has(id));
    });
  }

  function getCircleById(id) {
    return appData.circles.find((c) => c.id === id) || null;
  }

  function getTeacherForCircle(circleId) {
    return appData.teachers.find((t) => Array.isArray(t.circleIds) ? t.circleIds.includes(circleId) : t.circleId === circleId) || null;
  }

  function calcDayAttendancePoints(log) {
    if (!log || !log.status) return 0;
    if (log.status === 'present') return ATTENDANCE_POINTS_PRESENT;
    if (log.status === 'late') return ATTENDANCE_POINTS_LATE;
    if (log.status === 'absent') return ATTENDANCE_POINTS_ABSENT;
    if (log.status === 'excused') {
      const sc = extractHifzScore(log);
      if (sc !== null && sc > 5) return ATTENDANCE_POINTS_EXCUSED_HIGH;
      if (sc !== null && sc >= 1 && sc <= 5) return ATTENDANCE_POINTS_EXCUSED_MID;
      return ATTENDANCE_POINTS_EXCUSED_ZERO;
    }
    return 0;
  }

  function getStudentAttendanceStats(studentId, fromDate, toDate) {
    let present = 0, absent = 0, late = 0, excused = 0, total = 0, attendancePoints = 0;
    const absentDates = [];
    const seenDates = new Set();
    for (let i = 0; i < appData.dailyLogs.length; i++) {
      const log = appData.dailyLogs[i];
      if (!log || log.studentId !== studentId || !log.date) continue;
      if (fromDate && log.date < fromDate) continue;
      if (toDate && log.date > toDate) continue;
      if (seenDates.has(log.date)) continue;
      seenDates.add(log.date);
      total++;
      if (log.status === 'present') present++;
      else if (log.status === 'absent') { absent++; absentDates.push(log.date); }
      else if (log.status === 'late') late++;
      else if (log.status === 'excused') excused++;
      attendancePoints += calcDayAttendancePoints(log);
    }
    const attendedDays = present + late;
    return {
      present,
      absent,
      absentDates,
      late,
      excused,
      total,
      attendedDays,
      attendancePoints
    };
  }

  function isStudentAbsentOnDate(studentId, date) {
    const log = appData.dailyLogs.find((l) => l.studentId === studentId && l.date === date);
    return Boolean(log && log.status === 'absent');
  }

  function getTeacherAttendanceStats(teacherId, fromDate, toDate) {
    let present = 0, absent = 0, late = 0, excused = 0;
    const seenDates = new Set();
    for (let i = 0; i < appData.teacherLogs.length; i++) {
      const log = appData.teacherLogs[i];
      if (!log || log.teacherId !== teacherId || !log.date) continue;
      if (fromDate && log.date < fromDate) continue;
      if (toDate && log.date > toDate) continue;
      if (seenDates.has(log.date)) continue;
      seenDates.add(log.date);
      if (log.status === 'present') present++;
      else if (log.status === 'absent') absent++;
      else if (log.status === 'late') late++;
      else if (log.status === 'excused') excused++;
    }
    return { present, absent, late, excused, attendedDays: present + late };
  }

  function getStudentHifzStats(studentId, fromDate, toDate) {
    let totalScore = 0, scoredDays = 0;
    for (let i = 0; i < appData.dailyLogs.length; i++) {
      const log = appData.dailyLogs[i];
      if (log.studentId !== studentId) continue;
      if (fromDate && log.date < fromDate) continue;
      if (toDate && log.date > toDate) continue;
      const sc = extractHifzScore(log);
      if (sc !== null) {
        totalScore += sc;
        scoredDays++;
      }
    }
    return {
      totalScore,
      scoredDays,
      avgScore: scoredDays > 0 ? Math.round((totalScore / scoredDays) * 10) / 10 : 0
    };
  }

  function extractHifzScore(log) {
    if (!log) return null;
    if (log.hifzScore !== undefined && log.hifzScore !== null && log.hifzScore !== '') {
      const n = Number(log.hifzScore);
      if (!isNaN(n)) return Math.max(0, Math.min(10, n));
    }
    if (typeof log.hifzGrade === 'string') {
      const m = log.hifzGrade.match(/^(\d+(?:\.\d+)?)\s*\/\s*10/);
      if (m) {
        const n = Number(m[1]);
        if (!isNaN(n)) return Math.max(0, Math.min(10, n));
      }
    }
    if (typeof log.reviewGrade === 'string' && log.reviewGrade.startsWith('SCORE:')) {
      const n = Number(log.reviewGrade.slice(6));
      if (!isNaN(n)) return Math.max(0, Math.min(10, n));
    }
    return null;
  }

  function getActivePointLogs() {
    const all = appData.pointLogs || [];
    const revoked = new Set();
    all.forEach((p) => {
      if (p && typeof p.note === 'string' && p.note.startsWith('REV:')) {
        revoked.add(p.note.slice(4));
      }
    });
    return all.filter((p) => {
      if (!p || !p.id) return false;
      if (typeof p.note === 'string' && p.note.startsWith('REV:')) return false;
      if (revoked.has(p.id)) return false;
      return true;
    });
  }

  function getStudentMotivationPoints(studentId, fromDate, toDate) {
    const active = getActivePointLogs();
    let sum = 0;
    for (let i = 0; i < active.length; i++) {
      const p = active[i];
      if (p.studentId !== studentId) continue;
      if (fromDate && p.date && p.date < fromDate) continue;
      if (toDate && p.date && p.date > toDate) continue;
      sum += Number(p.points) || 0;
    }
    return sum;
  }

  function getStudentExcellence(studentId, fromDate, toDate) {
    const att = getStudentAttendanceStats(studentId, fromDate, toDate);
    const hifz = getStudentHifzStats(studentId, fromDate, toDate);
    const motivation = getStudentMotivationPoints(studentId, fromDate, toDate);
    const grandTotal = att.attendancePoints + hifz.totalScore + motivation;
    return {
      attendancePoints: att.attendancePoints,
      attendedDays: att.attendedDays,
      absentDays: att.absent,
      hifzPoints: hifz.totalScore,
      hifzAvg: hifz.avgScore,
      hifzDays: hifz.scoredDays,
      motivationPoints: motivation,
      grandTotal
    };
  }

  window.toggleRowSelection = function (selector, checked) {
    document.querySelectorAll(selector).forEach((cb) => { cb.checked = checked; });
    updateSelectedStudentsCount();
  };

  // =========================================================================
  // 3. شاشة الاتفاقية والدخول والصلاحيات
  // =========================================================================
  function getSavedDesktopPins() {
    try { return JSON.parse(localStorage.getItem(SAVED_DESKTOP_PINS_KEY) || '{}') || {}; } catch (e) { return {}; }
  }

  function applySavedDesktopPinForRole(role) {
    const pins = getSavedDesktopPins();
    const inp = document.getElementById('unlock-pin-input');
    const clearBtn = document.getElementById('btn-clear-saved-pin');
    const saved = pins[role] || '';
    if (inp) inp.value = saved;
    if (clearBtn) clearBtn.style.display = saved ? 'inline-block' : 'none';
  }

  window.clearSavedDesktopPin = function () {
    const pins = getSavedDesktopPins();
    delete pins[selectedLoginRole];
    localStorage.setItem(SAVED_DESKTOP_PINS_KEY, JSON.stringify(pins));
    const inp = document.getElementById('unlock-pin-input');
    if (inp) { inp.value = ''; inp.focus(); }
    const clearBtn = document.getElementById('btn-clear-saved-pin');
    if (clearBtn) clearBtn.style.display = 'none';
    showToast('تم مسح الرقم السري المحفوظ لهذه الصفة', 'info');
  };

  function initTermsAndLock() {
    const accepted = localStorage.getItem(TERMS_KEY) === 'true';
    const termsEl = document.getElementById('terms-screen');
    const lockEl = document.getElementById('lock-screen');
    if (accepted && termsEl) termsEl.classList.add('hidden');
    if (lockEl) {
      lockEl.classList.remove('hidden');
      const sub = document.getElementById('lock-center-subtitle');
      if (sub && appData.center.name) sub.textContent = appData.center.name;
      applySavedDesktopPinForRole(selectedLoginRole);
    }
  }

  window.acceptTermsAndProceed = function () {
    localStorage.setItem(TERMS_KEY, 'true');
    const termsEl = document.getElementById('terms-screen');
    if (termsEl) termsEl.classList.add('hidden');
    const inp = document.getElementById('unlock-pin-input');
    if (inp) inp.focus();
  };

  window.selectLoginRole = function (role) {
    selectedLoginRole = role;
    ['admin', 'supervisor', 'teacher'].forEach((r) => {
      const btn = document.getElementById(`role-btn-${r}`);
      if (btn) btn.classList.toggle('active', r === role);
    });
    const hint = document.getElementById('login-role-hint');
    if (hint) {
      if (role === 'admin') hint.textContent = 'أدخل الرقم السري للمشرف العام (الافتراضي لأول مرة: 2129)';
      else if (role === 'supervisor') hint.textContent = 'أدخل رمز الدخول الخاص بمشرف الحلقات (تحضير المعلمين ومتابعة حضور الطلاب)';
      else hint.textContent = 'أدخل الرقم السري الخاص بالمعلم لفتح حلقته وطلابه فقط';
    }
    const err = document.getElementById('lock-error');
    if (err) err.style.display = 'none';
    applySavedDesktopPinForRole(role);
    const inp = document.getElementById('unlock-pin-input');
    if (inp) inp.focus();
  };

  window.unlockApp = function () {
    const inp = document.getElementById('unlock-pin-input');
    const err = document.getElementById('lock-error');
    const entered = String((inp && inp.value) || '').trim();
    if (!entered) {
      if (err) { err.textContent = 'يرجى إدخال الرقم السري'; err.style.display = 'block'; }
      return;
    }

    if (selectedLoginRole === 'admin') {
      if (entered !== String(appData.center.pin || '2129')) {
        if (err) { err.textContent = 'الرقم السري للمشرف العام غير صحيح!'; err.style.display = 'block'; }
        return;
      }
      currentSession = {
        role: 'admin',
        userId: 'admin',
        userName: appData.center.generalSupervisor || 'المشرف العام',
        allowedCircleIds: null
      };
    } else if (selectedLoginRole === 'supervisor') {
      const sup = appData.supervisors.find((s) => String(s.pin).trim() === entered);
      if (!sup) {
        if (err) { err.textContent = 'رمز الدخول لمشرف الحلقات غير صحيح!'; err.style.display = 'block'; }
        return;
      }
      currentSession = {
        role: 'supervisor',
        userId: sup.id,
        userName: `المشرف: ${sup.name}`,
        allowedCircleIds: (Array.isArray(sup.circleIds) && sup.circleIds.length > 0) ? sup.circleIds : null
      };
    } else {
      const tch = appData.teachers.find((t) => String(t.pin).trim() === entered);
      if (!tch) {
        if (err) { err.textContent = 'الرقم السري للمعلم غير صحيح!'; err.style.display = 'block'; }
        return;
      }
      const cIds = Array.isArray(tch.circleIds) ? tch.circleIds : (tch.circleId ? [tch.circleId] : []);
      currentSession = {
        role: 'teacher',
        userId: tch.id,
        userName: `المعلم: ${tch.name}`,
        allowedCircleIds: cIds
      };
    }

    if (err) err.style.display = 'none';
    const remCb = document.getElementById('remember-desktop-pin-cb');
    const pins = getSavedDesktopPins();
    if (!remCb || remCb.checked) {
      pins[selectedLoginRole] = entered;
    } else {
      delete pins[selectedLoginRole];
    }
    localStorage.setItem(SAVED_DESKTOP_PINS_KEY, JSON.stringify(pins));

    if (inp) inp.value = '';
    const lockEl = document.getElementById('lock-screen');
    if (lockEl) lockEl.classList.add('hidden');

    applyRoleVisibility();
    refreshAllUI();
    setTimeout(() => checkAndShowWhatsNewModal(), 450);

    if (currentSession.role === 'supervisor') {
      switchTab('attendance');
      switchAttendanceSubTab('teachers');
    } else if (currentSession.role === 'teacher') {
      switchTab('attendance');
      switchAttendanceSubTab('students');
    } else {
      switchTab('dashboard');
    }

    if (window.LicenseGuard && typeof window.LicenseGuard.evaluate === 'function') {
      const st = window.LicenseGuard.evaluate();
      if (st && st.isLocked) window.LicenseGuard.openActivationModal(false);
    }

    // إلزام إعداد السحابة الخاصة المجانية لكل مستخدم لم يربط سحابته الخاصة بعد
    checkMandatoryPrivateCloudSetup();

    showToast(`أهلاً بك ${currentSession.userName}`, 'success');
  };

  window.lockApp = function () {
    const lockEl = document.getElementById('lock-screen');
    if (lockEl) lockEl.classList.remove('hidden');
    applySavedDesktopPinForRole(selectedLoginRole);
    updateRestorePrimaryLockButton();
    const inp = document.getElementById('unlock-pin-input');
    if (inp) inp.focus();
  };

  window.exitApp = async function () {
    if (await appConfirm('هل ترغب في إغلاق برنامج كتاتيب؟ (جميع بياناتك محفوظة تلقائياً)', 'إغلاق البرنامج')) {
      saveData(true);
      if (window.electronAPI && window.electronAPI.quitApp) window.electronAPI.quitApp();
      else window.close();
    }
  };

  window.toggleAdminEditMode = function (tabKey) {
    if (currentSession.role !== 'admin') return;
    adminEditMode[tabKey] = !adminEditMode[tabKey];
    updateAdminEditButtons();
    if (tabKey === 'attendance') renderAttendanceTab();
    else if (tabKey === 'teachersAtt') renderTeachersAttendanceTab();
    else if (tabKey === 'hifz') renderHifzTab();
    else if (tabKey === 'points') renderPointsTab();
    showToast(adminEditMode[tabKey] ? 'تم تفعيل إمكانية التعديل في هذا التبويب' : 'تم قفل التعديل والعودة لوضع الاطلاع فقط', 'info');
  };

  function updateAdminEditButtons() {
    const isAdmin = currentSession.role === 'admin';
    ['attendance', 'teachersAtt', 'hifz', 'points'].forEach((k) => {
      const btn = document.getElementById(`btn-toggle-edit-${k}`);
      if (!btn) return;
      btn.style.display = isAdmin ? 'inline-flex' : 'none';
      if (adminEditMode[k]) {
        btn.className = 'btn btn-sm btn-success';
        btn.innerHTML = '<i class="fas fa-unlock"></i> التعديل مفعّل (اضغط للقفل)';
      } else {
        btn.className = 'btn btn-sm btn-warning';
        btn.innerHTML = '<i class="fas fa-lock"></i> وضع الاطلاع (تفعيل التعديل)';
      }
    });
  }

  function applyDesktopDateRestrictions() {
    const isAdmin = currentSession.role === 'admin';
    const today = todayStr();
    ['att-date-input', 'hifz-date-input', 'tatt-date-input'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (!isAdmin) {
        el.value = today;
        el.min = today;
        el.max = today;
        el.disabled = true;
        el.title = 'التسجيل متاح في اليوم الحالي فقط — الرجوع للأيام السابقة للمشرف العام فقط';
      } else {
        el.removeAttribute('min');
        el.removeAttribute('max');
        el.disabled = false;
        el.title = '';
        if (!el.value) el.value = today;
      }
    });
  }

  function formatArabicWeekday(dateStr) {
    if (!dateStr) return '---';
    const d = new Date(`${dateStr}T12:00:00`);
    if (isNaN(d.getTime())) return '---';
    const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    return days[d.getDay()] || '---';
  }

  // التاريخ الهجري الديناميكي (أم القرى) مع دعم تعديل الشهر (hijriOffset: -2..+2) واسم اليوم
  function formatHijriDate(isoDateStr, includeWeekday) {
    if (!isoDateStr) return '---';
    const d = new Date(`${isoDateStr}T12:00:00`);
    if (isNaN(d.getTime())) return isoDateStr;
    const offset = Number((appData && appData.center && appData.center.hijriOffset) || 0) || 0;
    const shifted = new Date(d.getTime() + offset * 86400000);
    const weekday = formatArabicWeekday(isoDateStr);
    let hStr = isoDateStr;
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        day: 'numeric', month: 'numeric', year: 'numeric'
      }).formatToParts(shifted);
      const get = (t) => (parts.find((p) => p.type === t) || {}).value;
      const hd = get('day'), hm = get('month'), hy = get('year');
      if (hd && hm && hy) hStr = `${hd} / ${hm} / ${hy}هـ`;
    } catch (e) {}
    return includeWeekday !== false ? `${weekday} ${hStr}` : hStr;
  }

  window.updateHijriOffsetLive = function (val) {
    appData.center.hijriOffset = Math.max(-2, Math.min(2, parseInt(val, 10) || 0));
    saveData();
    applyThemeAndHeader();
    refreshAllUI();
    showToast(`تم ضبط التاريخ الهجري: ${formatHijriDate(todayStr(), true)}`, 'success');
  };

  function populateTabStudentFilter(selectId, studentsList) {
    const sel = document.getElementById(selectId);
    if (!sel) return 'all';
    const prev = sel.value || 'all';
    let html = '<option value="all">جميع الطلاب</option>';
    (studentsList || []).forEach((s) => {
      html += `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`;
    });
    sel.innerHTML = html;
    if (prev !== 'all' && Array.from(sel.options).some((o) => o.value === prev)) {
      sel.value = prev;
      return prev;
    }
    sel.value = 'all';
    return 'all';
  }

  window.clearTabHistoryFilter = function (prefix) {
    const sEl = document.getElementById(prefix === 'tatt' ? 'tatt-teacher-filter' : `${prefix}-student-filter`);
    const fEl = document.getElementById(`${prefix}-from-date`);
    const tEl = document.getElementById(`${prefix}-to-date`);
    if (sEl) sEl.value = 'all';
    if (fEl) fEl.value = '';
    if (tEl) tEl.value = '';
    if (prefix === 'att') renderAttendanceTab();
    else if (prefix === 'tatt') renderTeachersAttendanceTab();
    else if (prefix === 'hifz') renderHifzTab();
    else if (prefix === 'pts') renderPointsTab();
    else if (prefix === 'exc') renderExcellenceTab();
  };

  function getPeriodLabel(fromDate, toDate) {
    if (fromDate && toDate) return `الفترة: من ${formatHijriDate(fromDate, false)} إلى ${formatHijriDate(toDate, false)}`;
    if (fromDate) return `الفترة: من ${formatHijriDate(fromDate, false)} حتى اليوم`;
    if (toDate) return `الفترة: حتى ${formatHijriDate(toDate, false)}`;
    return 'الفترة: جميع التواريخ المسجلة';
  }

  function buildStudentHistoryHtml(tabType, studentId, fromDate, toDate, forPrint) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return { html: '', title: 'سجل الطالب' };
    const cir = getCircleById(st.circleId);
    const circleName = cir ? cir.name : 'غير مسند';
    const periodText = getPeriodLabel(fromDate, toDate);
    const prefixMap = { attendance: 'att', hifz: 'hifz', points: 'pts', excellence: 'exc' };
    const prefix = prefixMap[tabType] || 'att';

    const daily = appData.dailyLogs
      .filter((l) => l && l.studentId === st.id && (!fromDate || l.date >= fromDate) && (!toDate || l.date <= toDate))
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const ptsLogs = getActivePointLogs()
      .filter((p) => p && p.studentId === st.id && (!fromDate || (p.date && p.date >= fromDate)) && (!toDate || (p.date && p.date <= toDate)))
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const headerActions = forPrint ? '' : `
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-primary" onclick="openTabPrintPreview('${tabType === 'attendance' ? 'attendance_students' : tabType}')"><i class="fas fa-print"></i> معاينة وطباعة سجل الطالب</button>
        <button type="button" class="btn btn-sm btn-outline" onclick="clearTabHistoryFilter('${prefix}')"><i class="fas fa-arrow-right"></i> العودة لجميع الطلاب</button>
      </div>
    `;

    if (tabType === 'attendance') {
      const stats = getStudentAttendanceStats(st.id, fromDate, toDate);
      const canEditAttHist = !forPrint && currentSession.role === 'admin' && adminEditMode.attendance;
      const rowsHtml = daily.length === 0
        ? '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1.2rem;">لا توجد سجلات حضور لهذا الطالب في الفترة المحددة.</td></tr>'
        : daily.map((l, i) => {
            const sc = l.status === 'absent' ? null : extractHifzScore(l);
            const dayPts = calcDayAttendancePoints(l);
            let stCell = forPrint
              ? (l.status === 'present' ? 'حاضر' : l.status === 'absent' ? 'غائب' : l.status === 'late' ? 'متأخر' : l.status === 'excused' ? 'مستأذن' : '---')
              : translateStatus(l.status);
            let scoreCell = sc !== null ? `${sc} / 10` : 'لم يُسمّع';

            if (canEditAttHist) {
              stCell = `
                <div class="att-btn-group">
                  <button type="button" class="att-btn present ${l.status === 'present' ? 'active' : ''}" onclick="setStudentAttendance('${st.id}','${l.date}','present')">حاضر</button>
                  <button type="button" class="att-btn absent ${l.status === 'absent' ? 'active' : ''}" onclick="setStudentAttendance('${st.id}','${l.date}','absent')">غائب</button>
                  <button type="button" class="att-btn late ${l.status === 'late' ? 'active' : ''}" onclick="setStudentAttendance('${st.id}','${l.date}','late')">متأخر</button>
                  <button type="button" class="att-btn excused ${l.status === 'excused' ? 'active' : ''}" onclick="setStudentAttendance('${st.id}','${l.date}','excused')">مستأذن</button>
                </div>
              `;
              if (l.status !== 'absent') {
                let scOpts = '<option value="">-- لم يُسمّع --</option>';
                for (let k = 10; k >= 0; k--) scOpts += `<option value="${k}" ${sc === k ? 'selected' : ''}>${k} / 10</option>`;
                scoreCell = `<select class="form-control" style="padding:0.25rem 0.4rem;font-size:0.8rem;font-weight:800;" onchange="adminEditStudentHistoryScore('${st.id}','${l.date}',this.value)">${scOpts}</select>`;
              } else {
                scoreCell = '<span style="color:#dc2626;font-size:0.78rem;font-weight:700;">غائب</span>';
              }
            }
            return `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${escapeHtml(formatHijriDate(l.date, false))}</strong></td>
                <td>${formatArabicWeekday(l.date)}</td>
                <td>${stCell}</td>
                <td>${scoreCell}</td>
                <td class="gold-cell"><strong>+${dayPts} نقطة</strong></td>
                <td>${escapeHtml(l.recordedBy || '---')}</td>
                <td>${escapeHtml(l.notes || '---')}</td>
              </tr>
            `;
          }).join('');

      const body = `
        ${forPrint ? `
          <div class="kpi-strip">
            <div class="kpi-box"><span>الطالب</span><strong>${escapeHtml(st.name)}</strong></div>
            <div class="kpi-box"><span>الحلقة</span><strong>${escapeHtml(circleName)}</strong></div>
            <div class="kpi-box"><span>حاضر</span><strong>${stats.present}</strong></div>
            <div class="kpi-box"><span>متأخر</span><strong>${stats.late}</strong></div>
            <div class="kpi-box"><span>مستأذن</span><strong>${stats.excused}</strong></div>
            <div class="kpi-box"><span>غائب</span><strong>${stats.absent}</strong></div>
            <div class="kpi-box"><span>نقاط الحضور</span><strong>${stats.attendancePoints}</strong></div>
          </div>
          <p style="font-size:12px;font-weight:700;color:#475569;margin-bottom:8px;">${escapeHtml(periodText)}</p>
        ` : `
          <div class="student-history-card">
            <div class="student-history-head">
              <div>
                <h3 style="color:var(--secondary);font-size:1.05rem;font-weight:900;"><i class="fas fa-calendar-check" style="color:var(--primary);"></i> سجل الحضور الكامل للطالب: ${escapeHtml(st.name)}</h3>
                <div style="font-size:0.82rem;color:var(--text-muted);font-weight:700;margin-top:2px;">الحلقة: ${escapeHtml(circleName)} • ${escapeHtml(periodText)}</div>
              </div>
              ${headerActions}
            </div>
            <div style="display:flex;gap:0.55rem;flex-wrap:wrap;margin-bottom:0.85rem;">
              <span class="badge badge-success">حاضر: ${stats.present} يوم</span>
              <span class="badge badge-warning">متأخر: ${stats.late} يوم</span>
              <span class="badge badge-info">مستأذن: ${stats.excused} يوم</span>
              <span class="badge badge-danger">غائب: ${stats.absent} يوم</span>
              <span class="badge badge-gold">إجمالي نقاط الحضور: ${stats.attendancePoints} نقطة</span>
            </div>
        `}
        <div class="table-responsive">
          <table>
            <thead><tr><th>#</th><th>التاريخ</th><th>اليوم</th><th>الحالة</th><th>التسميع</th><th>نقاط الحضور</th><th>بواسطة</th><th>ملاحظات</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        ${forPrint ? '' : '</div>'}
      `;
      return { html: body, title: `سجل الحضور التفصيلي — ${st.name}` };
    }

    if (tabType === 'hifz') {
      const hStats = getStudentHifzStats(st.id, fromDate, toDate);
      const maxScore = daily.reduce((mx, l) => { const s = l.status === 'absent' ? null : extractHifzScore(l); return (s !== null && s > mx) ? s : mx; }, 0);
      const canEditHifzHist = !forPrint && currentSession.role === 'admin' && adminEditMode.hifz;
      const rowsHtml = daily.length === 0
        ? '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:1.2rem;">لا توجد سجلات حفظ لهذا الطالب في الفترة المحددة.</td></tr>'
        : daily.map((l, i) => {
            const isAbs = l.status === 'absent';
            const sc = isAbs ? null : extractHifzScore(l);
            let stCell = forPrint
              ? (l.status === 'present' ? 'حاضر' : l.status === 'absent' ? 'غائب' : l.status === 'late' ? 'متأخر' : l.status === 'excused' ? 'مستأذن' : '---')
              : translateStatus(l.status);
            let surahCell = isAbs ? '---' : escapeHtml(l.hifzSurah || '---');
            let scoreCell = `<strong>${sc !== null ? `${sc} / 10` : '---'}</strong>`;
            let revCell = isAbs ? '---' : escapeHtml(l.reviewText || '---');

            if (canEditHifzHist) {
              stCell = `
                <select class="form-control" style="padding:0.25rem 0.35rem;font-size:0.78rem;font-weight:800;" onchange="adminEditStudentHistoryStatus('${st.id}','${l.date}',this.value)">
                  <option value="present" ${l.status === 'present' ? 'selected' : ''}>حاضر</option>
                  <option value="late" ${l.status === 'late' ? 'selected' : ''}>متأخر</option>
                  <option value="excused" ${l.status === 'excused' ? 'selected' : ''}>مستأذن</option>
                  <option value="absent" ${l.status === 'absent' ? 'selected' : ''}>غائب</option>
                </select>
              `;
              if (!isAbs) {
                surahCell = `<input type="text" class="form-control" style="padding:0.25rem 0.4rem;font-size:0.8rem;" value="${escapeHtml(l.hifzSurah || '')}" onchange="updateHifzField('${st.id}','${l.date}','hifzSurah',this.value)">`;
                let scOpts = '<option value="">-- الدرجة --</option>';
                for (let k = 10; k >= 0; k--) scOpts += `<option value="${k}" ${sc === k ? 'selected' : ''}>${k} / 10</option>`;
                scoreCell = `<select class="form-control" style="padding:0.25rem 0.35rem;font-size:0.8rem;font-weight:800;" onchange="updateHifzScore('${st.id}','${l.date}',this.value)">${scOpts}</select>`;
                revCell = `<input type="text" class="form-control" style="padding:0.25rem 0.4rem;font-size:0.8rem;" value="${escapeHtml(l.reviewText || '')}" onchange="updateHifzField('${st.id}','${l.date}','reviewText',this.value)">`;
              }
            }
            return `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${escapeHtml(formatHijriDate(l.date, false))}</strong></td>
                <td>${formatArabicWeekday(l.date)}</td>
                <td>${stCell}</td>
                <td>${surahCell}</td>
                <td class="gold-cell">${scoreCell}</td>
                <td>${revCell}</td>
                <td>${escapeHtml(l.notes || '---')}</td>
                <td>${escapeHtml(l.recordedBy || '---')}</td>
              </tr>
            `;
          }).join('');

      const body = `
        ${forPrint ? `
          <div class="kpi-strip">
            <div class="kpi-box"><span>الطالب</span><strong>${escapeHtml(st.name)}</strong></div>
            <div class="kpi-box"><span>الحلقة</span><strong>${escapeHtml(circleName)}</strong></div>
            <div class="kpi-box"><span>أيام التسميع</span><strong>${hStats.scoredDays}</strong></div>
            <div class="kpi-box"><span>مجموع الدرجات</span><strong>${hStats.totalScore}</strong></div>
            <div class="kpi-box"><span>المتوسط</span><strong>${hStats.avgScore}/10</strong></div>
          </div>
          <p style="font-size:12px;font-weight:700;color:#475569;margin-bottom:8px;">${escapeHtml(periodText)}</p>
        ` : `
          <div class="student-history-card">
            <div class="student-history-head">
              <div>
                <h3 style="color:var(--secondary);font-size:1.05rem;font-weight:900;"><i class="fas fa-quran" style="color:var(--primary);"></i> سجل الحفظ والتسميع الكامل للطالب: ${escapeHtml(st.name)}</h3>
                <div style="font-size:0.82rem;color:var(--text-muted);font-weight:700;margin-top:2px;">الحلقة: ${escapeHtml(circleName)} • ${escapeHtml(periodText)}</div>
              </div>
              ${headerActions}
            </div>
            <div style="display:flex;gap:0.55rem;flex-wrap:wrap;margin-bottom:0.85rem;">
              <span class="badge badge-info">أيام التسميع: ${hStats.scoredDays} يوم</span>
              <span class="badge badge-gold">مجموع درجات الحفظ: ${hStats.totalScore} درجة</span>
              <span class="badge badge-success">المتوسط: ${hStats.avgScore} / 10</span>
              <span class="badge badge-warning">أعلى درجة: ${maxScore} / 10</span>
            </div>
        `}
        <div class="table-responsive">
          <table>
            <thead><tr><th>#</th><th>التاريخ</th><th>اليوم</th><th>الحضور</th><th>السورة والآيات</th><th>درجة الحفظ</th><th>المراجعة</th><th>ملاحظات</th><th>بواسطة</th></tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        ${forPrint ? '' : '</div>'}
      `;
      return { html: body, title: `سجل الحفظ التفصيلي — ${st.name}` };
    }

    if (tabType === 'points') {
      const totalPts = ptsLogs.reduce((s, p) => s + (Number(p.points) || 0), 0);
      const canDel = !forPrint && (currentSession.role !== 'admin' || adminEditMode.points);
      const rowsHtml = ptsLogs.length === 0
        ? `<tr><td colspan="${canDel ? 7 : 6}" style="text-align:center;color:var(--text-muted);padding:1.2rem;">لا توجد حركات نقاط تحفيز لهذا الطالب في الفترة المحددة.</td></tr>`
        : ptsLogs.map((p, i) => {
            const isNeg = Number(p.points) < 0;
            return `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${escapeHtml(formatHijriDate(p.date, false))}</strong></td>
                <td>${formatArabicWeekday(p.date)}</td>
                <td>${escapeHtml(p.criteriaName || p.note || 'نقاط تميز')}</td>
                <td class="gold-cell"><strong>${isNeg ? p.points : '+' + p.points}</strong></td>
                <td>${escapeHtml(p.recordedBy || '---')}</td>
                ${canDel ? `<td><button type="button" class="btn btn-sm btn-danger" onclick="deletePointLog('${p.id}')"><i class="fas fa-trash"></i></button></td>` : ''}
              </tr>
            `;
          }).join('');

      const body = `
        ${forPrint ? `
          <div class="kpi-strip">
            <div class="kpi-box"><span>الطالب</span><strong>${escapeHtml(st.name)}</strong></div>
            <div class="kpi-box"><span>الحلقة</span><strong>${escapeHtml(circleName)}</strong></div>
            <div class="kpi-box"><span>عدد الحركات</span><strong>${ptsLogs.length}</strong></div>
            <div class="kpi-box"><span>إجمالي نقاط التحفيز</span><strong>${totalPts}</strong></div>
          </div>
          <p style="font-size:12px;font-weight:700;color:#475569;margin-bottom:8px;">${escapeHtml(periodText)}</p>
        ` : `
          <div class="student-history-card">
            <div class="student-history-head">
              <div>
                <h3 style="color:var(--secondary);font-size:1.05rem;font-weight:900;"><i class="fas fa-star" style="color:var(--gold);"></i> سجل نقاط التحفيز الكامل للطالب: ${escapeHtml(st.name)}</h3>
                <div style="font-size:0.82rem;color:var(--text-muted);font-weight:700;margin-top:2px;">الحلقة: ${escapeHtml(circleName)} • ${escapeHtml(periodText)}</div>
              </div>
              ${headerActions}
            </div>
            <div style="display:flex;gap:0.55rem;flex-wrap:wrap;margin-bottom:0.85rem;">
              <span class="badge badge-info">عدد حركات التحفيز: ${ptsLogs.length}</span>
              <span class="badge badge-gold">إجمالي نقاط التحفيز: ${totalPts} نقطة</span>
            </div>
        `}
        <div class="table-responsive">
          <table>
            <thead><tr><th>#</th><th>التاريخ</th><th>اليوم</th><th>معيار التميز / السبب</th><th>النقاط</th><th>بواسطة</th>${canDel ? '<th>حذف</th>' : ''}</tr></thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        ${forPrint ? '' : '</div>'}
      `;
      return { html: body, title: `سجل نقاط التحفيز — ${st.name}` };
    }

    // التميز الشامل (جدول زمني موحد يجمع الحضور + الحفظ + التحفيز لكل تاريخ)
    const exc = getStudentExcellence(st.id, fromDate, toDate);
    const allDatesSet = new Set();
    daily.forEach((l) => { if (l.date) allDatesSet.add(l.date); });
    ptsLogs.forEach((p) => { if (p.date) allDatesSet.add(p.date); });
    const sortedDates = Array.from(allDatesSet).sort((a, b) => b.localeCompare(a));

    const rowsHtml = sortedDates.length === 0
      ? '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1.2rem;">لا توجد سجلات لهذا الطالب في الفترة المحددة.</td></tr>'
      : sortedDates.map((dt, i) => {
          const dLog = daily.find((l) => l.date === dt) || null;
          const dPts = ptsLogs.filter((p) => p.date === dt);
          const attPts = dLog ? calcDayAttendancePoints(dLog) : 0;
          const hScore = (dLog && dLog.status !== 'absent') ? (extractHifzScore(dLog) || 0) : 0;
          const hasHScore = Boolean(dLog && dLog.status !== 'absent' && extractHifzScore(dLog) !== null);
          const motPts = dPts.reduce((s, p) => s + (Number(p.points) || 0), 0);
          const motNames = dPts.map((p) => p.criteriaName || 'تميز').join('، ');
          const dayTotal = attPts + hScore + motPts;
          const stText = !dLog ? '---' : (forPrint
            ? (dLog.status === 'present' ? 'حاضر' : dLog.status === 'absent' ? 'غائب' : dLog.status === 'late' ? 'متأخر' : dLog.status === 'excused' ? 'مستأذن' : '---')
            : translateStatus(dLog.status));
          return `
            <tr>
              <td>${i + 1}</td>
              <td><strong>${escapeHtml(formatHijriDate(dt, false))}</strong></td>
              <td>${formatArabicWeekday(dt)}</td>
              <td>${stText}</td>
              <td><strong>${attPts}</strong></td>
              <td>${hasHScore ? `${hScore}/10` : '---'}${dLog && dLog.hifzSurah ? ` <small>(${escapeHtml(dLog.hifzSurah)})</small>` : ''}</td>
              <td>${motPts !== 0 ? `<strong>${motPts > 0 ? '+' + motPts : motPts}</strong> <small>(${escapeHtml(motNames)})</small>` : '---'}</td>
              <td class="gold-cell"><strong>${dayTotal}</strong></td>
            </tr>
          `;
        }).join('');

    const body = `
      ${forPrint ? `
        <div class="kpi-strip">
          <div class="kpi-box"><span>الطالب</span><strong>${escapeHtml(st.name)}</strong></div>
          <div class="kpi-box"><span>الحلقة</span><strong>${escapeHtml(circleName)}</strong></div>
          <div class="kpi-box"><span>نقاط الحضور</span><strong>${exc.attendancePoints}</strong></div>
          <div class="kpi-box"><span>نقاط الحفظ</span><strong>${exc.hifzPoints}</strong></div>
          <div class="kpi-box"><span>نقاط التحفيز</span><strong>${exc.motivationPoints}</strong></div>
          <div class="kpi-box"><span>التميز الكلي</span><strong>${exc.grandTotal}</strong></div>
        </div>
        <p style="font-size:12px;font-weight:700;color:#475569;margin-bottom:8px;">${escapeHtml(periodText)}</p>
      ` : `
        <div class="student-history-card">
          <div class="student-history-head">
            <div>
              <h3 style="color:var(--secondary);font-size:1.05rem;font-weight:900;"><i class="fas fa-trophy" style="color:var(--gold);"></i> سجل التميز الشامل للطالب: ${escapeHtml(st.name)}</h3>
              <div style="font-size:0.82rem;color:var(--text-muted);font-weight:700;margin-top:2px;">الحلقة: ${escapeHtml(circleName)} • ${escapeHtml(periodText)}</div>
            </div>
            ${headerActions}
          </div>
          <div style="display:flex;gap:0.55rem;flex-wrap:wrap;margin-bottom:0.85rem;">
            <span class="badge badge-success">نقاط الحضور: ${exc.attendancePoints}</span>
            <span class="badge badge-info">نقاط الحفظ: ${exc.hifzPoints}</span>
            <span class="badge badge-warning">نقاط التحفيز: ${exc.motivationPoints}</span>
            <span class="badge badge-gold">المجموع الكلي: ${exc.grandTotal} نقطة</span>
          </div>
      `}
      <div class="table-responsive">
        <table>
          <thead><tr><th>#</th><th>التاريخ</th><th>اليوم</th><th>الحالة</th><th>نقاط الحضور</th><th>الحفظ</th><th>نقاط التحفيز</th><th>مجموع اليوم</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${forPrint ? '' : '</div>'}
    `;
    return { html: body, title: `سجل التميز الشامل — ${st.name}` };
  }

  function applyRoleVisibility() {
    adminEditMode = { attendance: false, teachersAtt: false, hifz: false, points: false };
    const roleBadge = document.getElementById('sidebar-role-badge');
    if (roleBadge) {
      const icon = currentSession.role === 'admin' ? 'fa-user-shield' : currentSession.role === 'supervisor' ? 'fa-user-tie' : 'fa-chalkboard-teacher';
      roleBadge.innerHTML = `<i class="fas ${icon}"></i> <span>${escapeHtml(currentSession.userName)}</span>`;
    }
    document.querySelectorAll('.nav-item[data-roles]').forEach((item) => {
      const allowed = (item.getAttribute('data-roles') || '').split(',');
      item.classList.toggle('hidden-role', !allowed.includes(currentSession.role));
    });
    const critBtn = document.getElementById('btn-manage-criteria');
    if (critBtn) critBtn.style.display = currentSession.role === 'admin' ? '' : 'none';

    const tchAttBtn = document.getElementById('seg-btn-att-teachers');
    if (tchAttBtn) tchAttBtn.style.display = currentSession.role === 'teacher' ? 'none' : 'flex';

    // إظهار شريط استعراض السجل والفترة الزمنية (من - إلى) للمشرف العام فقط، وإخفاؤه عن المعلم ومشرف الحلقات لحصرهما باليوم الحالي فقط
    document.querySelectorAll('.history-filter-bar').forEach((bar) => {
      bar.style.display = currentSession.role === 'admin' ? 'flex' : 'none';
    });

    // إظهار أزرار مسح جميع البيانات وزر حفظ في الأرشيف بالهيدر للمشرف العام فقط
    document.querySelectorAll('.btn-admin-wipe').forEach((btn) => {
      btn.style.display = currentSession.role === 'admin' ? 'inline-flex' : 'none';
    });
    const headerArchBtn = document.getElementById('btn-header-archive');
    if (headerArchBtn) headerArchBtn.style.display = currentSession.role === 'admin' ? 'inline-flex' : 'none';

    applyDesktopDateRestrictions();
    updateAdminEditButtons();
  }

  window.switchTab = function (tabId) {
    if (tabId === 'subscription') tabId = 'excellence-rules';
    document.querySelectorAll('.tab-section').forEach((sec) => sec.classList.remove('active'));
    const target = document.getElementById(`tab-${tabId}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-item[data-tab]').forEach((item) => {
      item.classList.toggle('active', item.getAttribute('data-tab') === tabId);
    });

    if (tabId === 'dashboard') renderDashboard();
    else if (tabId === 'mosque-screen') renderMosqueScreenTab();
    else if (tabId === 'circles') renderCirclesAndTeachersTab();
    else if (tabId === 'supervisors') renderSupervisorsTab();
    else if (tabId === 'students') renderStudentsTab();
    else if (tabId === 'attendance') renderAttendanceTab();
    else if (tabId === 'teachers-att') renderTeachersAttendanceTab();
    else if (tabId === 'hifz') renderHifzTab();
    else if (tabId === 'points') renderPointsTab();
    else if (tabId === 'excellence') renderExcellenceTab();
    else if (tabId === 'excellence-rules') renderExcellenceRulesTab();
    else if (tabId === 'archive') renderArchiveTab();
    else if (tabId === 'reports') renderReportsTab();
    else if (tabId === 'settings') renderSettingsTab();

    // مزامنة خفيفة عند التنقل بين التبويبات مع فاصل زمني أدنى 5 ثوانٍ لتوفير باقة السحابة
    if (navigator.onLine && appData.center.autoSync && !syncInProgress && (Date.now() - lastDesktopSyncAt) >= 5000 && tabId !== 'settings' && tabId !== 'archive' && tabId !== 'user-guide') {
      triggerCloudSync(false);
    }
  };

  window.switchCirclesSubTab = function (sub) {
    activeCirclesSubTab = sub;
    document.getElementById('seg-btn-circles').classList.toggle('active', sub === 'circles');
    document.getElementById('seg-btn-teachers').classList.toggle('active', sub === 'teachers');
    document.getElementById('subtab-circles-pane').style.display = sub === 'circles' ? 'block' : 'none';
    document.getElementById('subtab-teachers-pane').style.display = sub === 'teachers' ? 'block' : 'none';
  };

  window.switchAttendanceSubTab = function (sub) {
    if (currentSession.role === 'teacher' && sub === 'teachers') sub = 'students';
    activeAttendanceSubTab = sub;
    document.getElementById('seg-btn-att-students').classList.toggle('active', sub === 'students');
    document.getElementById('seg-btn-att-teachers').classList.toggle('active', sub === 'teachers');
    document.getElementById('subtab-att-students-pane').style.display = sub === 'students' ? 'block' : 'none';
    document.getElementById('subtab-att-teachers-pane').style.display = sub === 'teachers' ? 'block' : 'none';
    renderAttendanceTab();
  };

  // =========================================================================
  // 4. الهوية والترويسة والقوائم المنسدلة
  // =========================================================================
  function applyThemeAndHeader() {
    const g = appData.center.gender === 'girls' ? 'girls' : 'boys';
    document.documentElement.className = g === 'girls' ? 'theme-girls' : 'theme-boys';
    document.body.classList.toggle('theme-girls', g === 'girls');
    document.body.classList.toggle('theme-boys', g === 'boys');

    const progName = appData.center.name || 'مجمع حلقات تحفيظ القرآن الكريم';
    const circlesOrgName = appData.center.organization || 'إدارة حلقات التحفيظ';
    const supName = appData.center.generalSupervisor || 'المشرف العام';
    const logoSrc = appData.center.logo || 'icon.png';

    document.title = `${progName} — ${circlesOrgName}`;
    document.getElementById('top-center-name').textContent = progName;
    document.getElementById('top-center-org').textContent = `${circlesOrgName} — ${g === 'girls' ? 'دور التحفيظ النسائية' : 'حلقات البنين'}`;
    document.getElementById('top-center-code-badge').textContent = `رمز المجمع: ${appData.center.centerCode}`;

    // تحديث أعلى القائمة الجانبية (اسم البرنامج + اسم الحلقات + الشعار + اسم المشرف العام)
    const sbLogo = document.getElementById('sidebar-brand-logo');
    const sbProg = document.getElementById('sidebar-program-name');
    const sbCircles = document.getElementById('sidebar-circles-name');
    if (sbLogo) sbLogo.src = logoSrc;
    if (sbProg) sbProg.textContent = progName;
    if (sbCircles) sbCircles.textContent = circlesOrgName;

    if (currentSession.role === 'admin') {
      currentSession.userName = supName;
      const roleBadge = document.getElementById('sidebar-role-badge');
      if (roleBadge) {
        roleBadge.innerHTML = `<i class="fas fa-user-shield"></i> <span>${escapeHtml(supName)}</span>`;
      }
    }

    document.getElementById('top-center-logo').src = logoSrc;
    const setLogo = document.getElementById('set-logo-preview');
    if (setLogo) setLogo.src = logoSrc;

    const topHijri = document.getElementById('top-hijri-date-badge');
    if (topHijri) topHijri.innerHTML = `<i class="fas fa-calendar-day"></i> ${escapeHtml(formatHijriDate(todayStr(), true))}`;
    const setHijriPrev = document.getElementById('set-hijri-preview');
    if (setHijriPrev) setHijriPrev.textContent = formatHijriDate(todayStr(), true);

    updateCloudStatusIndicators();
  }

  function populateCircleDropdowns() {
    const circles = getAccessibleCircles();
    const allowAll = currentSession.role !== 'teacher';
    const fill = (selectId, includeAll, includeUnassigned, allLabel) => {
      const sel = document.getElementById(selectId);
      if (!sel) return;
      const prev = sel.value;
      let html = '';
      if (includeAll) html += `<option value="all">${allLabel || 'جميع الحلقات'}</option>`;
      if (includeUnassigned) html += `<option value="unassigned">غير المسندين لحلقة</option>`;
      circles.forEach((c) => {
        const cnt = appData.students.filter((s) => s.circleId === c.id).length;
        html += `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)} (${cnt} طالب)</option>`;
      });
      if (!html) html = '<option value="">لا توجد حلقات مضافة بعد</option>';
      sel.innerHTML = html;
      if (prev && Array.from(sel.options).some((o) => o.value === prev)) sel.value = prev;
    };

    fill('dash-circle-filter', allowAll, false, 'جميع الحلقات');
    fill('mosque-circle-filter', allowAll, false, 'جميع الحلقات (أول 30 طالباً)');
    fill('att-circle-select', allowAll, false, 'جميع الحلقات');
    fill('hifz-circle-select', allowAll, false, 'جميع الحلقات');
    fill('pts-circle-select', allowAll, false, 'جميع الحلقات');
    fill('exc-circle-select', allowAll, false, 'جميع الحلقات');
    fill('std-circle-filter', true, true, 'جميع الحلقات');
    fill('std-bulk-assign-circle', false, false);
    fill('rep-circle-select', allowAll, false, 'جميع الحلقات');
    fill('bulk-wa-circle', true, false, 'جميع طلاب المجمع');

    const modalOpts = '<option value="">-- بدون حلقة حالياً --</option>' +
      appData.circles.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
    ['tch-circle', 'std-circle'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = modalOpts;
    });
  }

  function refreshAllUI() {
    applyThemeAndHeader();
    populateCircleDropdowns();
    renderDashboard();
    renderMosqueScreenTab();
    renderCirclesAndTeachersTab();
    renderSupervisorsTab();
    renderStudentsTab();
    renderAttendanceTab();
    renderTeachersAttendanceTab();
    renderHifzTab();
    renderPointsTab();
    renderExcellenceTab();
    renderExcellenceRulesTab();
    renderArchiveTab();
    renderSettingsTab();
    window.updateSubscriptionUI();
  }

  // =========================================================================
  // 5. لوحة التحكم
  // =========================================================================
  window.renderDashboard = function () {
    const selectedCircle = (document.getElementById('dash-circle-filter') || {}).value || 'all';
    const circles = getAccessibleCircles();
    const visibleCircles = selectedCircle === 'all' ? circles : circles.filter((c) => c.id === selectedCircle);
    const students = getAccessibleStudents(selectedCircle);
    const today = todayStr();

    document.getElementById('stat-circles').textContent = visibleCircles.length;
    document.getElementById('stat-teachers-sub').textContent = `المعلمون: ${appData.teachers.length} | المشرفون: ${appData.supervisors.length}`;
    document.getElementById('stat-students').textContent = students.length;
    document.getElementById('stat-unassigned-sub').textContent = `غير مسندين: ${appData.students.filter((s) => !s.circleId).length}`;

    let todayPresent = 0, todayAbsent = 0, totalExcellence = 0;
    const metrics = students.map((st) => {
      const exc = getStudentExcellence(st.id);
      totalExcellence += exc.grandTotal;
      const tLog = appData.dailyLogs.find((l) => l.studentId === st.id && l.date === today);
      if (tLog) {
        if (tLog.status === 'present' || tLog.status === 'late') todayPresent++;
        else if (tLog.status === 'absent') todayAbsent++;
      }
      const cir = getCircleById(st.circleId);
      return { student: st, circleName: cir ? cir.name : 'غير مسند', exc };
    });

    document.getElementById('stat-today-present').textContent = todayPresent;
    document.getElementById('stat-today-absent-sub').textContent = `الغياب اليوم: ${todayAbsent}`;
    document.getElementById('stat-total-points').textContent = totalExcellence;

    const ranked = [...metrics].sort((a, b) => b.exc.grandTotal - a.exc.grandTotal || a.exc.absentDays - b.exc.absentDays);
    document.getElementById('stat-top-student-sub').textContent = ranked[0] && ranked[0].exc.grandTotal > 0
      ? `المتصدر: ${ranked[0].student.name} (${ranked[0].exc.grandTotal})`
      : 'المتصدر: ---';

    const lbTbody = document.getElementById('dash-leaderboard-tbody');
    lbTbody.innerHTML = ranked.length === 0
      ? '<tr><td colspan="8" class="empty-state"><i class="fas fa-book-open"></i>لا يوجد طلاب مضافون بعد.</td></tr>'
      : ranked.slice(0, 15).map((m, idx) => {
          const rankCls = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : 'rank-other';
          return `
            <tr>
              <td><span class="rank-medal ${rankCls}">${idx + 1}</span></td>
              <td><strong>${escapeHtml(m.student.name)}</strong></td>
              <td>${escapeHtml(m.circleName)}</td>
              <td><span class="badge badge-success">${m.exc.attendancePoints}</span></td>
              <td><span class="badge badge-info">${m.exc.hifzPoints}</span></td>
              <td><span class="badge badge-warning">${m.exc.motivationPoints}</span></td>
              <td><span class="badge badge-gold" style="font-size:0.9rem;"><i class="fas fa-trophy"></i> ${m.exc.grandTotal}</span></td>
              <td style="text-align:center;">
                <button type="button" class="btn btn-sm btn-outline" onclick="openStudentProfile('${m.student.id}')"><i class="fas fa-eye"></i></button>
                <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCertificateWhatsApp('excellence','${m.student.id}',${idx + 1},'${selectedCircle}')" title="إرسال شهادة تميز PDF واتساب"><i class="fab fa-whatsapp"></i></button>
              </td>
            </tr>
          `;
        }).join('');

    const perfect = metrics.filter((m) => m.exc.absentDays === 0).sort((a, b) => b.exc.attendedDays - a.exc.attendedDays || b.exc.grandTotal - a.exc.grandTotal);
    document.getElementById('dash-perfect-count').textContent = `${perfect.length} طالب`;
    document.getElementById('dash-perfect-tbody').innerHTML = perfect.length === 0
      ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:1rem;">لا توجد بيانات حالياً</td></tr>'
      : perfect.slice(0, 25).map((m) => `
          <tr>
            <td><strong>${escapeHtml(m.student.name)}</strong></td>
            <td>${escapeHtml(m.circleName)}</td>
            <td><span class="badge badge-success">${m.exc.attendedDays} يوم</span></td>
            <td><span class="badge badge-gold">${m.exc.grandTotal}</span></td>
            <td><button type="button" class="btn btn-sm btn-success" onclick="sendSingleCertificateWhatsApp('attendance_students','${m.student.id}',1,'${selectedCircle}')" title="شهادة شكر انضباط PDF"><i class="fab fa-whatsapp"></i></button></td>
          </tr>
        `).join('');

    const mostAbsent = metrics.filter((m) => m.exc.absentDays > 0).sort((a, b) => b.exc.absentDays - a.exc.absentDays);
    document.getElementById('dash-absent-count').textContent = `${mostAbsent.length} طالب`;
    document.getElementById('dash-most-absent-tbody').innerHTML = mostAbsent.length === 0
      ? '<tr><td colspan="5" style="text-align:center;color:#059669;padding:1rem;font-weight:700;">ممتاز! لم يُسجل أي غياب حتى الآن.</td></tr>'
      : mostAbsent.slice(0, 25).map((m) => `
          <tr>
            <td><strong>${escapeHtml(m.student.name)}</strong></td>
            <td>${escapeHtml(m.circleName)}</td>
            <td><span class="badge badge-danger">${m.exc.absentDays} يوم</span></td>
            <td dir="ltr">${escapeHtml(m.student.guardianPhone || '---')}</td>
            <td><button type="button" class="btn btn-sm btn-danger" onclick="sendAbsenceAlertWhatsApp('${m.student.id}',${m.exc.absentDays})"><i class="fab fa-whatsapp"></i> تنبيه</button></td>
          </tr>
        `).join('');

    document.getElementById('dash-today-label').textContent = `تاريخ اليوم: ${formatHijriDate(today, true)}`;
    document.getElementById('dash-circles-summary-tbody').innerHTML = visibleCircles.length === 0
      ? '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1rem;">لم تتم إضافة حلقات بعد.</td></tr>'
      : visibleCircles.map((c) => {
          const tch = getTeacherForCircle(c.id);
          const cStudents = appData.students.filter((s) => s.circleId === c.id);
          let cPres = 0, cAbs = 0, cSum = 0;
          cStudents.forEach((st) => {
            cSum += getStudentExcellence(st.id).grandTotal;
            const l = appData.dailyLogs.find((x) => x.studentId === st.id && x.date === today);
            if (l) { if (l.status === 'present' || l.status === 'late') cPres++; else if (l.status === 'absent') cAbs++; }
          });
          const avg = cStudents.length ? Math.round(cSum / cStudents.length) : 0;
          return `
            <tr>
              <td><strong>${escapeHtml(c.name)}</strong></td>
              <td>${escapeHtml(tch ? tch.name : 'غير مسند')}</td>
              <td><span class="badge badge-info">${escapeHtml(c.period || 'العصر')}</span></td>
              <td><strong>${cStudents.length}</strong> / ${c.targetCapacity || 20}</td>
              <td><span class="badge badge-success">${cPres}</span></td>
              <td><span class="badge ${cAbs > 0 ? 'badge-danger' : 'badge-info'}">${cAbs}</span></td>
              <td><span class="badge badge-gold">${avg} نقطة</span></td>
              <td style="text-align:center;"><button type="button" class="btn btn-sm btn-primary" onclick="openCircleAttendance('${c.id}')">فتح</button></td>
            </tr>
          `;
        }).join('');
  };

  window.openCircleAttendance = function (circleId) {
    const sel = document.getElementById('att-circle-select');
    if (sel) sel.value = circleId;
    switchTab('attendance');
    switchAttendanceSubTab('students');
  };

  // =========================================================================
  // 6. الحلقات والمعلمين (خياران واضحان بكامل العرض)
  // =========================================================================
  window.renderCirclesAndTeachersTab = function () {
    const circles = getAccessibleCircles();
    document.getElementById('seg-circles-count').textContent = circles.length;
    document.getElementById('seg-teachers-count').textContent = appData.teachers.length;

    const cTbody = document.getElementById('circles-tbody');
    cTbody.innerHTML = circles.length === 0
      ? '<tr><td colspan="8" class="empty-state"><i class="fas fa-mosque"></i>لا توجد حلقات بعد. اضغط «إضافة حلقة جديدة» أو «إنشاء 15 حلقة سريعة».</td></tr>'
      : circles.map((c, idx) => {
          const tch = getTeacherForCircle(c.id);
          const cnt = appData.students.filter((s) => s.circleId === c.id).length;
          return `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${escapeHtml(c.name)}</strong></td>
              <td><span class="badge badge-info">${escapeHtml(c.period || 'العصر')}</span></td>
              <td>${escapeHtml(c.location || '---')}</td>
              <td>${escapeHtml(tch ? tch.name : 'لم يُسند معلم')}</td>
              <td><span class="badge badge-success">${cnt} طالب</span></td>
              <td>${c.targetCapacity || 20}</td>
              <td style="text-align:center;white-space:nowrap;">
                <button type="button" class="btn btn-sm btn-outline" onclick="openCircleModal('${c.id}')"><i class="fas fa-edit"></i> تعديل</button>
                <button type="button" class="btn btn-sm btn-danger" onclick="deleteCircle('${c.id}')"><i class="fas fa-trash"></i></button>
              </td>
            </tr>
          `;
        }).join('');

    const tTbody = document.getElementById('teachers-tbody');
    tTbody.innerHTML = appData.teachers.length === 0
      ? '<tr><td colspan="6" class="empty-state"><i class="fas fa-chalkboard-teacher"></i>لا يوجد معلمون مضافون بعد. أضف معلماً يدوياً أو استوردهم من إكسل.</td></tr>'
      : appData.teachers.map((t, idx) => {
          const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
          const cNames = cIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || 'غير مسند';
          return `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${escapeHtml(t.name)}</strong></td>
              <td dir="ltr">${escapeHtml(t.phone || '---')}</td>
              <td><span class="badge badge-success">${escapeHtml(cNames)}</span></td>
              <td><code style="background:#fef3c7;color:#92400e;padding:4px 10px;border-radius:6px;font-weight:900;font-size:0.95rem;">${escapeHtml(t.pin)}</code></td>
              <td style="text-align:center;white-space:nowrap;">
                <button type="button" class="btn btn-sm btn-success" onclick="sendTeacherLoginWhatsApp('${t.id}')"><i class="fab fa-whatsapp"></i> إرسال الرمز واتساب</button>
                <button type="button" class="btn btn-sm btn-gold-sm" onclick="showAccessQRModal('teacher','${t.id}')" title="باركود الجوال"><i class="fas fa-qrcode"></i></button>
                <button type="button" class="btn btn-sm btn-outline" onclick="openTeacherModal('${t.id}')"><i class="fas fa-edit"></i></button>
                <button type="button" class="btn btn-sm btn-danger" onclick="deleteTeacher('${t.id}')"><i class="fas fa-trash"></i></button>
              </td>
            </tr>
          `;
        }).join('');
  };

  window.openCircleModal = function (id) {
    const c = id ? getCircleById(id) : null;
    document.getElementById('modal-circle-title').textContent = c ? 'تعديل الحلقة' : 'إضافة حلقة جديدة';
    document.getElementById('cir-id').value = c ? c.id : '';
    document.getElementById('cir-name').value = c ? c.name : '';
    document.getElementById('cir-period').value = (c && c.period) || 'العصر';
    document.getElementById('cir-location').value = (c && c.location) || '';
    document.getElementById('cir-capacity').value = (c && c.targetCapacity) || 20;
    openModal('modal-circle');
  };

  window.saveCircle = function () {
    const id = document.getElementById('cir-id').value;
    const name = (document.getElementById('cir-name').value || '').trim();
    if (!name) return showToast('أدخل اسم الحلقة', 'warning');
    const obj = {
      id: id || generateId('cir'),
      name,
      period: document.getElementById('cir-period').value || 'العصر',
      location: (document.getElementById('cir-location').value || '').trim(),
      targetCapacity: parseInt(document.getElementById('cir-capacity').value, 10) || 20,
      active: true,
      updatedAt: new Date().toISOString()
    };
    if (id) {
      const i = appData.circles.findIndex((c) => c.id === id);
      if (i >= 0) appData.circles[i] = Object.assign({}, appData.circles[i], obj);
    } else {
      appData.circles.push(obj);
    }
    saveData();
    closeModal('modal-circle');
    refreshAllUI();
    showToast('تم حفظ الحلقة بنجاح', 'success');
  };

  window.deleteCircle = async function (id) {
    if (!(await appConfirm('حذف هذه الحلقة؟ (لن يُحذف الطلاب بل سيصبحون غير مسندين)', 'حذف حلقة'))) return;
    appData.circles = appData.circles.filter((c) => c.id !== id);
    appData.students.forEach((s) => { if (s.circleId === id) s.circleId = ''; });
    appData.teachers.forEach((t) => { if (Array.isArray(t.circleIds)) t.circleIds = t.circleIds.filter((x) => x !== id); });
    appData.supervisors.forEach((s) => { if (Array.isArray(s.circleIds)) s.circleIds = s.circleIds.filter((x) => x !== id); });
    saveData();
    refreshAllUI();
    showToast('تم حذف الحلقة', 'info');
  };

  window.quickCreate15Circles = async function () {
    const names = [
      'حلقة أبي بكر الصديق', 'حلقة عمر بن الخطاب', 'حلقة عثمان بن عفان', 'حلقة علي بن أبي طالب',
      'حلقة عبد الله بن مسعود', 'حلقة أبي بن كعب', 'حلقة زيد بن ثابت', 'حلقة معاذ بن جبل',
      'حلقة عبد الله بن عباس', 'حلقة أنس بن مالك', 'حلقة سعد بن أبي وقاص', 'حلقة خالد بن الوليد',
      'حلقة بلال بن رباح', 'حلقة سلمان الفارسي', 'حلقة مصعب بن عمير'
    ];
    const raw = await appPrompt('كم عدد الحلقات التي تريد إنشاءها؟ (الافتراضي: 15)', '15', 'إنشاء حلقات سريعة');
    const cnt = parseInt(raw, 10);
    if (!cnt || cnt < 1 || cnt > 60) return;
    for (let i = 0; i < cnt; i++) {
      const nm = names[i] || `حلقة التحفيظ (${i + 1})`;
      if (!appData.circles.some((c) => c.name === nm)) {
        appData.circles.push({ id: generateId('cir'), name: nm, period: 'العصر', location: '', targetCapacity: 20, active: true, updatedAt: new Date().toISOString() });
      }
    }
    saveData();
    refreshAllUI();
    showToast(`تم تجهيز ${appData.circles.length} حلقة بنجاح`, 'success');
  };

  window.openTeacherModal = function (id) {
    populateCircleDropdowns();
    const t = id ? appData.teachers.find((x) => x.id === id) : null;
    document.getElementById('modal-teacher-title').textContent = t ? 'تعديل بيانات المعلم' : 'إضافة معلم حلقة';
    document.getElementById('tch-id').value = t ? t.id : '';
    document.getElementById('tch-name').value = t ? t.name : '';
    document.getElementById('tch-phone').value = t ? (t.phone || '') : '';
    document.getElementById('tch-circle').value = t ? ((Array.isArray(t.circleIds) ? t.circleIds[0] : t.circleId) || '') : '';
    document.getElementById('tch-pin').value = t ? t.pin : generateUniquePin();
    openModal('modal-teacher');
  };

  window.saveTeacher = function () {
    const id = document.getElementById('tch-id').value;
    const name = (document.getElementById('tch-name').value || '').trim();
    const phoneEl = document.getElementById('tch-phone');
    const phone = toAsciiDigits(phoneEl ? phoneEl.value : '');
    const circleId = document.getElementById('tch-circle').value || '';
    const pin = (document.getElementById('tch-pin').value || '').trim();
    if (!name || !pin) return showToast('أدخل اسم المعلم والرقم السري', 'warning');
    if (!isExact10Digits(phone)) {
      if (phoneEl) { phoneEl.value = phone; phoneEl.focus(); }
      return showToast('رقم جوال المعلم إلزامي ويجب أن يتكون من 10 أرقام بالضبط (لا يزيد ولا يقل)', 'error');
    }

    const dup = pin === String(appData.center.pin) ||
      appData.teachers.some((t) => t.id !== id && String(t.pin) === pin) ||
      appData.supervisors.some((s) => String(s.pin) === pin);
    if (dup) return showToast('هذا الرقم السري مستخدم لشخص آخر! اختر رقماً فريداً.', 'error');

    const obj = { id: id || generateId('tch'), name, phone, pin, circleIds: circleId ? [circleId] : [], active: true, updatedAt: new Date().toISOString() };
    if (id) {
      const i = appData.teachers.findIndex((t) => t.id === id);
      if (i >= 0) appData.teachers[i] = Object.assign({}, appData.teachers[i], obj);
    } else {
      appData.teachers.push(obj);
    }
    saveData();
    closeModal('modal-teacher');
    refreshAllUI();
    showToast('تم حفظ المعلم بنجاح', 'success');
  };

  window.deleteTeacher = async function (id) {
    if (!(await appConfirm('هل تريد حذف هذا المعلم؟', 'حذف معلم'))) return;
    appData.teachers = appData.teachers.filter((t) => t.id !== id);
    saveData();
    refreshAllUI();
    showToast('تم حذف المعلم', 'info');
  };

  window.downloadTeachersTemplate = function () {
    const xls = getXlsxLib();
    if (!xls) return showToast('تعذر تحميل مكتبة إكسل', 'error');
    const wb = xls.utils.book_new();
    xls.utils.book_append_sheet(wb, xls.utils.aoa_to_sheet([
      ['الرقم', 'اسم المعلم', 'رقم الجوال', 'الحلقة المسندة'],
      [1, 'الشيخ عبدالله بن محمد', '0551234567', 'حلقة أبي بكر الصديق'],
      [2, 'الأستاذ سعد بن خالد', '0557654321', 'حلقة عمر بن الخطاب']
    ]), 'المعلمين');
    downloadXlsxWorkbook(wb, 'قالب_معلمين_كتاتيب.xlsx');
    showToast('تم تحميل قالب إكسل للمعلمين (الاسم، الجوال، الحلقة المسندة)', 'success');
  };

  window.importTeachersExcel = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const xls = getXlsxLib();
    if (!xls) {
      ev.target.value = '';
      return showToast('تعذر تحميل مكتبة قراءة ملفات إكسل (XLSX)', 'error');
    }
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = xls.read(new Uint8Array(e.target.result), { type: 'array' });
        const sheetName = wb.SheetNames && wb.SheetNames[0];
        if (!sheetName) throw new Error('الملف لا يحتوي على أوراق عمل');
        const rows = xls.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
        if (rows.length < 2) return showToast('الملف فارغ', 'warning');

        const { headerRowIdx, cols } = findExcelHeaderAndCols(rows, [
          { key: 'name', keywords: ['اسم المعلم', 'اسم', 'معلم', 'name'], excludeExact: ['الرقم', 'رقم'], required: true, fallback: 0 },
          { key: 'phone', keywords: ['رقم الجوال', 'الجوال', 'جوال', 'هاتف', 'phone'], required: true, fallback: 1 },
          { key: 'circle', keywords: ['الحلقة المسندة', 'الحلقة', 'حلق', 'circle'], required: false, fallback: 2 },
          { key: 'pin', keywords: ['الرقم السري', 'سري', 'رمز الدخول', 'pin'], required: false, fallback: null }
        ]);

        let added = 0;
        let incompletePhone = 0;
        for (let i = headerRowIdx + 1; i < rows.length; i++) {
          const r = rows[i] || [];
          const name = cols.name !== undefined ? String(r[cols.name] || '').trim() : '';
          if (!name) continue;
          const phone = cols.phone !== undefined ? normalizeExcelPhone(r[cols.phone]) : '';
          if (!isExact10Digits(phone)) incompletePhone++;
          const cNameStr = cols.circle !== undefined ? String(r[cols.circle] || '').trim() : '';
          let pin = cols.pin !== undefined ? String(r[cols.pin] || '').trim() : '';
          if (!pin || pin === String(appData.center.pin) || appData.teachers.some((t) => String(t.pin) === pin) || appData.supervisors.some((s) => String(s.pin) === pin)) {
            pin = generateUniquePin();
          }
          let circleId = '';
          if (cNameStr) {
            let cir = appData.circles.find((c) => c.name.trim() === cNameStr);
            if (!cir) {
              cir = { id: generateId('cir'), name: cNameStr, period: 'العصر', location: '', targetCapacity: 20, active: true, updatedAt: new Date().toISOString() };
              appData.circles.push(cir);
            }
            circleId = cir.id;
          }
          appData.teachers.push({ id: generateId('tch'), name, phone, pin, circleIds: circleId ? [circleId] : [], active: true, updatedAt: new Date().toISOString() });
          added++;
        }
        if (added === 0) return showToast('لم يُعثر على أسماء معلمين صالحة داخل الملف', 'warning');
        saveData();
        refreshAllUI();
        const warn = incompletePhone > 0 ? ` — تنبيه: ${incompletePhone} معلم رقم جواله غير مكتمل (10 أرقام)` : '';
        showToast(`تم استيراد ${added} معلماً بنجاح ✓${warn}`, incompletePhone > 0 ? 'warning' : 'success');
      } catch (err) {
        showToast('تعذر قراءة الملف: ' + err.message, 'error');
      }
      ev.target.value = '';
    };
    reader.readAsArrayBuffer(file);
  };

  // =========================================================================
  // 7. تبويب مشرفي الحلقات المستقل (يدوي + إكسل + واتساب)
  // =========================================================================
  window.renderSupervisorsTab = function () {
    const lbl = document.getElementById('supervisors-count-lbl');
    if (lbl) lbl.textContent = appData.supervisors.length;
    const tbody = document.getElementById('supervisors-tbody');
    if (!tbody) return;

    tbody.innerHTML = appData.supervisors.length === 0
      ? '<tr><td colspan="6" class="empty-state"><i class="fas fa-user-tie"></i>لا يوجد مشرفو حلقات مضافون بعد. أضف مشرفاً يدوياً أو استوردهم من إكسل.</td></tr>'
      : appData.supervisors.map((s, idx) => {
          const assigned = (!s.circleIds || s.circleIds.length === 0)
            ? '<span class="badge badge-gold">جميع الحلقات</span>'
            : s.circleIds.map((id) => { const c = getCircleById(id); return c ? `<span class="badge badge-info" style="margin:2px;">${escapeHtml(c.name)}</span>` : ''; }).join('');
          return `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${escapeHtml(s.name)}</strong></td>
              <td dir="ltr">${escapeHtml(s.phone || '---')}</td>
              <td>${assigned}</td>
              <td><code style="background:#fef3c7;color:#92400e;padding:4px 10px;border-radius:6px;font-weight:900;font-size:0.95rem;">${escapeHtml(s.pin)}</code></td>
              <td style="text-align:center;white-space:nowrap;">
                <button type="button" class="btn btn-sm btn-success" onclick="sendSupervisorLoginWhatsApp('${s.id}')"><i class="fab fa-whatsapp"></i> إرسال رمز الدخول واتساب</button>
                <button type="button" class="btn btn-sm btn-gold-sm" onclick="showAccessQRModal('supervisor','${s.id}')" title="باركود الدخول"><i class="fas fa-qrcode"></i></button>
                <button type="button" class="btn btn-sm btn-outline" onclick="openSupervisorModal('${s.id}')"><i class="fas fa-edit"></i></button>
                <button type="button" class="btn btn-sm btn-danger" onclick="deleteSupervisor('${s.id}')"><i class="fas fa-trash"></i></button>
              </td>
            </tr>
          `;
        }).join('');
  };

  window.openSupervisorModal = function (id) {
    const s = id ? appData.supervisors.find((x) => x.id === id) : null;
    document.getElementById('modal-supervisor-title').textContent = s ? 'تعديل مشرف الحلقات' : 'إضافة مشرف حلقات جديد';
    document.getElementById('sup-id').value = s ? s.id : '';
    document.getElementById('sup-name').value = s ? s.name : '';
    document.getElementById('sup-phone').value = s ? (s.phone || '') : '';
    document.getElementById('sup-pin').value = s ? s.pin : generateUniquePin();

    const selected = new Set((s && Array.isArray(s.circleIds)) ? s.circleIds : []);
    const box = document.getElementById('sup-circles-checkboxes');
    box.innerHTML = appData.circles.length === 0
      ? '<div style="color:var(--text-muted);font-size:0.84rem;">أضف حلقات أولاً، أو سيُعتمد على جميع الحلقات.</div>'
      : appData.circles.map((c) => `
          <label style="display:flex;align-items:center;gap:6px;font-size:0.86rem;font-weight:700;cursor:pointer;">
            <input type="checkbox" class="sup-cir-cb" value="${escapeHtml(c.id)}" ${(!s || selected.size === 0 || selected.has(c.id)) ? 'checked' : ''}>
            <span>${escapeHtml(c.name)}</span>
          </label>
        `).join('');
    openModal('modal-supervisor');
  };

  window.saveSupervisor = function () {
    const id = document.getElementById('sup-id').value;
    const name = (document.getElementById('sup-name').value || '').trim();
    const phoneEl = document.getElementById('sup-phone');
    const phone = toAsciiDigits(phoneEl ? phoneEl.value : '');
    const pin = (document.getElementById('sup-pin').value || '').trim();
    if (!name || !pin) return showToast('أدخل اسم المشرف ورمز الدخول', 'warning');
    if (!isExact10Digits(phone)) {
      if (phoneEl) { phoneEl.value = phone; phoneEl.focus(); }
      return showToast('رقم جوال المشرف إلزامي ويجب أن يتكون من 10 أرقام بالضبط (لا يزيد ولا يقل)', 'error');
    }

    const dup = pin === String(appData.center.pin) ||
      appData.teachers.some((t) => String(t.pin) === pin) ||
      appData.supervisors.some((s) => s.id !== id && String(s.pin) === pin);
    if (dup) return showToast('هذا الرمز السري مستخدم مسبقاً! اختر رمزاً آخر.', 'error');

    const checked = Array.from(document.querySelectorAll('.sup-cir-cb:checked')).map((cb) => cb.value);
    const circleIds = (appData.circles.length > 0 && checked.length === appData.circles.length) ? [] : checked;

    const obj = { id: id || generateId('sup'), name, phone, pin, circleIds, active: true, updatedAt: new Date().toISOString() };
    if (id) {
      const i = appData.supervisors.findIndex((s) => s.id === id);
      if (i >= 0) appData.supervisors[i] = Object.assign({}, appData.supervisors[i], obj);
    } else {
      appData.supervisors.push(obj);
    }
    saveData();
    closeModal('modal-supervisor');
    refreshAllUI();
    showToast('تم حفظ مشرف الحلقات بنجاح', 'success');
  };

  window.deleteSupervisor = async function (id) {
    if (!(await appConfirm('هل تريد حذف هذا المشرف؟', 'حذف مشرف'))) return;
    appData.supervisors = appData.supervisors.filter((s) => s.id !== id);
    saveData();
    refreshAllUI();
    showToast('تم حذف المشرف', 'info');
  };

  window.downloadSupervisorsTemplate = function () {
    const xls = getXlsxLib();
    if (!xls) return showToast('تعذر تحميل مكتبة إكسل', 'error');
    const wb = xls.utils.book_new();
    xls.utils.book_append_sheet(wb, xls.utils.aoa_to_sheet([
      ['الرقم', 'اسم المشرف', 'رقم الجوال'],
      [1, 'الأستاذ فهد بن ناصر', '0553334455'],
      [2, 'الأستاذ إبراهيم بن صالح', '0556667788']
    ]), 'مشرفو الحلقات');
    downloadXlsxWorkbook(wb, 'قالب_مشرفي_الحلقات_كتاتيب.xlsx');
    showToast('تم تحميل قالب إكسل لمشرفي الحلقات (الاسم، رقم الجوال)', 'success');
  };

  window.importSupervisorsExcel = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const xls = getXlsxLib();
    if (!xls) {
      ev.target.value = '';
      return showToast('تعذر تحميل مكتبة قراءة ملفات إكسل (XLSX)', 'error');
    }
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = xls.read(new Uint8Array(e.target.result), { type: 'array' });
        const sheetName = wb.SheetNames && wb.SheetNames[0];
        if (!sheetName) throw new Error('الملف لا يحتوي على أوراق عمل');
        const rows = xls.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
        if (rows.length < 2) return showToast('الملف فارغ', 'warning');

        const { headerRowIdx, cols } = findExcelHeaderAndCols(rows, [
          { key: 'name', keywords: ['اسم المشرف', 'اسم', 'مشرف', 'name'], excludeExact: ['الرقم', 'رقم'], required: true, fallback: 0 },
          { key: 'phone', keywords: ['رقم الجوال', 'الجوال', 'جوال', 'هاتف', 'phone'], required: true, fallback: 1 },
          { key: 'circles', keywords: ['الحلقات المسندة', 'الحلقات', 'حلق', 'circle'], required: false, fallback: null },
          { key: 'pin', keywords: ['الرقم السري', 'سري', 'رمز الدخول', 'pin'], required: false, fallback: null }
        ]);

        let added = 0;
        let incompletePhone = 0;
        for (let i = headerRowIdx + 1; i < rows.length; i++) {
          const r = rows[i] || [];
          const name = cols.name !== undefined ? String(r[cols.name] || '').trim() : '';
          if (!name) continue;
          const phone = cols.phone !== undefined ? normalizeExcelPhone(r[cols.phone]) : '';
          if (!isExact10Digits(phone)) incompletePhone++;
          const circlesRaw = cols.circles !== undefined ? String(r[cols.circles] || '').trim() : '';
          let pin = cols.pin !== undefined ? String(r[cols.pin] || '').trim() : '';
          if (!pin || pin === String(appData.center.pin) || appData.teachers.some((t) => String(t.pin) === pin) || appData.supervisors.some((s) => String(s.pin) === pin)) {
            pin = generateUniquePin();
          }

          let circleIds = [];
          if (circlesRaw && circlesRaw !== 'الكل' && circlesRaw.toLowerCase() !== 'all') {
            const parts = circlesRaw.split(/[،,]/).map((x) => x.trim()).filter(Boolean);
            parts.forEach((cn) => {
              const found = appData.circles.find((c) => c.name.trim() === cn);
              if (found) circleIds.push(found.id);
            });
          }

          appData.supervisors.push({ id: generateId('sup'), name, phone, pin, circleIds, active: true, updatedAt: new Date().toISOString() });
          added++;
        }
        if (added === 0) return showToast('لم يُعثر على أسماء مشرفين صالحة داخل الملف', 'warning');
        saveData();
        refreshAllUI();
        const warn = incompletePhone > 0 ? ` — تنبيه: ${incompletePhone} مشرف رقم جواله غير مكتمل (10 أرقام)` : '';
        showToast(`تم استيراد ${added} مشرفاً بنجاح ✓${warn}`, incompletePhone > 0 ? 'warning' : 'success');
      } catch (err) {
        showToast('تعذر قراءة ملف إكسل: ' + err.message, 'error');
      }
      ev.target.value = '';
    };
    reader.readAsArrayBuffer(file);
  };

  // =========================================================================
  // 8. بيانات الطلاب والتوزيع (فرز وتوزيع احترافي)
  // =========================================================================
  function updateSelectedStudentsCount() {
    const el = document.getElementById('std-selected-count');
    if (el) el.textContent = document.querySelectorAll('.std-row-cb:checked').length;
  }
  window.updateSelectedStudentsCount = updateSelectedStudentsCount;

  window.filterStudentsByPill = function (val) {
    const sel = document.getElementById('std-circle-filter');
    if (sel) sel.value = val;
    renderStudentsTab();
  };

  window.renderStudentsTab = function () {
    const filterCircle = (document.getElementById('std-circle-filter') || {}).value || 'all';
    const sortBy = (document.getElementById('std-sort-select') || {}).value || 'name';
    const query = ((document.getElementById('std-search-input') || {}).value || '').trim().toLowerCase();

    // شريط بطاقات الحلقات السريع للفرز
    const pillsWrap = document.getElementById('std-circle-pills');
    if (pillsWrap) {
      const unassignedCnt = appData.students.filter((s) => !s.circleId).length;
      let pillsHtml = `
        <button type="button" class="circle-pill ${filterCircle === 'all' ? 'active' : ''}" onclick="filterStudentsByPill('all')">
          <i class="fas fa-users"></i> الكل <span class="cnt">${appData.students.length}</span>
        </button>
        <button type="button" class="circle-pill ${filterCircle === 'unassigned' ? 'active' : ''}" style="${unassignedCnt > 0 ? 'border-color:#f59e0b;color:#92400e;' : ''}" onclick="filterStudentsByPill('unassigned')">
          <i class="fas fa-user-clock"></i> غير مسندين <span class="cnt">${unassignedCnt}</span>
        </button>
      `;
      appData.circles.forEach((c) => {
        const cnt = appData.students.filter((s) => s.circleId === c.id).length;
        pillsHtml += `
          <button type="button" class="circle-pill ${filterCircle === c.id ? 'active' : ''}" onclick="filterStudentsByPill('${escapeHtml(c.id)}')">
            <i class="fas fa-mosque"></i> ${escapeHtml(c.name)} <span class="cnt">${cnt}</span>
          </button>
        `;
      });
      pillsWrap.innerHTML = pillsHtml;
    }

    let list = getAccessibleStudents(filterCircle).filter((s) => {
      if (!query) return true;
      return (s.name || '').toLowerCase().includes(query) ||
        (s.nationalId || '').toLowerCase().includes(query) ||
        (s.guardianPhone || '').toLowerCase().includes(query);
    });

    list = list.map((s) => ({
      student: s,
      circleName: (getCircleById(s.circleId) || {}).name || 'غير مسند',
      exc: getStudentExcellence(s.id)
    }));

    if (sortBy === 'name') list.sort((a, b) => a.student.name.localeCompare(b.student.name, 'ar'));
    else if (sortBy === 'circle') list.sort((a, b) => a.circleName.localeCompare(b.circleName, 'ar') || a.student.name.localeCompare(b.student.name, 'ar'));
    else if (sortBy === 'points') list.sort((a, b) => b.exc.grandTotal - a.exc.grandTotal);
    else if (sortBy === 'absent') list.sort((a, b) => b.exc.absentDays - a.exc.absentDays);

    const tbody = document.getElementById('students-tbody');
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state"><i class="fas fa-user-graduate"></i>لا يوجد طلاب مطابقون للفرز الحالي.</td></tr>';
      updateSelectedStudentsCount();
      return;
    }

    const circleOptions = '<option value="">-- غير مسند --</option>' +
      appData.circles.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');

    tbody.innerHTML = list.map((item, idx) => {
      const s = item.student;
      const gKey = normalizeGuardianPhone(s.guardianPhone);
      const gAcc = gKey ? ensureGuardianAccount(s.guardianPhone) : null;
      const siblingsCount = gKey ? getGuardianStudentsByPhoneKey(gKey).length : 0;
      const guardianCellHtml = s.guardianPhone
        ? `<div dir="ltr" style="font-weight:700;">${escapeHtml(s.guardianPhone)}</div>
           ${gAcc ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px;align-items:center;">
             <span class="badge" style="background:#f5f3ff;color:#5b21b6;border:1px solid #c4b5fd;font-family:monospace;font-size:0.74rem;" title="الرقم السري لتطبيق ولي الأمر">🔐 ${escapeHtml(gAcc.pin)}</span>
             ${siblingsCount > 1 ? `<span class="badge badge-info" style="font-size:0.7rem;" title="أبناء مشتركين بنفس رقم الجوال في تطبيق واحد"><i class="fas fa-users"></i> ${siblingsCount} أبناء</span>` : ''}
           </div>` : ''}`
        : '<span style="color:var(--text-muted);">---</span>';
      return `
        <tr>
          <td><input type="checkbox" class="std-row-cb" value="${escapeHtml(s.id)}" onchange="updateSelectedStudentsCount()"></td>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(s.name)}</strong>${s.notes ? `<div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(s.notes)}</div>` : ''}</td>
          <td dir="ltr">${escapeHtml(s.nationalId || '---')}</td>
          <td>${guardianCellHtml}</td>
          <td>
            <select class="form-control" style="padding:0.28rem 0.45rem;font-size:0.82rem;min-width:165px;" onchange="assignStudentCircle('${s.id}', this.value)">
              ${circleOptions.replace(`value="${escapeHtml(s.circleId || '')}"`, `value="${escapeHtml(s.circleId || '')}" selected`)}
            </select>
          </td>
          <td><span class="badge badge-gold">${item.exc.grandTotal}</span></td>
          <td><span class="badge ${item.exc.absentDays > 0 ? 'badge-danger' : 'badge-success'}">${item.exc.absentDays}</span></td>
          <td style="text-align:center;white-space:nowrap;">
            ${s.guardianPhone ? `<button type="button" class="btn btn-sm btn-success" style="background:#6d28d9;border-color:#5b21b6;" onclick="sendGuardianLoginWhatsApp('${s.id}')" title="إرسال تطبيق ولي الأمر عبر الواتساب"><i class="fab fa-whatsapp"></i></button>
            <button type="button" class="btn btn-sm btn-outline" style="color:#6d28d9;border-color:#c4b5fd;" onclick="showGuardianAccessModal('${s.id}')" title="بيانات وباركود تطبيق ولي الأمر"><i class="fas fa-qrcode"></i></button>` : ''}
            <button type="button" class="btn btn-sm btn-outline" onclick="openStudentProfile('${s.id}')" title="ملف الطالب"><i class="fas fa-eye"></i></button>
            <button type="button" class="btn btn-sm btn-outline" onclick="openStudentModal('${s.id}')" title="تعديل"><i class="fas fa-edit"></i></button>
            <button type="button" class="btn btn-sm btn-danger" onclick="deleteStudent('${s.id}')" title="حذف"><i class="fas fa-trash"></i></button>
          </td>
        </tr>
      `;
    }).join('');
    updateSelectedStudentsCount();
  };

  window.toggleSelectAllStudents = function (checked) {
    document.querySelectorAll('.std-row-cb').forEach((cb) => { cb.checked = checked; });
    updateSelectedStudentsCount();
  };

  window.assignStudentCircle = function (studentId, circleId) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    st.circleId = circleId || '';
    st.updatedAt = new Date().toISOString();
    saveData();
    refreshAllUI();
    showToast(`تم إسناد ${st.name} بنجاح`, 'success');
  };

  window.bulkAssignSelectedStudents = function () {
    const targetCircleId = document.getElementById('std-bulk-assign-circle').value;
    if (!targetCircleId) return showToast('اختر الحلقة المستهدفة', 'warning');
    const selected = Array.from(document.querySelectorAll('.std-row-cb:checked')).map((cb) => cb.value);
    if (selected.length === 0) return showToast('حدد طالباً واحداً على الأقل أولاً', 'warning');
    const set = new Set(selected);
    appData.students.forEach((s) => { if (set.has(s.id)) { s.circleId = targetCircleId; s.updatedAt = new Date().toISOString(); } });
    saveData();
    refreshAllUI();
    showToast(`تم توزيع ${selected.length} طالباً إلى الحلقة بنجاح`, 'success');
  };

  window.autoDistributeUnassigned = function () {
    if (appData.circles.length === 0) return showToast('أضف الحلقات أولاً', 'warning');
    const unassigned = appData.students.filter((s) => !s.circleId);
    if (unassigned.length === 0) return showToast('جميع الطلاب مسندون بالفعل!', 'info');
    unassigned.forEach((st) => {
      let best = appData.circles[0], minC = Infinity;
      appData.circles.forEach((c) => {
        const cnt = appData.students.filter((s) => s.circleId === c.id).length;
        if (cnt < minC) { minC = cnt; best = c; }
      });
      st.circleId = best.id;
      st.updatedAt = new Date().toISOString();
    });
    saveData();
    refreshAllUI();
    showToast(`تم توزيع ${unassigned.length} طالباً بالتساوي على الحلقات`, 'success');
  };

  window.openStudentModal = function (id) {
    populateCircleDropdowns();
    const s = id ? appData.students.find((x) => x.id === id) : null;
    document.getElementById('modal-student-title').textContent = s ? 'تعديل بيانات الطالب' : 'إضافة طالب جديد';
    document.getElementById('std-id').value = s ? s.id : '';
    document.getElementById('std-name').value = s ? s.name : '';
    document.getElementById('std-nid').value = s ? (s.nationalId || '') : '';
    document.getElementById('std-phone').value = s ? (s.guardianPhone || '') : '';
    document.getElementById('std-circle').value = s ? (s.circleId || '') : '';
    document.getElementById('std-notes').value = s ? (s.notes || '') : '';
    const sendParentCb = document.getElementById('std-send-parent-wa');
    if (sendParentCb) sendParentCb.checked = !s;
    openModal('modal-student');
  };

  window.saveStudent = function () {
    const id = document.getElementById('std-id').value;
    const name = (document.getElementById('std-name').value || '').trim();
    const nidEl = document.getElementById('std-nid');
    const phoneEl = document.getElementById('std-phone');
    const nationalId = toAsciiDigits(nidEl ? nidEl.value : '');
    const guardianPhone = toAsciiDigits(phoneEl ? phoneEl.value : '');
    if (!name) return showToast('أدخل اسم الطالب', 'warning');
    if (nationalId && !isExact10Digits(nationalId)) {
      if (nidEl) { nidEl.value = nationalId; nidEl.focus(); }
      return showToast('في حال إدخال رقم الهوية الوطنية يجب أن يتكون من 10 أرقام بالضبط (لا يزيد ولا يقل)', 'error');
    }
    if (!isExact10Digits(guardianPhone)) {
      if (phoneEl) { phoneEl.value = guardianPhone; phoneEl.focus(); }
      return showToast('رقم جوال ولي الأمر إلزامي ويجب أن يتكون من 10 أرقام بالضبط (لا يزيد ولا يقل)', 'error');
    }
    const obj = {
      id: id || generateId('std'),
      name,
      nationalId,
      guardianPhone,
      circleId: document.getElementById('std-circle').value || '',
      notes: (document.getElementById('std-notes').value || '').trim(),
      active: true,
      updatedAt: new Date().toISOString()
    };
    const sendParentCb = document.getElementById('std-send-parent-wa');
    const shouldSendParent = Boolean(sendParentCb && sendParentCb.checked && obj.guardianPhone);
    if (obj.guardianPhone) ensureGuardianAccount(obj.guardianPhone);
    if (id) {
      const i = appData.students.findIndex((s) => s.id === id);
      if (i >= 0) appData.students[i] = Object.assign({}, appData.students[i], obj);
    } else {
      obj.joinDate = todayStr();
      appData.students.push(obj);
    }
    saveData();
    closeModal('modal-student');
    refreshAllUI();
    showToast('تم حفظ الطالب وتجهيز حساب ولي الأمر بنجاح', 'success');
    if (shouldSendParent) {
      setTimeout(() => sendGuardianLoginWhatsApp(obj.id), 250);
    }
  };

  window.deleteStudent = async function (id) {
    if (!(await appConfirm('هل تريد حذف هذا الطالب وسجلاته بالكامل؟', 'حذف طالب'))) return;
    appData.students = appData.students.filter((s) => s.id !== id);
    appData.dailyLogs = appData.dailyLogs.filter((l) => l.studentId !== id);
    appData.pointLogs = appData.pointLogs.filter((p) => p.studentId !== id);
    saveData();
    refreshAllUI();
    showToast('تم حذف الطالب', 'info');
  };

  window.downloadStudentsTemplate = function () {
    const xls = getXlsxLib();
    if (!xls) return showToast('تعذر تحميل مكتبة إكسل', 'error');
    const wb = xls.utils.book_new();
    xls.utils.book_append_sheet(wb, xls.utils.aoa_to_sheet([
      ['الرقم', 'اسم الطالب', 'رقم الهوية الوطنية', 'رقم جوال ولي الأمر', 'الحلقة المسندة'],
      [1, 'أحمد بن سعد العتيبي', '1122334455', '0551112233', 'حلقة أبي بكر الصديق'],
      [2, 'عمر بن خالد القحطاني', '1133445566', '0552223344', 'حلقة عمر بن الخطاب']
    ]), 'الطلاب');
    downloadXlsxWorkbook(wb, 'قالب_طلاب_كتاتيب.xlsx');
    showToast('تم تحميل قالب إكسل للطلاب', 'success');
  };

  window.importStudentsExcel = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const xls = getXlsxLib();
    if (!xls) {
      ev.target.value = '';
      return showToast('تعذر تحميل مكتبة قراءة ملفات إكسل (XLSX)', 'error');
    }
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = xls.read(new Uint8Array(e.target.result), { type: 'array' });
        const sheetName = wb.SheetNames && wb.SheetNames[0];
        if (!sheetName) throw new Error('الملف لا يحتوي على أوراق عمل');
        const rows = xls.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
        if (rows.length < 2) return showToast('الملف فارغ', 'warning');

        const { headerRowIdx, cols } = findExcelHeaderAndCols(rows, [
          { key: 'name', keywords: ['اسم الطالب', 'اسم', 'طالب', 'name'], excludeExact: ['الرقم', 'رقم'], required: true, fallback: 0 },
          { key: 'nid', keywords: ['الهوية الوطنية', 'رقم الهوية', 'هوية', 'سجل', 'اقامة', 'id'], excludeExact: ['الرقم', 'رقم'], required: false, fallback: 1 },
          { key: 'phone', keywords: ['جوال ولي الامر', 'رقم الجوال', 'جوال', 'هاتف', 'ولي الامر', 'phone'], required: false, fallback: 2 },
          { key: 'circle', keywords: ['الحلقة المسندة', 'الحلقة', 'حلق', 'صف', 'circle'], required: false, fallback: 3 }
        ]);

        let added = 0;
        let incompleteCount = 0;
        for (let i = headerRowIdx + 1; i < rows.length; i++) {
          const r = rows[i] || [];
          const name = cols.name !== undefined ? String(r[cols.name] || '').trim() : '';
          if (!name) continue;
          const circleName = cols.circle !== undefined ? String(r[cols.circle] || '').trim() : '';
          let circleId = '';
          if (circleName) {
            let cir = appData.circles.find((c) => c.name.trim() === circleName);
            if (!cir) {
              cir = { id: generateId('cir'), name: circleName, period: 'العصر', location: '', targetCapacity: 20, active: true, updatedAt: new Date().toISOString() };
              appData.circles.push(cir);
            }
            circleId = cir.id;
          }
          const nidVal = cols.nid !== undefined ? normalizeExcelNationalId(r[cols.nid]) : '';
          const phoneVal = cols.phone !== undefined ? normalizeExcelPhone(r[cols.phone]) : '';
          if (!isExact10Digits(phoneVal) || (nidVal && !isExact10Digits(nidVal))) incompleteCount++;
          if (phoneVal) ensureGuardianAccount(phoneVal);
          appData.students.push({
            id: generateId('std'),
            name,
            nationalId: nidVal,
            guardianPhone: phoneVal,
            circleId,
            joinDate: todayStr(),
            notes: '',
            active: true,
            updatedAt: new Date().toISOString()
          });
          added++;
        }
        if (added === 0) return showToast('لم يُعثر على أسماء طلاب صالحة داخل الملف', 'warning');
        saveData();
        refreshAllUI();
        const warn = incompleteCount > 0 ? ` — تنبيه: ${incompleteCount} طالب لديهم هوية أو جوال غير مكتمل (10 أرقام)` : '';
        showToast(`تم استيراد ${added} طالباً بنجاح ✓${warn}`, incompleteCount > 0 ? 'warning' : 'success');
      } catch (err) {
        showToast('تعذر قراءة الملف: ' + err.message, 'error');
      }
      ev.target.value = '';
    };
    reader.readAsArrayBuffer(file);
  };

  // =========================================================================
  // 9. تبويب حركة الحضور (طلاب 5 نقاط + معلمون + شهادات PDF بالواتساب)
  // =========================================================================
  function upsertDailyLog(studentId, date, patch) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    const logId = `${studentId}_${date}`;
    let log = appData.dailyLogs.find((l) => l.id === logId);
    if (!log) {
      log = {
        id: logId,
        studentId: st.id,
        circleId: st.circleId || '',
        date,
        status: 'present',
        hifzSurah: '',
        hifzGrade: '',
        hifzScore: '',
        reviewText: '',
        reviewGrade: '',
        notes: '',
        recordedBy: currentSession.userName,
        updatedAt: new Date().toISOString()
      };
      appData.dailyLogs.push(log);
    }
    Object.assign(log, patch, {
      circleId: st.circleId || log.circleId,
      recordedBy: currentSession.userName,
      updatedAt: new Date().toISOString()
    });
    if (log.hifzScore !== undefined && log.hifzScore !== null && log.hifzScore !== '') {
      log.reviewGrade = `SCORE:${log.hifzScore}`;
    }
    saveData();
  }

  function upsertTeacherLog(teacherId, date, patch) {
    const t = appData.teachers.find((x) => x.id === teacherId);
    if (!t) return;
    const logId = `${teacherId}_${date}`;
    let log = appData.teacherLogs.find((l) => l.id === logId);
    if (!log) {
      log = {
        id: logId,
        teacherId: t.id,
        circleId: (Array.isArray(t.circleIds) ? t.circleIds[0] : t.circleId) || '',
        date,
        status: 'present',
        notes: '',
        recordedBy: currentSession.userName,
        updatedAt: new Date().toISOString()
      };
      appData.teacherLogs.push(log);
    }
    Object.assign(log, patch, { recordedBy: currentSession.userName, updatedAt: new Date().toISOString() });
    saveData();
  }

  window.renderAttendanceTab = function () {
    // إظهار أزرار مسح جميع البيانات للمشرف العام فقط
    document.querySelectorAll('.btn-admin-wipe').forEach((btn) => {
      btn.style.display = currentSession.role === 'admin' ? 'inline-flex' : 'none';
    });

    applyDesktopDateRestrictions();
    const dateInput = document.getElementById('att-date-input');
    if (dateInput && !dateInput.value) dateInput.value = todayStr();
    const date = currentSession.role === 'admin' ? ((dateInput && dateInput.value) || todayStr()) : todayStr();
    const attHijri = document.getElementById('att-hijri-badge');
    if (attHijri) attHijri.innerHTML = `<i class="fas fa-calendar-day"></i> ${escapeHtml(formatHijriDate(date, true))}`;

    // 1) حضور الطلاب
    const circleFilter = (document.getElementById('att-circle-select') || {}).value || 'all';
    const students = getAccessibleStudents(circleFilter);
    const selectedStudentId = populateTabStudentFilter('att-student-filter', students);
    const fromDate = (document.getElementById('att-from-date') || {}).value || '';
    const toDate = (document.getElementById('att-to-date') || {}).value || '';

    const histBox = document.getElementById('att-student-history-box');
    const tblWrap = document.getElementById('att-students-table-wrap');
    if (selectedStudentId && selectedStudentId !== 'all') {
      if (histBox) {
        histBox.innerHTML = buildStudentHistoryHtml('attendance', selectedStudentId, fromDate, toDate, false).html;
        histBox.style.display = 'block';
      }
      if (tblWrap) tblWrap.style.display = 'none';
    } else {
      if (histBox) { histBox.innerHTML = ''; histBox.style.display = 'none'; }
      if (tblWrap) tblWrap.style.display = '';
    }

    const stdTbody = document.getElementById('att-students-tbody');
    const isReadOnlyStudents = currentSession.role === 'supervisor' || (currentSession.role === 'admin' && !adminEditMode.attendance);

    const markAllBtn = document.getElementById('btn-att-mark-all-students');
    if (markAllBtn) markAllBtn.style.display = isReadOnlyStudents ? 'none' : '';

    let p = 0, a = 0, l = 0, ex = 0, totalCumulativeAbsent = 0;
    if (students.length === 0) {
      stdTbody.innerHTML = '<tr><td colspan="9" class="empty-state"><i class="fas fa-user-graduate"></i>لا يوجد طلاب في النطاق المحدد.</td></tr>';
    } else {
      stdTbody.innerHTML = students.map((st, idx) => {
        const log = appData.dailyLogs.find((x) => x.studentId === st.id && x.date === date) || {};
        const status = log.status || '';
        if (status === 'present') p++;
        else if (status === 'absent') a++;
        else if (status === 'late') l++;
        else if (status === 'excused') ex++;
        const stats = getStudentAttendanceStats(st.id, fromDate, toDate);
        totalCumulativeAbsent += stats.absent;
        const cir = getCircleById(st.circleId);
        const dis = isReadOnlyStudents ? 'disabled' : '';
        const absTip = stats.absentDates && stats.absentDates.length > 0 ? `تواريخ الغياب: ${stats.absentDates.join(' ، ')}` : 'لا يوجد غياب مسجل';
        return `
          <tr>
            <td><input type="checkbox" class="att-std-cb" value="${escapeHtml(st.id)}" data-absent="${stats.absent}" data-attended="${stats.attendedDays}"></td>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(st.name)}</strong></td>
            <td>${escapeHtml(cir ? cir.name : 'غير مسند')}</td>
            <td>
              <div class="att-btn-group">
                <button type="button" ${dis} class="att-btn present ${status === 'present' ? 'active' : ''}" onclick="setStudentAttendance('${st.id}','${date}','present')">حاضر</button>
                <button type="button" ${dis} class="att-btn absent ${status === 'absent' ? 'active' : ''}" onclick="setStudentAttendance('${st.id}','${date}','absent')">غائب</button>
                <button type="button" ${dis} class="att-btn late ${status === 'late' ? 'active' : ''}" onclick="setStudentAttendance('${st.id}','${date}','late')">متأخر</button>
                <button type="button" ${dis} class="att-btn excused ${status === 'excused' ? 'active' : ''}" onclick="setStudentAttendance('${st.id}','${date}','excused')">مستأذن</button>
              </div>
            </td>
            <td><span class="badge badge-success">${stats.attendedDays} يوم</span></td>
            <td><span class="badge badge-gold">${stats.attendancePoints} نقطة</span></td>
            <td><span class="badge ${stats.absent > 0 ? 'badge-danger' : 'badge-info'}" title="${escapeHtml(absTip)}" style="cursor:help;">${stats.absent}</span></td>
            <td style="text-align:center;">
              <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCertificateWhatsApp('attendance_students','${st.id}',${idx + 1},'${circleFilter}')" title="معاينة وإرسال شهادة شكر PDF"><i class="fab fa-whatsapp"></i> شهادة PDF</button>
            </td>
          </tr>
        `;
      }).join('');
    }
    document.getElementById('att-quick-stats').innerHTML = `
      <span class="badge badge-success">حاضر (${escapeHtml(formatHijriDate(date, true))}): ${p}</span>
      <span class="badge badge-danger">غائب: ${a}</span>
      <span class="badge badge-warning">متأخر: ${l}</span>
      <span class="badge badge-info" title="مجموع أيام الغياب المسجلة في جميع التواريخ">إجمالي الغياب التراكمي: ${totalCumulativeAbsent}</span>
    `;

    // 2) حضور المعلمين
    const teachers = getAccessibleTeachers();
    const tchTbody = document.getElementById('att-teachers-tbody');
    const isTchLocked = isTeacherAttEditLocked();
    const tDis = isTchLocked ? 'disabled' : '';
    let tp = 0, ta = 0, tl = 0, tex = 0;
    if (teachers.length === 0) {
      tchTbody.innerHTML = '<tr><td colspan="9" class="empty-state"><i class="fas fa-chalkboard-teacher"></i>لا يوجد معلمون في نطاق صلاحيتك.</td></tr>';
    } else {
      tchTbody.innerHTML = teachers.map((t, idx) => {
        const log = appData.teacherLogs.find((x) => x.id === `${t.id}_${date}`) || {};
        const status = log.status || '';
        if (status === 'present') tp++;
        else if (status === 'absent') ta++;
        else if (status === 'late') tl++;
        else if (status === 'excused') tex++;
        const stats = getTeacherAttendanceStats(t.id);
        const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
        const cNames = cIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || '---';
        return `
          <tr>
            <td><input type="checkbox" class="att-tch-cb" value="${escapeHtml(t.id)}" data-absent="${stats.absent}" data-attended="${stats.attendedDays}"></td>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(t.name)}</strong></td>
            <td>${escapeHtml(cNames)}</td>
            <td>
              <div class="att-btn-group">
                <button type="button" ${tDis} class="att-btn present ${status === 'present' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${date}','present')">حاضر</button>
                <button type="button" ${tDis} class="att-btn absent ${status === 'absent' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${date}','absent')">غائب</button>
                <button type="button" ${tDis} class="att-btn late ${status === 'late' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${date}','late')">متأخر</button>
                <button type="button" ${tDis} class="att-btn excused ${status === 'excused' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${date}','excused')">مستأذن</button>
              </div>
            </td>
            <td><span class="badge badge-success">${stats.attendedDays} يوم</span></td>
            <td><span class="badge ${stats.absent > 0 ? 'badge-danger' : 'badge-info'}">${stats.absent}</span></td>
            <td><input type="text" ${tDis} class="form-control" style="padding:0.3rem 0.45rem;font-size:0.8rem;" placeholder="${isTchLocked ? 'وضع الاطلاع' : 'ملاحظة...'}" value="${escapeHtml(log.notes || '')}" onchange="updateTeacherLogNote('${t.id}','${date}',this.value)"></td>
            <td style="text-align:center;">
              <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCertificateWhatsApp('attendance_teachers','${t.id}',${idx + 1},'all')" title="إرسال شهادة شكر PDF للمعلم"><i class="fab fa-whatsapp"></i> شهادة PDF</button>
            </td>
          </tr>
        `;
      }).join('');
    }
    document.getElementById('att-teachers-quick-stats').innerHTML = `
      <span class="badge badge-success">حاضر: ${tp}</span>
      <span class="badge badge-danger">غائب: ${ta}</span>
      <span class="badge badge-warning">متأخر: ${tl}</span>
      <span class="badge badge-info">مستأذن: ${tex}</span>
    `;
  };

  window.setStudentAttendance = function (studentId, date, status) {
    if (currentSession.role === 'supervisor') return showToast('صلاحية مشرف الحلقات: متابعة حضور الطلاب وتحضير المعلمين فقط', 'warning');
    if (currentSession.role === 'admin' && !adminEditMode.attendance) return showToast('أنت في وضع الاطلاع فقط — اضغط «تفعيل التعديل» أولاً', 'warning');
    if (currentSession.role !== 'admin' && date !== todayStr()) return showToast('التعامل متاح في اليوم الحالي فقط — الرجوع للأيام السابقة للمشرف العام فقط', 'warning');
    if (status === 'absent') {
      // في حال الطالب غائب لا يُقبل له درجة حفظ أو نقاط تميز في نفس اليوم
      upsertDailyLog(studentId, date, { status: 'absent', hifzScore: '', hifzGrade: '', reviewGrade: '', hifzSurah: '', reviewText: '' });
      const dayPts = getActivePointLogs().filter((p) => p.studentId === studentId && p.date === date && Number(p.points) > 0);
      dayPts.forEach((orig) => {
        appData.pointLogs.push({
          id: `rev_${orig.id}`,
          studentId: orig.studentId,
          circleId: orig.circleId || '',
          date: orig.date,
          criteriaId: 'revoke',
          criteriaName: `إلغاء بسبب الغياب: ${orig.criteriaName || ''}`,
          points: -(Number(orig.points) || 0),
          note: `REV:${orig.id}`,
          recordedBy: currentSession.userName,
          createdAt: new Date().toISOString()
        });
      });
      saveData();
    } else {
      upsertDailyLog(studentId, date, { status });
    }
    renderAttendanceTab();
  };

  window.adminEditStudentHistoryScore = function (studentId, date, rawVal) {
    if (currentSession.role !== 'admin' || !adminEditMode.attendance) return showToast('اضغط «تفعيل التعديل» أولاً', 'warning');
    if (isStudentAbsentOnDate(studentId, date)) return showToast('الطالب غائب في هذا اليوم — غيّر حالته أولاً لتعديل درجة الحفظ', 'warning');
    if (rawVal === '') {
      upsertDailyLog(studentId, date, { hifzScore: '', hifzGrade: '', reviewGrade: '' });
    } else {
      const n = Math.max(0, Math.min(10, Number(rawVal) || 0));
      const gradeLabel = n >= 9 ? 'ممتاز' : n >= 7 ? 'جيد جداً' : n >= 5 ? 'جيد' : 'يحتاج مراجعة';
      upsertDailyLog(studentId, date, { hifzScore: n, hifzGrade: `${n}/10 - ${gradeLabel}`, reviewGrade: `SCORE:${n}` });
    }
    renderAttendanceTab();
    renderHifzTab();
  };

  window.adminEditStudentHistoryStatus = function (studentId, date, status) {
    if (currentSession.role !== 'admin' || (!adminEditMode.hifz && !adminEditMode.attendance)) return showToast('اضغط «تفعيل التعديل» أولاً', 'warning');
    if (status === 'absent') {
      upsertDailyLog(studentId, date, { status: 'absent', hifzScore: '', hifzGrade: '', reviewGrade: '', hifzSurah: '', reviewText: '' });
    } else {
      upsertDailyLog(studentId, date, { status });
    }
    renderAttendanceTab();
    renderHifzTab();
  };

  function isTeacherAttEditLocked() {
    return currentSession.role === 'admin' && !adminEditMode.teachersAtt;
  }

  window.setTeacherAttendance = function (teacherId, date, status) {
    if (isTeacherAttEditLocked()) return showToast('أنت في وضع الاطلاع فقط — اضغط «تفعيل التعديل» أولاً', 'warning');
    if (currentSession.role !== 'admin' && date !== todayStr()) return showToast('التعامل متاح في اليوم الحالي فقط — الرجوع للأيام السابقة للمشرف العام فقط', 'warning');
    upsertTeacherLog(teacherId, date, { status });
    renderAttendanceTab();
    renderTeachersAttendanceTab();
  };

  window.updateTeacherLogNote = function (teacherId, date, notes) {
    if (isTeacherAttEditLocked()) return showToast('أنت في وضع الاطلاع فقط — اضغط «تفعيل التعديل» أولاً', 'warning');
    if (currentSession.role !== 'admin' && date !== todayStr()) return;
    upsertTeacherLog(teacherId, date, { notes });
  };

  // =========================================================================
  // 9.5 تبويب حضور المعلمين المستقل (متابعة + سجل كامل لكل معلم + فترة من-إلى + طباعة + شهادة PDF واتساب)
  // =========================================================================
  function buildTeacherHistoryHtml(teacherId, fromDate, toDate, forPrint) {
    const t = appData.teachers.find((x) => x.id === teacherId);
    if (!t) return { html: '', title: 'سجل حضور المعلم' };
    const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
    const cNames = cIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || '---';
    const periodText = getPeriodLabel(fromDate, toDate);
    const stats = getTeacherAttendanceStats(t.id, fromDate, toDate);

    const logs = appData.teacherLogs
      .filter((l) => l && l.teacherId === t.id && (!fromDate || l.date >= fromDate) && (!toDate || l.date <= toDate))
      .slice()
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const canEditTchHist = !forPrint && (currentSession.role !== 'admin' || adminEditMode.teachersAtt);
    const rowsHtml = logs.length === 0
      ? '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:1.2rem;">لا توجد سجلات حضور لهذا المعلم في الفترة المحددة.</td></tr>'
      : logs.map((l, i) => {
          let stCell = forPrint
            ? (l.status === 'present' ? 'حاضر' : l.status === 'absent' ? 'غائب' : l.status === 'late' ? 'متأخر' : l.status === 'excused' ? 'مستأذن' : '---')
            : translateStatus(l.status);
          if (canEditTchHist && currentSession.role === 'admin') {
            stCell = `
              <div class="att-btn-group">
                <button type="button" class="att-btn present ${l.status === 'present' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${l.date}','present')">حاضر</button>
                <button type="button" class="att-btn absent ${l.status === 'absent' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${l.date}','absent')">غائب</button>
                <button type="button" class="att-btn late ${l.status === 'late' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${l.date}','late')">متأخر</button>
                <button type="button" class="att-btn excused ${l.status === 'excused' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${l.date}','excused')">مستأذن</button>
              </div>
            `;
          }
          return `
            <tr>
              <td>${i + 1}</td>
              <td><strong>${escapeHtml(formatHijriDate(l.date, false))}</strong></td>
              <td>${formatArabicWeekday(l.date)}</td>
              <td>${stCell}</td>
              <td>${escapeHtml(l.recordedBy || '---')}</td>
              <td>${escapeHtml(l.notes || '---')}</td>
            </tr>
          `;
        }).join('');

    const headerActions = forPrint ? '' : `
      <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCertificateWhatsApp('attendance_teachers','${t.id}',1,'all')"><i class="fab fa-whatsapp"></i> إرسال شهادة شكر PDF واتساب</button>
        <button type="button" class="btn btn-sm btn-primary" onclick="openTabPrintPreview('teachers_att')"><i class="fas fa-print"></i> معاينة وطباعة سجل المعلم</button>
        <button type="button" class="btn btn-sm btn-outline" onclick="clearTabHistoryFilter('tatt')"><i class="fas fa-arrow-right"></i> العودة لجميع المعلمين</button>
      </div>
    `;

    const body = `
      ${forPrint ? `
        <div class="kpi-strip">
          <div class="kpi-box"><span>المعلم</span><strong>${escapeHtml(t.name)}</strong></div>
          <div class="kpi-box"><span>الحلقة</span><strong>${escapeHtml(cNames)}</strong></div>
          <div class="kpi-box"><span>الحضور</span><strong>${stats.present}</strong></div>
          <div class="kpi-box"><span>التأخر</span><strong>${stats.late}</strong></div>
          <div class="kpi-box"><span>الاستئذان</span><strong>${stats.excused}</strong></div>
          <div class="kpi-box"><span>الغياب</span><strong>${stats.absent}</strong></div>
        </div>
        <p style="font-size:12px;font-weight:700;color:#475569;margin-bottom:8px;">${escapeHtml(periodText)}</p>
      ` : `
        <div class="student-history-card">
          <div class="student-history-head">
            <div>
              <h3 style="color:var(--secondary);font-size:1.05rem;font-weight:900;"><i class="fas fa-chalkboard-teacher" style="color:var(--primary);"></i> سجل الحضور الكامل للمعلم: ${escapeHtml(t.name)}</h3>
              <div style="font-size:0.82rem;color:var(--text-muted);font-weight:700;margin-top:2px;">الحلقة: ${escapeHtml(cNames)} • ${escapeHtml(periodText)}</div>
            </div>
            ${headerActions}
          </div>
          <div style="display:flex;gap:0.55rem;flex-wrap:wrap;margin-bottom:0.85rem;">
            <span class="badge badge-success">حاضر: ${stats.present} يوم</span>
            <span class="badge badge-warning">متأخر: ${stats.late} يوم</span>
            <span class="badge badge-info">مستأذن: ${stats.excused} يوم</span>
            <span class="badge badge-danger">غائب: ${stats.absent} يوم</span>
          </div>
      `}
      <div class="table-responsive">
        <table>
          <thead><tr><th>#</th><th>التاريخ</th><th>اليوم</th><th>الحالة</th><th>بواسطة</th><th>ملاحظات</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${forPrint ? '' : '</div>'}
    `;
    return { html: body, title: `سجل حضور المعلم — ${t.name}` };
  }

  window.selectTeacherForHistory = function (teacherId) {
    const sel = document.getElementById('tatt-teacher-filter');
    if (sel) sel.value = teacherId;
    renderTeachersAttendanceTab();
  };

  window.renderTeachersAttendanceTab = function () {
    // إظهار أزرار مسح جميع البيانات للمشرف العام فقط
    document.querySelectorAll('.btn-admin-wipe').forEach((btn) => {
      btn.style.display = currentSession.role === 'admin' ? 'inline-flex' : 'none';
    });

    applyDesktopDateRestrictions();
    const today = todayStr();
    const dateEl = document.getElementById('tatt-date-input');
    if (dateEl && !dateEl.value) dateEl.value = today;
    const date = currentSession.role === 'admin' ? ((dateEl && dateEl.value) || today) : today;
    const isLocked = isTeacherAttEditLocked();

    // تحديث شريط تاريخ اليوم الهجري في أعلى تبويب حضور المعلمين تلقائياً كل يوم
    const todayBanner = document.getElementById('tatt-today-banner-label');
    if (todayBanner) {
      const isToday = date === today;
      todayBanner.innerHTML = `<i class="fas fa-calendar-day"></i> حضور المعلمين — ${escapeHtml(formatHijriDate(date, true))}${isToday ? ' (اليوم)' : ''}`;
    }

    const markAllBtn = document.getElementById('btn-tatt-mark-all');
    if (markAllBtn) markAllBtn.style.display = isLocked ? 'none' : 'inline-flex';

    const teachers = getAccessibleTeachers();
    const sel = document.getElementById('tatt-teacher-filter');
    let selectedTeacherId = 'all';
    if (sel) {
      const prev = sel.value || 'all';
      sel.innerHTML = '<option value="all">جميع المعلمين</option>' +
        teachers.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('');
      if (prev !== 'all' && Array.from(sel.options).some((o) => o.value === prev)) {
        sel.value = prev;
        selectedTeacherId = prev;
      } else {
        sel.value = 'all';
      }
    }

    const fromDate = (document.getElementById('tatt-from-date') || {}).value || '';
    const toDate = (document.getElementById('tatt-to-date') || {}).value || '';
    const periodPill = document.getElementById('tatt-period-pill');
    if (periodPill) {
      const scopeTxt = selectedTeacherId === 'all' ? 'جميع المعلمين' : ((teachers.find((x) => x.id === selectedTeacherId) || {}).name || 'معلم محدد');
      periodPill.textContent = `${scopeTxt} • ${getPeriodLabel(fromDate, toDate)}`;
    }

    let sumP = 0, sumL = 0, sumE = 0, sumA = 0;
    const statsList = teachers.map((t) => {
      const st = getTeacherAttendanceStats(t.id, fromDate, toDate);
      if (selectedTeacherId === 'all' || selectedTeacherId === t.id) {
        sumP += st.present;
        sumL += st.late;
        sumE += st.excused;
        sumA += st.absent;
      }
      return { teacher: t, stats: st };
    });

    const kpP = document.getElementById('tatt-kpi-present');
    const kpL = document.getElementById('tatt-kpi-late');
    const kpE = document.getElementById('tatt-kpi-excused');
    const kpA = document.getElementById('tatt-kpi-absent');
    if (kpP) kpP.textContent = sumP;
    if (kpL) kpL.textContent = sumL;
    if (kpE) kpE.textContent = sumE;
    if (kpA) kpA.textContent = sumA;

    const histBox = document.getElementById('tatt-teacher-history-box');
    const tblWrap = document.getElementById('tatt-table-wrap');
    if (selectedTeacherId && selectedTeacherId !== 'all') {
      if (histBox) {
        histBox.innerHTML = buildTeacherHistoryHtml(selectedTeacherId, fromDate, toDate, false).html;
        histBox.style.display = 'block';
      }
      if (tblWrap) tblWrap.style.display = 'none';
    } else {
      if (histBox) { histBox.innerHTML = ''; histBox.style.display = 'none'; }
      if (tblWrap) tblWrap.style.display = '';
    }

    const tbody = document.getElementById('tatt-tbody');
    if (!tbody) return;
    if (statsList.length === 0) {
      tbody.innerHTML = '<tr><td colspan="11" class="empty-state"><i class="fas fa-chalkboard-teacher"></i>لا يوجد معلمون مضافون حالياً.</td></tr>';
      return;
    }

    const dis = isLocked ? 'disabled' : '';
    tbody.innerHTML = statsList.map((item, idx) => {
      const t = item.teacher;
      const stats = item.stats;
      const log = appData.teacherLogs.find((x) => x.id === `${t.id}_${date}`) || {};
      const status = log.status || '';
      const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
      const cNames = cIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || '---';
      return `
        <tr>
          <td><input type="checkbox" class="tatt-cb" value="${escapeHtml(t.id)}" data-absent="${stats.absent}" data-attended="${stats.attendedDays}"></td>
          <td>${idx + 1}</td>
          <td><strong>${escapeHtml(t.name)}</strong></td>
          <td>${escapeHtml(cNames)}</td>
          <td>
            <div class="att-btn-group">
              <button type="button" ${dis} class="att-btn present ${status === 'present' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${date}','present')">حاضر</button>
              <button type="button" ${dis} class="att-btn absent ${status === 'absent' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${date}','absent')">غائب</button>
              <button type="button" ${dis} class="att-btn late ${status === 'late' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${date}','late')">متأخر</button>
              <button type="button" ${dis} class="att-btn excused ${status === 'excused' ? 'active' : ''}" onclick="setTeacherAttendance('${t.id}','${date}','excused')">مستأذن</button>
            </div>
          </td>
          <td><span class="badge badge-success">${stats.present}</span></td>
          <td><span class="badge badge-warning">${stats.late}</span></td>
          <td><span class="badge badge-info">${stats.excused}</span></td>
          <td><span class="badge ${stats.absent > 0 ? 'badge-danger' : 'badge-info'}">${stats.absent}</span></td>
          <td><input type="text" ${dis} class="form-control" style="padding:0.3rem 0.45rem;font-size:0.8rem;" placeholder="${isLocked ? 'وضع الاطلاع' : 'ملاحظة...'}" value="${escapeHtml(log.notes || '')}" onchange="updateTeacherLogNote('${t.id}','${date}',this.value)"></td>
          <td style="text-align:center;white-space:nowrap;">
            ${currentSession.role === 'admin' ? `<button type="button" class="btn btn-sm btn-outline" onclick="selectTeacherForHistory('${t.id}')" title="عرض سجل المعلم الكامل"><i class="fas fa-history"></i></button>` : ''}
            <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCertificateWhatsApp('attendance_teachers','${t.id}',${idx + 1},'all')" title="إرسال شهادة شكر PDF للمعلم واتساب"><i class="fab fa-whatsapp"></i> شهادة PDF</button>
          </td>
        </tr>
      `;
    }).join('');
  };

  window.markAllTeachersPresentFromTab = function () {
    if (isTeacherAttEditLocked()) return showToast('أنت في وضع الاطلاع فقط — اضغط «تفعيل التعديل» أولاً', 'warning');
    const date = currentSession.role === 'admin' ? (document.getElementById('tatt-date-input').value || todayStr()) : todayStr();
    const list = getAccessibleTeachers();
    if (list.length === 0) return showToast('لا يوجد معلمون', 'warning');
    list.forEach((t) => upsertTeacherLog(t.id, date, { status: 'present' }));
    renderTeachersAttendanceTab();
    renderAttendanceTab();
    showToast(`تم تحضير ${list.length} معلماً كـ حاضر`, 'success');
  };

  window.selectDisciplinedTeachersFromTab = function () {
    let cnt = 0;
    document.querySelectorAll('.tatt-cb').forEach((cb) => {
      const ok = Number(cb.getAttribute('data-absent')) === 0 && Number(cb.getAttribute('data-attended')) > 0;
      cb.checked = ok;
      if (ok) cnt++;
    });
    showToast(cnt > 0 ? `تم تحديد ${cnt} معلماً منضبطاً (صفر غياب)` : 'لم يُسجل حضور للمعلمين بعد', cnt > 0 ? 'success' : 'info');
  };

  window.markAllStudentsPresent = function () {
    const circleFilter = document.getElementById('att-circle-select').value || 'all';
    const date = currentSession.role === 'admin' ? (document.getElementById('att-date-input').value || todayStr()) : todayStr();
    const list = getAccessibleStudents(circleFilter);
    if (list.length === 0) return showToast('لا يوجد طلاب في النطاق المحدد', 'warning');
    list.forEach((s) => upsertDailyLog(s.id, date, { status: 'present' }));
    renderAttendanceTab();
    showToast(`تم تحضير ${list.length} طالباً كـ حاضر (+10 نقاط لكل طالب)`, 'success');
  };

  window.markAllTeachersPresent = function () {
    if (isTeacherAttEditLocked()) return showToast('أنت في وضع الاطلاع فقط — اضغط «تفعيل التعديل» أولاً', 'warning');
    const date = currentSession.role === 'admin' ? (document.getElementById('att-date-input').value || todayStr()) : todayStr();
    const list = getAccessibleTeachers();
    if (list.length === 0) return showToast('لا يوجد معلمون', 'warning');
    list.forEach((t) => upsertTeacherLog(t.id, date, { status: 'present' }));
    renderAttendanceTab();
    showToast(`تم تحضير ${list.length} معلماً كـ حاضر`, 'success');
  };

  window.selectDisciplinedStudents = function () {
    let cnt = 0;
    document.querySelectorAll('.att-std-cb').forEach((cb) => {
      const ok = Number(cb.getAttribute('data-absent')) === 0 && Number(cb.getAttribute('data-attended')) > 0;
      cb.checked = ok;
      if (ok) cnt++;
    });
    showToast(cnt > 0 ? `تم تحديد ${cnt} طالباً منضبطاً (صفر غياب)` : 'لم يُسجل حضور للطلاب بعد', cnt > 0 ? 'success' : 'info');
  };

  window.selectDisciplinedTeachers = function () {
    let cnt = 0;
    document.querySelectorAll('.att-tch-cb').forEach((cb) => {
      const ok = Number(cb.getAttribute('data-absent')) === 0 && Number(cb.getAttribute('data-attended')) > 0;
      cb.checked = ok;
      if (ok) cnt++;
    });
    showToast(cnt > 0 ? `تم تحديد ${cnt} معلماً منضبطاً (صفر غياب)` : 'لم يُسجل حضور للمعلمين بعد', cnt > 0 ? 'success' : 'info');
  };

  window.saveAttendanceAndSync = function () {
    saveData(true);
    showToast('تم الحفظ محلياً وجاري المزامنة السحابية...', 'success');
    triggerCloudSync(true);
  };

  // =========================================================================
  // 10. تبويب الحفظ (تقييم يومي من 10 + ترتيب الأوائل + شهادات PDF)
  // =========================================================================
  window.renderHifzTab = function () {
    // إظهار أزرار مسح جميع البيانات للمشرف العام فقط
    document.querySelectorAll('.btn-admin-wipe').forEach((btn) => {
      btn.style.display = currentSession.role === 'admin' ? 'inline-flex' : 'none';
    });

    applyDesktopDateRestrictions();
    const dateEl = document.getElementById('hifz-date-input');
    if (dateEl && !dateEl.value) dateEl.value = todayStr();
    const date = currentSession.role === 'admin' ? ((dateEl && dateEl.value) || todayStr()) : todayStr();
    const hifzHijri = document.getElementById('hifz-hijri-badge');
    if (hifzHijri) hifzHijri.innerHTML = `<i class="fas fa-calendar-day"></i> ${escapeHtml(formatHijriDate(date, true))}`;

    const circleFilter = (document.getElementById('hifz-circle-select') || {}).value || 'all';
    const cirObj = circleFilter !== 'all' ? getCircleById(circleFilter) : null;
    const scopeBadge = document.getElementById('hifz-scope-badge');
    if (scopeBadge) {
      scopeBadge.textContent = cirObj ? `النطاق: على مستوى حلقة (${cirObj.name})` : 'النطاق: على مستوى جميع الحلقات';
    }

    const accessibleStds = getAccessibleStudents(circleFilter);
    const selectedStudentId = populateTabStudentFilter('hifz-student-filter', accessibleStds);
    const fromDate = (document.getElementById('hifz-from-date') || {}).value || '';
    const toDate = (document.getElementById('hifz-to-date') || {}).value || '';

    const histBox = document.getElementById('hifz-student-history-box');
    const tblWrap = document.getElementById('hifz-table-wrap');
    if (selectedStudentId && selectedStudentId !== 'all') {
      if (histBox) {
        histBox.innerHTML = buildStudentHistoryHtml('hifz', selectedStudentId, fromDate, toDate, false).html;
        histBox.style.display = 'block';
      }
      if (tblWrap) tblWrap.style.display = 'none';
    } else {
      if (histBox) { histBox.innerHTML = ''; histBox.style.display = 'none'; }
      if (tblWrap) tblWrap.style.display = '';
    }

    const list = accessibleStds.map((st) => ({
      student: st,
      circleName: (getCircleById(st.circleId) || {}).name || 'غير مسند',
      todayLog: appData.dailyLogs.find((x) => x.id === `${st.id}_${date}`) || {},
      hifz: getStudentHifzStats(st.id, fromDate, toDate)
    })).sort((a, b) => b.hifz.totalScore - a.hifz.totalScore || a.student.name.localeCompare(b.student.name, 'ar'));

    const tbody = document.getElementById('hifz-tbody');
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state"><i class="fas fa-quran"></i>لا يوجد طلاب في النطاق المحدد.</td></tr>';
      return;
    }

    const isReadOnlyHifz = currentSession.role === 'admin' && !adminEditMode.hifz;
    tbody.innerHTML = list.map((item, idx) => {
      const st = item.student;
      const log = item.todayLog;
      const absentToday = log.status === 'absent';
      const todayScore = absentToday ? null : extractHifzScore(log);
      const rankCls = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : 'rank-other';
      const dis = (isReadOnlyHifz || absentToday) ? 'disabled' : '';

      let scoreOptions = '<option value="">-- الدرجة --</option>';
      for (let sc = 10; sc >= 0; sc--) {
        scoreOptions += `<option value="${sc}" ${todayScore === sc ? 'selected' : ''}>${sc} / 10</option>`;
      }

      return `
        <tr>
          <td><input type="checkbox" class="hifz-cb" value="${escapeHtml(st.id)}" data-circle="${escapeHtml(st.circleId || '')}" data-rank="${idx + 1}" data-score="${item.hifz.totalScore}"></td>
          <td><span class="rank-medal ${rankCls}">${idx + 1}</span></td>
          <td>
            <strong>${escapeHtml(st.name)}</strong>
            ${absentToday ? `<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:2px;">
              <span class="badge badge-danger" style="font-size:0.7rem;">غائب اليوم — لا يُقبل حفظ</span>
              ${(currentSession.role === 'admin' && adminEditMode.hifz) ? `<button type="button" class="btn btn-sm btn-outline" style="padding:1px 6px;font-size:0.7rem;" onclick="adminEditStudentHistoryStatus('${st.id}','${date}','present')">تحويل لحاضر</button>` : ''}
            </div>` : ''}
          </td>
          <td>${escapeHtml(item.circleName)}</td>
          <td>
            <input type="text" ${dis} class="form-control" style="padding:0.32rem 0.5rem;font-size:0.82rem;width:100%;" placeholder="${absentToday ? 'غائب اليوم' : 'مثال: النبأ 1-15'}"
              value="${absentToday ? '' : escapeHtml(log.hifzSurah || '')}"
              onchange="updateHifzField('${st.id}','${date}','hifzSurah',this.value)">
          </td>
          <td>
            <select ${dis} class="form-control" style="padding:0.32rem 0.45rem;font-size:0.84rem;font-weight:800;color:${todayScore >= 8 ? '#047857' : todayScore !== null ? '#b45309' : '#64748b'};"
              onchange="updateHifzScore('${st.id}','${date}',this.value)">
              ${scoreOptions}
            </select>
          </td>
          <td>
            <input type="text" ${dis} class="form-control" style="padding:0.32rem 0.5rem;font-size:0.82rem;width:100%;" placeholder="${absentToday ? '---' : 'المراجعة...'}"
              value="${absentToday ? '' : escapeHtml(log.reviewText || '')}"
              onchange="updateHifzField('${st.id}','${date}','reviewText',this.value)">
          </td>
          <td>
            <span class="badge badge-info" style="font-size:0.88rem;"><i class="fas fa-book-open"></i> ${item.hifz.totalScore} درجة</span>
            <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px;">المتوسط: ${item.hifz.avgScore}/10</div>
          </td>
          <td style="text-align:center;">
            <button type="button" class="btn btn-sm btn-gold-sm" onclick="sendSingleCertificateWhatsApp('hifz','${st.id}',${idx + 1},'${circleFilter}')" title="معاينة وإرسال شهادة تفوق PDF"><i class="fab fa-whatsapp"></i> شهادة PDF</button>
          </td>
        </tr>
      `;
    }).join('');
  };

  window.updateHifzField = function (studentId, date, field, value) {
    if (currentSession.role === 'admin' && !adminEditMode.hifz) return showToast('اضغط «تفعيل التعديل» أولاً', 'warning');
    if (currentSession.role !== 'admin' && date !== todayStr()) return showToast('التعامل متاح في اليوم الحالي فقط — الرجوع للأيام السابقة للمشرف العام فقط', 'warning');
    if (isStudentAbsentOnDate(studentId, date)) return showToast('الطالب غائب في هذا اليوم ولا يُقبل رصد حفظ له!', 'error');
    const patch = {};
    patch[field] = value;
    upsertDailyLog(studentId, date, patch);
  };

  window.updateHifzScore = function (studentId, date, rawVal) {
    if (currentSession.role === 'admin' && !adminEditMode.hifz) return showToast('اضغط «تفعيل التعديل» أولاً', 'warning');
    if (currentSession.role !== 'admin' && date !== todayStr()) return showToast('التعامل متاح في اليوم الحالي فقط — الرجوع للأيام السابقة للمشرف العام فقط', 'warning');
    if (isStudentAbsentOnDate(studentId, date)) {
      renderHifzTab();
      return showToast('الطالب غائب في هذا اليوم ولا يُقبل إدخال درجة حفظ له!', 'error');
    }
    if (rawVal === '') {
      upsertDailyLog(studentId, date, { hifzScore: '', hifzGrade: '', reviewGrade: '' });
    } else {
      const n = Math.max(0, Math.min(10, Number(rawVal) || 0));
      const gradeLabel = n >= 9 ? 'ممتاز' : n >= 7 ? 'جيد جداً' : n >= 5 ? 'جيد' : 'يحتاج مراجعة';
      upsertDailyLog(studentId, date, { hifzScore: n, hifzGrade: `${n}/10 - ${gradeLabel}`, reviewGrade: `SCORE:${n}` });
    }
    renderHifzTab();
  };

  // =========================================================================
  // 11. تبويب نقاط التحفيز (كل نقطة تميز = 5 نقاط + تحديد الـ 5 الأوائل)
  // =========================================================================
  window.renderPointsTab = function () {
    const circleFilter = (document.getElementById('pts-circle-select') || {}).value || 'all';
    const cirObj = circleFilter !== 'all' ? getCircleById(circleFilter) : null;
    const scopeBadge = document.getElementById('pts-scope-badge');
    if (scopeBadge) {
      scopeBadge.textContent = cirObj ? `النطاق: على مستوى حلقة (${cirObj.name})` : 'النطاق: المتميزون على مستوى جميع الحلقات';
    }

    const accessibleStds = getAccessibleStudents(circleFilter);
    const selectedStudentId = populateTabStudentFilter('pts-student-filter', accessibleStds);
    const fromDate = (document.getElementById('pts-from-date') || {}).value || '';
    const toDate = (document.getElementById('pts-to-date') || {}).value || '';

    const histBox = document.getElementById('pts-student-history-box');
    const tblWrap = document.getElementById('pts-table-wrap');
    if (selectedStudentId && selectedStudentId !== 'all') {
      if (histBox) {
        histBox.innerHTML = buildStudentHistoryHtml('points', selectedStudentId, fromDate, toDate, false).html;
        histBox.style.display = 'block';
      }
      if (tblWrap) tblWrap.style.display = 'none';
    } else {
      if (histBox) { histBox.innerHTML = ''; histBox.style.display = 'none'; }
      if (tblWrap) tblWrap.style.display = '';
    }

    const students = accessibleStds
      .map((s) => ({ student: s, circleName: (getCircleById(s.circleId) || {}).name || 'غير مسند', points: getStudentMotivationPoints(s.id, fromDate, toDate) }))
      .sort((a, b) => b.points - a.points || a.student.name.localeCompare(b.student.name, 'ar'));

    const total = students.reduce((acc, x) => acc + x.points, 0);
    document.getElementById('pts-circle-total-badge').textContent = `إجمالي نقاط التحفيز: ${total} نقطة`;

    const isReadOnlyPts = currentSession.role === 'admin' && !adminEditMode.points;
    const today = todayStr();
    const tbody = document.getElementById('pts-students-tbody');
    if (students.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><i class="fas fa-star"></i>لا يوجد طلاب في النطاق المحدد.</td></tr>';
    } else {
      tbody.innerHTML = students.map((item, idx) => {
        const rankCls = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : 'rank-other';
        const absentToday = isStudentAbsentOnDate(item.student.id, today);
        const todayPt = getActivePointLogs().find((p) => p.studentId === item.student.id && p.date === today && Number(p.points) > 0);
        let controlsHtml = '';
        if (absentToday) {
          controlsHtml = '<span class="badge badge-danger">غائب اليوم — لا يُقبل منح نقاط تميز</span>';
        } else if (isReadOnlyPts) {
          controlsHtml = todayPt
            ? `<span class="badge badge-success">✓ تميز اليوم: ${escapeHtml(todayPt.criteriaName)} (+${todayPt.points})</span>`
            : '<span style="font-size:0.8rem;color:var(--text-muted);font-weight:700;">🔒 وضع الاطلاع (اضغط «تفعيل التعديل» لإضافة نقاط)</span>';
        } else {
          controlsHtml = appData.pointCriteria.map((c) => `
            <button type="button" class="criteria-chip" onclick="awardQuickPoints('${item.student.id}','${c.id}')">
              <span style="color:#b45309;">+${Number(c.points) || DEFAULT_MOTIVATION_POINTS}</span>
              <span>${escapeHtml(c.name)}</span>
            </button>
          `).join(' ');
        }
        return `
          <tr>
            <td><input type="checkbox" class="pts-cb" value="${escapeHtml(item.student.id)}" data-circle="${escapeHtml(item.student.circleId || '')}" data-rank="${idx + 1}" data-score="${item.points}"></td>
            <td><span class="rank-medal ${rankCls}">${idx + 1}</span></td>
            <td>
              <strong>${escapeHtml(item.student.name)}</strong>
              ${todayPt ? `<span class="badge badge-success" style="margin-right:6px;font-size:0.72rem;">⭐ ${escapeHtml(todayPt.criteriaName)}</span>` : ''}
            </td>
            <td>${escapeHtml(item.circleName)}</td>
            <td><span class="badge badge-gold" style="font-size:0.92rem;"><i class="fas fa-star"></i> ${item.points}</span></td>
            <td><div style="display:flex;gap:4px;flex-wrap:wrap;">${controlsHtml}</div></td>
            <td style="text-align:center;white-space:nowrap;">
              <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCertificateWhatsApp('points','${item.student.id}',${idx + 1},'${circleFilter}')" title="معاينة وإرسال شهادة تميز PDF"><i class="fab fa-whatsapp"></i></button>
              <button type="button" class="btn btn-sm btn-outline" onclick="openStudentProfile('${item.student.id}')" title="سجل الطالب"><i class="fas fa-history"></i></button>
            </td>
          </tr>
        `;
      }).join('');
    }

    const allowedSet = new Set(getAccessibleCircles().map((c) => c.id));
    const recent = getActivePointLogs()
      .filter((p) => {
        if (currentSession.allowedCircleIds !== null && !allowedSet.has(p.circleId)) return false;
        if (selectedStudentId && selectedStudentId !== 'all' && p.studentId !== selectedStudentId) return false;
        if (fromDate && p.date && p.date < fromDate) return false;
        if (toDate && p.date && p.date > toDate) return false;
        return true;
      })
      .slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 40);

    document.getElementById('pts-recent-logs-tbody').innerHTML = recent.length === 0
      ? '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1rem;">لم تُسجل حركات نقاط بعد.</td></tr>'
      : recent.map((p) => {
          const st = appData.students.find((s) => s.id === p.studentId);
          const cir = getCircleById(p.circleId);
          const isNeg = Number(p.points) < 0;
          return `
            <tr>
              <td>${escapeHtml(formatHijriDate(p.date, true))}</td>
              <td><strong>${escapeHtml(st ? st.name : '---')}</strong></td>
              <td>${escapeHtml(cir ? cir.name : '---')}</td>
              <td>${escapeHtml(p.criteriaName || p.note || 'نقاط تميز')}</td>
              <td><span class="badge ${isNeg ? 'badge-danger' : 'badge-gold'}">${isNeg ? p.points : '+' + p.points}</span></td>
              <td>${escapeHtml(p.recordedBy || '---')}</td>
              <td><button type="button" class="btn btn-sm btn-danger" onclick="deletePointLog('${p.id}')"><i class="fas fa-trash"></i></button></td>
            </tr>
          `;
        }).join('');
  };

  window.awardQuickPoints = function (studentId, criteriaId) {
    if (currentSession.role === 'admin' && !adminEditMode.points) return showToast('اضغط «تفعيل التعديل» أولاً لتعديل النقاط', 'warning');
    const st = appData.students.find((s) => s.id === studentId);
    const crit = appData.pointCriteria.find((c) => c.id === criteriaId);
    if (!st || !crit) return;
    const today = todayStr();
    if (isStudentAbsentOnDate(st.id, today)) {
      return showToast(`الطالب ${st.name} مسجل غائب اليوم ولا يمكن منحه نقاط تميز!`, 'error');
    }
    if (currentSession.role === 'teacher') {
      const alreadyToday = getActivePointLogs().find((p) => p.studentId === st.id && p.date === today && Number(p.points) > 0);
      if (alreadyToday) {
        return showToast(`تم منح الطالب ${st.name} نقطة تميز اليوم بالفعل (${alreadyToday.criteriaName}). يمكنك حذفها من السجل أدناه ثم إضافة غيرها.`, 'warning');
      }
    }
    const pts = Number(crit.points) || DEFAULT_MOTIVATION_POINTS;
    appData.pointLogs.push({
      id: generateId('pt'),
      studentId: st.id,
      circleId: st.circleId || '',
      date: today,
      criteriaId: crit.id,
      criteriaName: crit.name,
      points: pts,
      note: '',
      recordedBy: currentSession.userName,
      createdAt: new Date().toISOString()
    });
    saveData();
    renderPointsTab();
    showToast(`تم منح +${pts} نقاط للطالب ${st.name} (${crit.name})`, 'success');
  };

  window.openCustomPointsModal = function () {
    if (currentSession.role === 'admin' && !adminEditMode.points) return showToast('اضغط «تفعيل التعديل» أولاً', 'warning');
    const cFilter = (document.getElementById('pts-circle-select') || {}).value || 'all';
    const list = getAccessibleStudents(cFilter);
    document.getElementById('cpts-student').innerHTML = list.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
    document.getElementById('cpts-value').value = 5;
    document.getElementById('cpts-reason').value = '';
    openModal('modal-custom-points');
  };

  window.submitCustomPoints = function () {
    const studentId = document.getElementById('cpts-student').value;
    const pts = parseInt(document.getElementById('cpts-value').value, 10);
    const reason = (document.getElementById('cpts-reason').value || '').trim() || 'نقاط تميز';
    if (!studentId || isNaN(pts) || pts === 0) return showToast('أدخل بيانات صحيحة', 'warning');
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    if (pts > 0 && isStudentAbsentOnDate(st.id, todayStr())) {
      return showToast(`الطالب ${st.name} غائب اليوم ولا يمكن منحه نقاط تميز!`, 'error');
    }
    appData.pointLogs.push({
      id: generateId('pt'),
      studentId: st.id,
      circleId: st.circleId || '',
      date: todayStr(),
      criteriaId: 'custom',
      criteriaName: reason,
      points: pts,
      note: reason,
      recordedBy: currentSession.userName,
      createdAt: new Date().toISOString()
    });
    saveData();
    closeModal('modal-custom-points');
    renderPointsTab();
    showToast(`تم اعتماد (${pts > 0 ? '+' + pts : pts}) نقطة للطالب ${st.name}`, 'success');
  };

  window.deletePointLog = async function (id) {
    if (currentSession.role === 'admin' && !adminEditMode.points) return showToast('اضغط «تفعيل التعديل» أولاً لحذف النقاط', 'warning');
    if (!(await appConfirm('حذف حركة النقاط هذه؟', 'حذف نقطة تميز'))) return;
    const orig = appData.pointLogs.find((p) => p.id === id);
    if (orig) {
      appData.pointLogs.push({
        id: `rev_${orig.id}`,
        studentId: orig.studentId,
        circleId: orig.circleId || '',
        date: orig.date || todayStr(),
        criteriaId: 'revoke',
        criteriaName: `إلغاء: ${orig.criteriaName || ''}`,
        points: -(Number(orig.points) || 0),
        note: `REV:${orig.id}`,
        recordedBy: currentSession.userName,
        createdAt: new Date().toISOString()
      });
    }
    saveData();
    renderPointsTab();
    showToast('تم حذف نقطة التميز وتحديث الرصيد', 'info');
  };

  window.openCriteriaModal = function () {
    renderCriteriaEditor();
    openModal('modal-criteria');
  };

  function renderCriteriaEditor() {
    document.getElementById('criteria-editor-list').innerHTML = appData.pointCriteria.map((c, i) => `
      <div style="display:flex;gap:0.5rem;align-items:center;">
        <input type="text" class="form-control" style="flex:1;" value="${escapeHtml(c.name)}" onchange="updateCriterion(${i},'name',this.value)">
        <input type="number" class="form-control" style="width:85px;" value="${c.points}" onchange="updateCriterion(${i},'points',Number(this.value))">
        <button type="button" class="btn btn-sm btn-danger" onclick="removeCriterion(${i})"><i class="fas fa-trash"></i></button>
      </div>
    `).join('');
  }
  window.updateCriterion = function (i, f, v) { if (appData.pointCriteria[i]) { appData.pointCriteria[i][f] = v; saveData(); renderPointsTab(); } };
  window.removeCriterion = function (i) { appData.pointCriteria.splice(i, 1); saveData(); renderCriteriaEditor(); renderPointsTab(); };
  window.addPointCriterion = function () {
    const name = (document.getElementById('new-crit-name').value || '').trim();
    const pts = parseInt(document.getElementById('new-crit-points').value, 10) || 5;
    if (!name) return showToast('أدخل اسم المعيار', 'warning');
    appData.pointCriteria.push({ id: generateId('crit'), name, points: pts, color: '#047857' });
    document.getElementById('new-crit-name').value = '';
    saveData();
    renderCriteriaEditor();
    renderPointsTab();
  };

  // =========================================================================
  // 12. تبويب التميز الشامل (الحضور×5 + الحفظ من 10 + التحفيز×5)
  // =========================================================================
  window.renderExcellenceTab = function () {
    const circleFilter = (document.getElementById('exc-circle-select') || {}).value || 'all';
    const cirObj = circleFilter !== 'all' ? getCircleById(circleFilter) : null;
    const scopeBadge = document.getElementById('exc-scope-badge');
    if (scopeBadge) {
      scopeBadge.textContent = cirObj ? `الترتيب على مستوى حلقة: ${cirObj.name}` : 'الترتيب على مستوى جميع الحلقات';
    }

    const accessibleStds = getAccessibleStudents(circleFilter);
    const selectedStudentId = populateTabStudentFilter('exc-student-filter', accessibleStds);
    const fromDate = (document.getElementById('exc-from-date') || {}).value || '';
    const toDate = (document.getElementById('exc-to-date') || {}).value || '';

    const histBox = document.getElementById('exc-student-history-box');
    const tblWrap = document.getElementById('exc-table-wrap');
    if (selectedStudentId && selectedStudentId !== 'all') {
      if (histBox) {
        histBox.innerHTML = buildStudentHistoryHtml('excellence', selectedStudentId, fromDate, toDate, false).html;
        histBox.style.display = 'block';
      }
      if (tblWrap) tblWrap.style.display = 'none';
    } else {
      if (histBox) { histBox.innerHTML = ''; histBox.style.display = 'none'; }
      if (tblWrap) tblWrap.style.display = '';
    }

    const list = accessibleStds.map((st) => ({
      student: st,
      circleName: (getCircleById(st.circleId) || {}).name || 'غير مسند',
      exc: getStudentExcellence(st.id, fromDate, toDate)
    })).sort((a, b) => b.exc.grandTotal - a.exc.grandTotal || a.exc.absentDays - b.exc.absentDays);

    let sumAtt = 0, sumHifz = 0, sumPts = 0, sumGrand = 0;
    list.forEach((m) => {
      sumAtt += m.exc.attendancePoints;
      sumHifz += m.exc.hifzPoints;
      sumPts += m.exc.motivationPoints;
      sumGrand += m.exc.grandTotal;
    });
    document.getElementById('exc-sum-att').textContent = sumAtt;
    document.getElementById('exc-sum-hifz').textContent = sumHifz;
    document.getElementById('exc-sum-pts').textContent = sumPts;
    document.getElementById('exc-sum-grand').textContent = sumGrand;

    const tbody = document.getElementById('exc-tbody');
    if (list.length === 0) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state"><i class="fas fa-trophy"></i>لا يوجد طلاب في النطاق المحدد.</td></tr>';
      return;
    }

    tbody.innerHTML = list.map((m, idx) => {
      const rankCls = idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : 'rank-other';
      return `
        <tr>
          <td><input type="checkbox" class="exc-cb" value="${escapeHtml(m.student.id)}" data-circle="${escapeHtml(m.student.circleId || '')}" data-rank="${idx + 1}" data-score="${m.exc.grandTotal}"></td>
          <td><span class="rank-medal ${rankCls}">${idx + 1}</span></td>
          <td><strong>${escapeHtml(m.student.name)}</strong></td>
          <td>${escapeHtml(m.circleName)}</td>
          <td><span class="badge badge-success">${m.exc.attendancePoints}</span> <small style="color:var(--text-muted);">(${m.exc.attendedDays} يوم)</small></td>
          <td><span class="badge badge-info">${m.exc.hifzPoints}</span></td>
          <td><span class="badge badge-warning">${m.exc.motivationPoints}</span></td>
          <td><span class="badge badge-gold" style="font-size:0.95rem;"><i class="fas fa-trophy"></i> ${m.exc.grandTotal}</span></td>
          <td style="text-align:center;">
            <button type="button" class="btn btn-sm btn-success" onclick="sendSingleCertificateWhatsApp('excellence','${m.student.id}',${idx + 1},'${circleFilter}')"><i class="fab fa-whatsapp"></i> شهادة PDF</button>
          </td>
        </tr>
      `;
    }).join('');
  };

  window.selectTopRows = function (selector, count) {
    const cbs = Array.from(document.querySelectorAll(selector));
    cbs.forEach((cb, i) => { cb.checked = i < count; });
    showToast(`تم تحديد أعلى ${Math.min(count, cbs.length)} طلاب`, 'success');
  };

  window.selectTopPerCircle = function (mode, topN) {
    const selector = mode === 'hifz' ? '.hifz-cb' : mode === 'points' ? '.pts-cb' : '.exc-cb';
    const cbs = Array.from(document.querySelectorAll(selector));
    cbs.forEach((cb) => { cb.checked = false; });
    const byCircle = {};
    cbs.forEach((cb) => {
      const cid = cb.getAttribute('data-circle') || 'none';
      if (!byCircle[cid]) byCircle[cid] = [];
      byCircle[cid].push(cb);
    });
    let totalSel = 0;
    Object.keys(byCircle).forEach((cid) => {
      byCircle[cid].sort((a, b) => Number(b.getAttribute('data-score') || 0) - Number(a.getAttribute('data-score') || 0));
      byCircle[cid].slice(0, topN).forEach((cb) => { cb.checked = true; totalSel++; });
    });
    showToast(`تم تحديد أفضل ${topN} طلاب من كل حلقة (الإجمالي: ${totalSel} طالباً)`, 'success');
  };

  // =========================================================================
  // 13. محرك الشهادات الإسلامية PDF + الإرسال الجماعي والفردي عبر الواتساب
  // =========================================================================
  function rankToArabic(rank) {
    const map = { 1: 'الأول', 2: 'الثاني', 3: 'الثالث', 4: 'الرابع', 5: 'الخامس', 6: 'السادس', 7: 'السابع', 8: 'الثامن', 9: 'التاسع', 10: 'العاشر' };
    return map[rank] || `(${rank})`;
  }

  function buildCertificateContent(category, recipient, rank, scopeMode, circleName, statsObj) {
    const centerName = appData.center.name || 'مجمع حلقات تحفيظ القرآن الكريم';
    const orgName = appData.center.organization || 'تحفيظ القرآن الكريم';
    const supervisorName = appData.center.generalSupervisor || 'المشرف العام';
    const isAllCirclesScope = scopeMode === 'all';
    const scopePhrase = isAllCirclesScope
      ? `على مستوى جميع حلقات ${centerName}`
      : `على مستوى ${circleName}`;

    let certTitle = 'شهادة شكر وتقدير';
    let badgeText = '';
    let bodyLine = '';
    let ayah = '﴿ وَفِي ذَٰلِكَ فَلْيَتَنَافَسِ الْمُتَنَافِسُونَ ﴾';
    let waMessage = '';

    if (category === 'attendance_students') {
      certTitle = 'شهادة شكر وتقدير في الانضباط والمواظبة';
      badgeText = `أيام الحضور: ${statsObj.attendedDays} يوماً — نقاط الحضور: ${statsObj.attendancePoints} نقطة`;
      bodyLine = `نظير انضباطه المميز ومواظبته المستمرة في الحضور ${scopePhrase}، محققاً رصيداً قدره <strong>${statsObj.attendancePoints} نقطة</strong> في الانضباط الحضوري.`;
      ayah = '﴿ خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ ﴾';
      waMessage = `السلام عليكم ورحمة الله وبركاته 🌿\nولي أمر الطالب المنضبط: *${recipient.name}*\n\nقال رسول الله ﷺ: «خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ».\nتتقدم إدارة *${centerName}* ببالغ الشكر والتقدير لابنكم نظير انضباطه ومواظبته في الحضور (${statsObj.attendedDays} يوماً / ${statsObj.attendancePoints} نقطة) ${scopePhrase}.\nمرفق لكم شهادة الشكر والتقدير PDF، نسأل الله أن يبارك فيه ويجعله قرة عين لكم 🤲`;
    } else if (category === 'attendance_teachers') {
      certTitle = 'شهادة شكر وتقدير لمعلم القرآن الكريم';
      badgeText = `حلقة: ${circleName} — أيام الحضور: ${statsObj.attendedDays} يوماً`;
      bodyLine = `تقديراً لجهوده المباركة وانضباطه المتميز في تعليم كتاب الله عز وجل وإشرافه على <strong>${circleName}</strong> في ${centerName}، سائلين الله أن يجزيه خير الجزاء ويجعل ذلك في موازين حسناته.`;
      ayah = '﴿ إِنَّ الَّذِينَ يَتْلُونَ كِتَابَ اللَّهِ وَأَقَامُوا الصَّلَاةَ ﴾';
      waMessage = `السلام عليكم ورحمة الله وبركاته 🌿\nفضيلة المعلم الفاضل: *${recipient.name}*\n\nقال رسول الله ﷺ: «خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ».\nتشكر إدارة *${centerName}* لكم التزامكم وانضباطكم المميز في خدمة كتاب الله بـ *${circleName}*، ونسأل الله أن يبارك في وقتكم وجهدكم.\nمرفق لكم شهادة الشكر والتقدير PDF 🤲`;
    } else if (category === 'hifz') {
      certTitle = isAllCirclesScope ? 'شهادة تفوق قرآني على مستوى جميع الحلقات' : 'شهادة تفوق في حفظ القرآن الكريم';
      badgeText = `المركز ${rankToArabic(rank)} في الحفظ — ${statsObj.hifzPoints} درجة (المتوسط ${statsObj.hifzAvg}/10)`;
      bodyLine = `وذلك لتفوقه المتميز وحصوله على <strong>المركز ${rankToArabic(rank)} في الحفظ</strong> ${scopePhrase} بمجموع <strong>${statsObj.hifzPoints} درجة</strong> في التقييم اليومي للحفظ.`;
      ayah = '﴿ وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِنْ مُدَّكِرٍ ﴾';
      waMessage = isAllCirclesScope
        ? `السلام عليكم ورحمة الله وبركاته 🌟\nولي أمر الطالب المتفوق: *${recipient.name}* (${circleName})\n\nنزفّ إليكم أجمل التهاني بمناسبة تفوق ابنكم وحصوله على *المركز ${rankToArabic(rank)} في الحفظ على مستوى جميع حلقات ${centerName}* بمجموع *${statsObj.hifzPoints} درجة*! 🏆\nقال ﷺ: «يُقالُ لصاحبِ القرآنِ اقرأْ وارتقِ ورتِّلْ كما كنتَ تُرتِّلُ في الدُّنيا».\nمرفق لكم شهادة التفوق PDF، بارك الله فيه ونفع به 🤲`
        : `السلام عليكم ورحمة الله وبركاته 🌟\nولي أمر الطالب المتميز: *${recipient.name}*\n\nنهنئكم بحصول ابنكم على *المركز ${rankToArabic(rank)} في الحفظ على مستوى ${circleName}* بمجموع *${statsObj.hifzPoints} درجة*! 📖\nمرفق لكم شهادة التفوق في الحفظ PDF، نسأل الله له دوام التوفيق والثبات على حفظ كتابه 🤲`;
    } else if (category === 'points') {
      certTitle = isAllCirclesScope ? 'شهادة تميز وتحفيز على مستوى جميع الحلقات' : 'شهادة شكر وتميز في الحلقة';
      badgeText = `المركز ${rankToArabic(rank)} في نقاط التحفيز — ${statsObj.motivationPoints} نقطة`;
      bodyLine = `وذلك لحسن خلقه وانضباطه وتفاعله المتميز وحصوله على <strong>المركز ${rankToArabic(rank)} في نقاط التحفيز</strong> ${scopePhrase} بمجموع <strong>${statsObj.motivationPoints} نقطة</strong>.`;
      ayah = '﴿ وَإِنَّكَ لَعَلَىٰ خُلُقٍ عَظِيمٍ ﴾';
      waMessage = isAllCirclesScope
        ? `السلام عليكم ورحمة الله وبركاته ⭐\nولي أمر الطالب الخلوق المتميز: *${recipient.name}* (${circleName})\n\nيسعد إدارة *${centerName}* تهنئتكم بحصول ابنكم على *المركز ${rankToArabic(rank)} في نقاط التحفيز والأخلاق والانضباط على مستوى جميع الحلقات* برصيد *${statsObj.motivationPoints} نقطة*! 🌟\nمرفق لكم شهادة التميز PDF، شكر الله لكم حسن تربيته ومتابعته 🤲`
        : `السلام عليكم ورحمة الله وبركاته ⭐\nولي أمر الطالب المتميز: *${recipient.name}*\n\nنبارك لكم حصول ابنكم على *المركز ${rankToArabic(rank)} في نقاط التحفيز على مستوى ${circleName}* برصيد *${statsObj.motivationPoints} نقطة* نظير انضباطه وحسن أدبه وهدوئه وقت الحلقة.\nمرفق لكم شهادة الشكر والتقدير PDF، بارك الله فيه 🤲`;
    } else {
      // التميز الشامل (الحضور + الحفظ + التحفيز)
      certTitle = isAllCirclesScope ? 'وسام وشهادة التميز الشامل على مستوى المجمع' : 'شهادة التميز الشامل على مستوى الحلقة';
      badgeText = `المركز ${rankToArabic(rank)} — المجموع الكلي: ${statsObj.grandTotal} نقطة (حضور ${statsObj.attendancePoints} + حفظ ${statsObj.hifzPoints} + تحفيز ${statsObj.motivationPoints})`;
      bodyLine = `وذلك لجمعه بين المواظبة وجودة الحفظ وحسن الخلق، وحصوله على <strong>المركز ${rankToArabic(rank)} في التميز الشامل</strong> ${scopePhrase} بمجموع كلي قدره <strong>${statsObj.grandTotal} نقطة</strong>.`;
      ayah = '﴿ وَفِي ذَٰلِكَ فَلْيَتَنَافَسِ الْمُتَنَافِسُونَ ﴾';
      waMessage = isAllCirclesScope
        ? `السلام عليكم ورحمة الله وبركاته 🏆\nولي أمر نجم المجمع الطالب: *${recipient.name}* (${circleName})\n\nبكل فخر وسرور تهنئكم إدارة *${centerName}* بحصول ابنكم على *المركز ${rankToArabic(rank)} في التميز الشامل على مستوى جميع حلقات المجمع* بمجموع كلي *${statsObj.grandTotal} نقطة* (الحضور: ${statsObj.attendancePoints} | الحفظ: ${statsObj.hifzPoints} | التحفيز: ${statsObj.motivationPoints})! 👑\nمرفق لكم شهادة التميز الشامل PDF، جعل الله القرآن ربيع قلبه ونور صدره 🤲`
        : `السلام عليكم ورحمة الله وبركاته 🏆\nولي أمر الطالب المتميز: *${recipient.name}*\n\nتهنئكم إدارة *${centerName}* بحصول ابنكم على *المركز ${rankToArabic(rank)} في التميز الشامل على مستوى ${circleName}* بمجموع *${statsObj.grandTotal} نقطة* (الحضور: ${statsObj.attendancePoints} | الحفظ: ${statsObj.hifzPoints} | التحفيز: ${statsObj.motivationPoints}).\nمرفق لكم شهادة التميز PDF، بارك الله فيه ونفع به 🤲`;
    }

    const logoHtml = appData.center.logo
      ? `<img src="${appData.center.logo}" style="width:74px;height:74px;object-fit:contain;border-radius:12px;border:2px solid #d97706;">`
      : `<div style="width:70px;height:70px;border-radius:14px;background:linear-gradient(135deg,#064e3b,#047857);color:#fbbf24;display:inline-flex;align-items:center;justify-content:center;font-size:32px;font-weight:900;border:2px solid #f59e0b;">📖</div>`;

    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>
      @page { size: A4 landscape; margin: 0; }
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: 'Tajawal', Tahoma, Arial, sans-serif; }
      body { width: 297mm; height: 210mm; background: #fffdf7; display: flex; align-items: center; justify-content: center; padding: 11mm; }
      .outer {
        width: 100%; height: 100%; border: 6px solid #064e3b; border-radius: 18px; padding: 7px;
        background: radial-gradient(circle at top right, rgba(251,191,36,0.12), transparent 45%),
                    radial-gradient(circle at bottom left, rgba(4,120,87,0.10), transparent 45%), #fffdf8;
      }
      .inner {
        width: 100%; height: 100%; border: 3px double #d97706; border-radius: 12px;
        padding: 18px 34px; display: flex; flex-direction: column; justify-content: space-between; text-align: center;
      }
      .top-bar { display: flex; justify-content: space-between; align-items: center; }
      .org-info { text-align: right; color: #064e3b; }
      .org-info h3 { font-size: 18px; font-weight: 900; }
      .org-info p { font-size: 13px; color: #475569; font-weight: 700; }
      .bismillah { font-size: 20px; font-weight: 800; color: #047857; margin-bottom: 4px; }
      .ayah { font-size: 16px; font-weight: 700; color: #b45309; margin-bottom: 8px; }
      .title {
        display: inline-block; background: linear-gradient(135deg, #064e3b, #047857); color: #fef3c7;
        padding: 8px 36px; border-radius: 999px; font-size: 25px; font-weight: 900;
        border: 2px solid #f59e0b; margin: 4px auto 10px;
      }
      .recipient { font-size: 32px; font-weight: 900; color: #b45309; margin: 6px 0 8px; }
      .desc { font-size: 18px; line-height: 1.85; color: #1f2937; max-width: 820px; margin: 0 auto; font-weight: 600; }
      .pill {
        display: inline-block; margin-top: 10px; padding: 7px 22px; border-radius: 10px;
        background: #fef3c7; border: 1.5px solid #f59e0b; color: #78350f; font-size: 15px; font-weight: 800;
      }
      .footer { display: flex; justify-content: space-between; align-items: flex-end; padding-top: 10px; border-top: 1.5px dashed #cbd5e1; color: #064e3b; font-size: 15px; font-weight: 800; }
    </style></head><body>
      <div class="outer"><div class="inner">
        <div class="top-bar">
          <div class="org-info"><h3>${escapeHtml(centerName)}</h3><p>${escapeHtml(orgName)}</p></div>
          <div style="text-align:center;">${logoHtml}<div class="ayah" style="margin-top:4px;">${ayah}</div></div>
          <div style="text-align:left;font-size:13px;font-weight:800;color:#064e3b;">${escapeHtml(circleName)}</div>
        </div>
        <div>
          <div class="title">${escapeHtml(certTitle)}</div>
          <p style="font-size:17px;color:#334155;font-weight:700;">تتشرف إدارة ${escapeHtml(centerName)} بتقديم هذه الشهادة إلى:</p>
          <div class="recipient">${escapeHtml(recipient.name)}</div>
          <p class="desc">${bodyLine}</p>
          <div class="pill">${escapeHtml(badgeText)}</div>
        </div>
        <div class="footer">
          <div>التاريخ: ${escapeHtml(formatHijriDate(todayStr(), true))}</div>
          <div style="color:#b45309;">نظام كتاتيب لإدارة حلقات التحفيظ</div>
          <div>المشرف العام: ${escapeHtml(supervisorName)}</div>
        </div>
      </div></div>
    </body></html>`;

    return { html, waMessage, fileName: `شهادة_${recipient.name}.pdf` };
  }

  async function sendOneCertTask(category, id, rank, scopeMode, customMessageOverride) {
    let recipient = null, phone = '', circleName = '---', statsObj = {};
    if (category === 'attendance_teachers') {
      recipient = appData.teachers.find((t) => t.id === id);
      if (!recipient) return { success: false, error: 'المعلم غير موجود' };
      phone = recipient.phone || '';
      const cIds = Array.isArray(recipient.circleIds) ? recipient.circleIds : (recipient.circleId ? [recipient.circleId] : []);
      circleName = cIds.map((cid) => (getCircleById(cid) || {}).name).filter(Boolean).join('، ') || 'حلقات المجمع';
      statsObj = getTeacherAttendanceStats(recipient.id);
    } else {
      recipient = appData.students.find((s) => s.id === id);
      if (!recipient) return { success: false, error: 'الطالب غير موجود' };
      phone = recipient.guardianPhone || '';
      circleName = (getCircleById(recipient.circleId) || {}).name || 'الحلقة';
      statsObj = getStudentExcellence(recipient.id);
    }

    if (!phone) return { success: false, error: `لا يوجد رقم جوال لـ ${recipient.name}` };

    const built = buildCertificateContent(category, recipient, rank, scopeMode, circleName, statsObj);
    const finalMsg = (customMessageOverride !== undefined && customMessageOverride !== null && String(customMessageOverride).trim())
      ? String(customMessageOverride).trim()
      : built.waMessage;

    if (window.electronAPI && window.electronAPI.renderHtmlToPdfBase64 && window.electronAPI.sendWhatsAppMessage) {
      const pdfRes = await window.electronAPI.renderHtmlToPdfBase64({ htmlContent: built.html, landscape: true });
      if (!pdfRes || !pdfRes.success || !pdfRes.base64) {
        return { success: false, error: 'تعذر توليد ملف الشهادة PDF' };
      }
      return await window.electronAPI.sendWhatsAppMessage({
        phone,
        message: finalMsg,
        attachment: { base64: pdfRes.base64, fileName: built.fileName }
      });
    }
    return { success: false, error: 'ميزة إرسال PDF عبر الواتساب تعمل في برنامج الكمبيوتر المثبت' };
  }

  function buildCertPreviewData(category, id, rank, scopeMode) {
    let recipient = null, phone = '', circleName = '---', statsObj = {};
    if (category === 'attendance_teachers') {
      recipient = appData.teachers.find((t) => t.id === id);
      if (!recipient) return null;
      phone = recipient.phone || '';
      const cIds = Array.isArray(recipient.circleIds) ? recipient.circleIds : (recipient.circleId ? [recipient.circleId] : []);
      circleName = cIds.map((cid) => (getCircleById(cid) || {}).name).filter(Boolean).join('، ') || 'حلقات البرنامج';
      statsObj = getTeacherAttendanceStats(recipient.id);
    } else {
      recipient = appData.students.find((s) => s.id === id);
      if (!recipient) return null;
      phone = recipient.guardianPhone || '';
      circleName = (getCircleById(recipient.circleId) || {}).name || 'الحلقة';
      statsObj = getStudentExcellence(recipient.id);
    }
    return {
      recipient, phone, circleName,
      built: buildCertificateContent(category, recipient, rank || 1, scopeMode || 'all', circleName, statsObj)
    };
  }

  function openWhatsAppPreviewModal(job) {
    activeWaPreviewJob = job;
    const titleEl = document.getElementById('wa-preview-title');
    const recEl = document.getElementById('wa-preview-recipients-bar');
    const scopeWrap = document.getElementById('wa-preview-scope-wrap');
    const msgEl = document.getElementById('wa-preview-message');
    const certWrap = document.getElementById('wa-preview-cert-wrap');
    const certIframe = document.getElementById('wa-preview-cert-iframe');

    titleEl.innerHTML = `<i class="fab fa-whatsapp"></i> ${escapeHtml(job.title || 'معاينة رسالة الواتساب قبل الإرسال')}`;
    recEl.innerHTML = job.recipientsSummary || '';
    msgEl.value = job.message || '';

    if (job.allowScopeSwitch) {
      scopeWrap.style.display = 'flex';
      document.querySelectorAll('input[name="wa-preview-scope"]').forEach((r) => {
        r.checked = r.value === (job.scopeMode === 'all' ? 'all' : 'circle');
      });
    } else {
      scopeWrap.style.display = 'none';
    }

    if (job.certHtml) {
      certWrap.style.display = 'block';
      certIframe.srcdoc = job.certHtml;
    } else {
      certWrap.style.display = 'none';
      certIframe.srcdoc = '';
    }
    openModal('modal-wa-preview');
  }

  window.refreshWaPreviewScope = function (newScope) {
    if (!activeWaPreviewJob || !activeWaPreviewJob.previewSample) return;
    activeWaPreviewJob.scopeMode = newScope;
    const s = activeWaPreviewJob.previewSample;
    const data = buildCertPreviewData(activeWaPreviewJob.category, s.id, s.rank, newScope);
    if (data && data.built) {
      document.getElementById('wa-preview-message').value = data.built.waMessage;
      document.getElementById('wa-preview-cert-iframe').srcdoc = data.built.html;
    }
  };

  window.printWaPreviewCert = function () {
    const iframe = document.getElementById('wa-preview-cert-iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }
  };

  window.confirmWaPreviewSend = async function () {
    const job = activeWaPreviewJob;
    if (!job) return;
    const editedMsg = document.getElementById('wa-preview-message').value;
    activeWaPreviewJob = null;
    closeModal('modal-wa-preview');

    if (job.kind === 'single_text') {
      await sendWhatsAppSafe(job.phone, editedMsg);
      return;
    }

    if (job.kind === 'single_cert') {
      showToast('جاري توليد الشهادة PDF وإرسالها عبر الواتساب...', 'info');
      const res = await sendOneCertTask(job.category, job.id, job.rank, job.scopeMode, editedMsg);
      if (res && res.success) showToast('تم إرسال الشهادة PDF مع الرسالة بنجاح ✓', 'success');
      else if (res && res.error === 'NOT_CONNECTED') showToast('واتساب غير مربوط! اربطه من الإعدادات أولاً.', 'warning');
      else showToast('تعذر الإرسال: ' + ((res && res.error) || ''), 'error');
      return;
    }

    if (job.kind === 'bulk_cert') {
      const items = job.items || [];
      cancelCertSending = false;
      const progBar = document.getElementById('cert-progress-bar');
      const progSum = document.getElementById('cert-progress-summary');
      const progLog = document.getElementById('cert-progress-log');
      progBar.style.width = '0%';
      progLog.innerHTML = '';
      openModal('modal-cert-progress');

      let sent = 0, failed = 0;
      for (let i = 0; i < items.length; i++) {
        if (cancelCertSending) {
          progLog.innerHTML += `<div style="color:#d97706;">⏹ تم إيقاف الإرسال بواسطة المستخدم.</div>`;
          break;
        }
        const it = items[i];
        progSum.textContent = `جاري تجهيز وإرسال الشهادة (${i + 1} من ${items.length}): ${it.name}`;
        // إذا عدّل المستخدم الرسالة لفرد واحد نستخدمها، وفي الجماعي نخصص لكل طالب نصه الخاص بحسب الصيغة المختارة
        const customForThis = items.length === 1 ? editedMsg : undefined;
        const res = await sendOneCertTask(job.category, it.id, it.rank, job.scopeMode, customForThis);
        if (res && res.success) {
          sent++;
          progLog.innerHTML += `<div style="color:#059669;">✅ تم إرسال شهادة PDF إلى: <strong>${escapeHtml(it.name)}</strong></div>`;
        } else {
          failed++;
          const errTxt = (res && res.error === 'NOT_CONNECTED') ? 'واتساب غير متصل!' : ((res && res.error) || 'تعذر الإرسال');
          progLog.innerHTML += `<div style="color:#dc2626;">❌ ${escapeHtml(it.name)}: ${escapeHtml(errTxt)}</div>`;
          if (res && res.error === 'NOT_CONNECTED') break;
        }
        progBar.style.width = `${Math.round(((i + 1) / items.length) * 100)}%`;
        progLog.scrollTop = progLog.scrollHeight;
        await new Promise((r) => setTimeout(r, 1800));
      }
      progSum.textContent = `اكتمل الإرسال! نجح: ${sent} | تعذر: ${failed}`;
      return;
    }

    if (job.kind === 'bulk_text' && typeof job.onConfirm === 'function') {
      await job.onConfirm(editedMsg);
    }
  };

  window.sendSingleCertificateWhatsApp = function (category, id, rank, scopeMode) {
    const data = buildCertPreviewData(category, id, rank || 1, scopeMode || 'all');
    if (!data) return showToast('تعذر العثور على بيانات المستلم', 'error');
    if (!data.phone) return showToast(`لا يوجد رقم جوال مسجل لـ ${data.recipient.name}`, 'warning');
    openWhatsAppPreviewModal({
      kind: 'single_cert',
      category,
      id,
      rank: rank || 1,
      scopeMode: scopeMode || 'all',
      allowScopeSwitch: category !== 'attendance_teachers',
      previewSample: { id, rank: rank || 1 },
      title: `معاينة الشهادة والرسالة قبل الإرسال — ${data.recipient.name}`,
      recipientsSummary: `المستلم: <strong>${escapeHtml(data.recipient.name)}</strong> | الجوال: <span dir="ltr">${escapeHtml(data.phone)}</span> | الحلقة: ${escapeHtml(data.circleName)}`,
      message: data.built.waMessage,
      certHtml: data.built.html
    });
  };

  window.cancelBulkCertSend = function () { cancelCertSending = true; };

  window.sendSelectedCertificatesWhatsApp = function (category) {
    const selectorMap = {
      attendance_students: '.att-std-cb:checked',
      attendance_teachers: '.att-tch-cb:checked',
      teachers_att_tab: '.tatt-cb:checked',
      hifz: '.hifz-cb:checked',
      points: '.pts-cb:checked',
      excellence: '.exc-cb:checked'
    };
    const scopeSelMap = {
      attendance_students: 'att-circle-select',
      attendance_teachers: null,
      teachers_att_tab: null,
      hifz: 'hifz-circle-select',
      points: 'pts-circle-select',
      excellence: 'exc-circle-select'
    };
    const effectiveCategory = category === 'teachers_att_tab' ? 'attendance_teachers' : category;
    const checked = Array.from(document.querySelectorAll(selectorMap[category] || ''));
    if (checked.length === 0) {
      return showToast('يرجى تحديد طالب/معلم واحد على الأقل (أو استخدام أزرار تحديد الأوائل) قبل الإرسال!', 'warning');
    }

    const scopeSelectId = scopeSelMap[category];
    const scopeMode = scopeSelectId ? ((document.getElementById(scopeSelectId) || {}).value || 'all') : 'all';
    const items = checked.map((cb, idx) => {
      const id = cb.value;
      const obj = effectiveCategory === 'attendance_teachers'
        ? appData.teachers.find((t) => t.id === id)
        : appData.students.find((s) => s.id === id);
      return { id, rank: Number(cb.getAttribute('data-rank')) || (idx + 1), name: obj ? obj.name : id };
    });

    const first = items[0];
    const sampleData = buildCertPreviewData(effectiveCategory, first.id, first.rank, scopeMode);
    if (!sampleData) return showToast('تعذر تجهيز معاينة الشهادة', 'error');

    openWhatsAppPreviewModal({
      kind: 'bulk_cert',
      category: effectiveCategory,
      items,
      scopeMode: scopeMode === 'all' ? 'all' : 'circle',
      allowScopeSwitch: effectiveCategory !== 'attendance_teachers',
      previewSample: first,
      title: `معاينة قبل الإرسال الجماعي (${items.length} شهادة PDF)`,
      recipientsSummary: `سيتم إرسال <strong>${items.length} شهادة PDF</strong> عبر الواتساب (نموذج المعاينة أدناه لـ: <strong>${escapeHtml(first.name)}</strong>، ولكل مستلم شهادته ورسالته باسمه ودرجته).`,
      message: sampleData.built.waMessage,
      certHtml: sampleData.built.html
    });
  };

  // =========================================================================
  // 14. ملف الطالب وروابط دخول المعلمين والمشرفين عبر الواتساب
  // =========================================================================
  window.openStudentProfile = function (studentId) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    const cir = getCircleById(st.circleId);
    const exc = getStudentExcellence(st.id);
    const logs = appData.dailyLogs.filter((l) => l.studentId === st.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

    document.getElementById('profile-modal-title').textContent = `ملف الطالب: ${st.name}`;
    document.getElementById('profile-modal-body').innerHTML = `
      <div class="grid-4" style="margin-bottom:1rem;">
        <div class="stat-card" style="padding:0.7rem;"><div class="stat-info"><h4>نقاط الحضور</h4><div class="val" style="font-size:1.3rem;">${exc.attendancePoints}</div></div></div>
        <div class="stat-card info" style="padding:0.7rem;"><div class="stat-info"><h4>نقاط الحفظ</h4><div class="val" style="font-size:1.3rem;">${exc.hifzPoints}</div></div></div>
        <div class="stat-card gold" style="padding:0.7rem;"><div class="stat-info"><h4>نقاط التحفيز</h4><div class="val" style="font-size:1.3rem;">${exc.motivationPoints}</div></div></div>
        <div class="stat-card" style="padding:0.7rem;"><div class="stat-info"><h4>التميز الكلي</h4><div class="val" style="font-size:1.3rem;color:#b45309;">${exc.grandTotal}</div></div></div>
      </div>
      <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:0.8rem;">الحلقة: <strong>${escapeHtml(cir ? cir.name : 'غير مسند')}</strong> | جوال ولي الأمر: <strong dir="ltr">${escapeHtml(st.guardianPhone || '---')}</strong></p>
      <div class="table-responsive">
        <table>
          <thead><tr><th>التاريخ</th><th>الحالة</th><th>السورة/الآيات</th><th>درجة الحفظ</th><th>المراجعة</th></tr></thead>
          <tbody>
            ${logs.length === 0 ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">لا توجد سجلات بعد</td></tr>' :
              logs.map((l) => `<tr><td>${escapeHtml(formatHijriDate(l.date, true))}</td><td>${translateStatus(l.status)}</td><td>${escapeHtml(l.hifzSurah || '---')}</td><td><strong>${extractHifzScore(l) !== null ? extractHifzScore(l) + '/10' : '---'}</strong></td><td>${escapeHtml(l.reviewText || '---')}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById('profile-wa-btn').onclick = () => sendSingleCertificateWhatsApp('excellence', st.id, 1, 'circle');
    openModal('modal-student-profile');
  };

  function translateStatus(st) {
    if (st === 'present') return '<span class="badge badge-success">حاضر</span>';
    if (st === 'absent') return '<span class="badge badge-danger">غائب</span>';
    if (st === 'late') return '<span class="badge badge-warning">متأخر</span>';
    if (st === 'excused') return '<span class="badge badge-info">مستأذن</span>';
    return '---';
  }

  function buildMobilePortalUrl(circleLabel, extraParams) {
    const base = (appData.center.mobileUrl || 'https://abusarahth-cmd.github.io/halaqat/').replace(/\/+$/, '');
    const params = new URLSearchParams();
    params.set('c', appData.center.centerCode);
    if (appData.center.name) params.set('pn', appData.center.name);
    if (circleLabel) params.set('cn', circleLabel);
    if (appData.center.organization) params.set('on', appData.center.organization);
    if (extraParams && typeof extraParams === 'object') {
      Object.keys(extraParams).forEach((k) => {
        if (extraParams[k]) params.set(k, extraParams[k]);
      });
    }
    if (appData.center.cloudUrl && appData.center.cloudAnonKey) {
      params.set('u', appData.center.cloudUrl);
      params.set('k', appData.center.cloudAnonKey);
    }
    return `${base}/?${params.toString()}`;
  }

  function buildGuardianPortalMessage(phoneKey, fallbackPhone) {
    const sons = getGuardianStudentsByPhoneKey(phoneKey);
    const acc = ensureGuardianAccount(fallbackPhone || (sons[0] && sons[0].guardianPhone) || '');
    if (!acc) return null;
    const sonsLines = sons.map((s) => {
      const cName = (getCircleById(s.circleId) || {}).name || 'غير مسند لحلقة';
      return `• ${s.name} (${cName})`;
    }).join('\n');
    const url = buildMobilePortalUrl('', { role: 'parent' });
    const sonsHeader = sons.length > 1 ? `أبنائكم الكرام:\n${sonsLines}` : `ابنكم: *${sons[0] ? sons[0].name : ''}* (${(getCircleById(sons[0] && sons[0].circleId) || {}).name || 'الحلقة'})`;
    const msg = `السلام عليكم ورحمة الله وبركاته\nولي الأمر الفاضل، تم تجهيز *تطبيق بوابة ولي الأمر* الخاص بكم في *${appData.center.name}* لمتابعة ${sonsHeader}.\n\n📊 يمكنكم عبر التطبيق الاطلاع يومياً على: الحضور والتأخر والغياب والاستئذان، ودرجات الحفظ، ونقاط التميز والمجموع الكلي (للاطلاع فقط).\n\n📱 *رابط تطبيق ولي الأمر:*\n${url}\n\n🔑 *رمز المجمع:* ${appData.center.centerCode}\n🔐 *الرقم السري الخاص بولي الأمر:* ${acc.pin}\n\n📲 *طريقة تثبيت التطبيق على الشاشة الرئيسية لجوالك (كتطبيق مستقل):*\n🍎 *لأجهزة الآيفون (iPhone):*\n1️⃣ افتح الرابط أعلاه عبر متصفح *سفاري (Safari)*.\n2️⃣ اضغط على زر *المشاركة* (المربع الذي يخرج منه سهم للأعلى ⬆️) أسفل الشاشة.\n3️⃣ مرّر للأسفل واختر *«إضافة إلى الشاشة الرئيسية»* ثم اضغط *«إضافة»*.\n\n🤖 *لأجهزة الجالاكسي والأندرويد (Galaxy / Android):*\n1️⃣ افتح الرابط أعلاه عبر متصفح *كروم (Chrome)*.\n2️⃣ اضغط على *النقاط الثلاث (⋮)* أعلى الشاشة.\n3️⃣ اختر *«تثبيت التطبيق»* أو *«الإضافة إلى الشاشة الرئيسية»* ثم اضغط *«تثبيت / إضافة»*.\n\nبارك الله في أبنائكم ونفع بهم القرآن الكريم.`;
    return { acc, sons, url, msg, phone: (sons[0] && sons[0].guardianPhone) || acc.phone || fallbackPhone };
  }

  window.showGuardianAccessModal = async function (studentId) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st || !st.guardianPhone) return showToast('لا يوجد رقم جوال لولي الأمر مسجل لهذا الطالب!', 'warning');
    const phoneKey = normalizeGuardianPhone(st.guardianPhone);
    const info = buildGuardianPortalMessage(phoneKey, st.guardianPhone);
    if (!info) return;
    saveData(true);
    let qrHtml = '';
    try {
      if (window.electronAPI && window.electronAPI.generateQR) {
        const res = await window.electronAPI.generateQR(info.url);
        if (res && res.success) qrHtml = `<img src="${res.dataUrl}" style="width:180px;height:180px;border-radius:10px;border:2px solid #c4b5fd;margin:0.5rem auto;display:block;">`;
      }
    } catch (e) {}
    const sonsBadges = info.sons.map((s) => `<span class="badge" style="background:#f5f3ff;color:#5b21b6;border:1px solid #c4b5fd;margin:2px;">${escapeHtml(s.name)}</span>`).join('');
    document.getElementById('access-qr-title').textContent = `بيانات تطبيق ولي الأمر (${info.sons.length > 1 ? info.sons.length + ' أبناء في تطبيق واحد' : st.name})`;
    document.getElementById('access-qr-body').innerHTML = `
      ${qrHtml}
      <div style="background:#f5f3ff;border:1.5px solid #c4b5fd;border-radius:0.85rem;padding:0.9rem;margin:0.8rem 0;text-align:right;">
        <div style="margin-bottom:0.45rem;"><strong>الأبناء المرتبطون بهذا التطبيق:</strong><div style="margin-top:4px;">${sonsBadges}</div></div>
        <div style="margin-bottom:0.35rem;"><strong>جوال ولي الأمر:</strong> <span dir="ltr">${escapeHtml(info.phone)}</span></div>
        <div style="margin-bottom:0.35rem;"><strong>رمز المجمع:</strong> <code style="font-size:1rem;color:#4c1d95;font-weight:900;">${escapeHtml(appData.center.centerCode)}</code></div>
        <div><strong>الرقم السري الخاص بولي الأمر:</strong> <code style="font-size:1.15rem;color:#6d28d9;font-weight:900;">${escapeHtml(info.acc.pin)}</code></div>
      </div>
      <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-outline" onclick="copyTextQuick('${escapeHtml(info.url)}','تم نسخ رابط تطبيق ولي الأمر')">نسخ الرابط</button>
        <button type="button" class="btn btn-sm btn-success" style="background:#6d28d9;border-color:#5b21b6;" onclick="sendGuardianLoginWhatsApp('${st.id}')"><i class="fab fa-whatsapp"></i> إرسال واتساب لولي الأمر</button>
      </div>
    `;
    openModal('modal-access-qr');
  };

  window.sendGuardianLoginWhatsApp = function (studentId) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st || !st.guardianPhone) return showToast('لا يوجد رقم جوال مسجل لولي أمر هذا الطالب!', 'warning');
    const phoneKey = normalizeGuardianPhone(st.guardianPhone);
    const info = buildGuardianPortalMessage(phoneKey, st.guardianPhone);
    if (!info) return;
    saveData();
    const sonsLabel = info.sons.map((s) => s.name).join('، ');
    openWhatsAppPreviewModal({
      kind: 'single_text',
      phone: info.phone,
      title: `معاينة رسالة تطبيق ولي الأمر — ${sonsLabel}`,
      recipientsSummary: `ولي أمر: <strong>${escapeHtml(sonsLabel)}</strong> | الجوال: <span dir="ltr">${escapeHtml(info.phone)}</span> | الرقم السري: <strong>${escapeHtml(info.acc.pin)}</strong>`,
      message: info.msg
    });
  };

  window.sendAllGuardiansLoginWhatsApp = function () {
    syncGuardianAccountsFromStudents(false);
    const seen = new Map();
    (appData.students || []).forEach((s) => {
      const k = normalizeGuardianPhone(s.guardianPhone);
      if (k && !seen.has(k)) seen.set(k, s.guardianPhone);
    });
    const keys = Array.from(seen.keys());
    if (keys.length === 0) return showToast('لا يوجد طلاب مسجل لهم أرقام جوالات أولياء أمور!', 'warning');
    const firstInfo = buildGuardianPortalMessage(keys[0], seen.get(keys[0]));
    openWhatsAppPreviewModal({
      kind: 'bulk_text',
      title: `معاينة إرسال تطبيق ولي الأمر للجميع (${keys.length} ولي أمر)`,
      recipientsSummary: `سيتم إرسال رابط التطبيق والرقم السري إلى <strong>${keys.length} ولي أمر</strong> (مع دمج الأبناء المشتركين في نفس الرقم تلقائياً في رسالة وتطبيق واحد).`,
      message: firstInfo ? firstInfo.msg : '',
      onConfirm: async () => {
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          const info = buildGuardianPortalMessage(k, seen.get(k));
          if (!info || !info.phone) continue;
          const res = await sendWhatsAppSafe(info.phone, info.msg);
          if (res && res.error === 'NOT_CONNECTED') break;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    });
  };

  window.showAccessQRModal = async function (type, id) {
    const person = type === 'supervisor'
      ? appData.supervisors.find((s) => s.id === id)
      : appData.teachers.find((t) => t.id === id);
    if (!person) return;
    const cIds = Array.isArray(person.circleIds) ? person.circleIds : (person.circleId ? [person.circleId] : []);
    const cLabel = cIds.length > 0
      ? cIds.map((cid) => (getCircleById(cid) || {}).name).filter(Boolean).join('، ')
      : (type === 'supervisor' ? 'جميع الحلقات' : '');
    const url = buildMobilePortalUrl(cLabel);
    let qrHtml = '';
    try {
      if (window.electronAPI && window.electronAPI.generateQR) {
        const res = await window.electronAPI.generateQR(url);
        if (res && res.success) qrHtml = `<img src="${res.dataUrl}" style="width:180px;height:180px;border-radius:10px;border:2px solid #d1fae5;margin:0.5rem auto;display:block;">`;
      }
    } catch (e) {}
    const roleLabel = type === 'supervisor' ? 'مشرف الحلقات' : 'معلم الحلقة';
    document.getElementById('access-qr-title').textContent = `بيانات دخول ${roleLabel}: ${person.name}`;
    document.getElementById('access-qr-body').innerHTML = `
      ${qrHtml}
      <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:0.8rem;padding:0.85rem;margin:0.8rem 0;text-align:right;">
        <div style="margin-bottom:0.35rem;"><strong>رمز المجمع:</strong> <code style="font-size:1rem;color:#065f46;">${escapeHtml(appData.center.centerCode)}</code></div>
        <div><strong>رمز الدخول السري:</strong> <code style="font-size:1.1rem;color:#b45309;font-weight:900;">${escapeHtml(person.pin)}</code></div>
      </div>
      <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm btn-outline" onclick="copyTextQuick('${escapeHtml(url)}','تم نسخ الرابط')">نسخ الرابط</button>
        <button type="button" class="btn btn-sm btn-success" onclick="${type === 'supervisor' ? `sendSupervisorLoginWhatsApp('${person.id}')` : `sendTeacherLoginWhatsApp('${person.id}')`}"><i class="fab fa-whatsapp"></i> إرسال واتساب</button>
      </div>
    `;
    openModal('modal-access-qr');
  };

  async function sendWhatsAppSafe(phone, message) {
    if (!phone) { showToast('لا يوجد رقم جوال مسجل!', 'warning'); return { success: false }; }
    if (window.electronAPI && window.electronAPI.sendWhatsAppMessage) {
      const res = await window.electronAPI.sendWhatsAppMessage({ phone, message });
      if (res && res.success) { showToast('تم إرسال رسالة الواتساب بنجاح ✓', 'success'); return res; }
      if (res && res.error === 'NOT_CONNECTED') { showToast('واتساب غير مربوط! اربطه من الإعدادات أولاً.', 'warning'); return res; }
      showToast('تعذر الإرسال: ' + ((res && res.error) || ''), 'error');
      return res;
    }
    return { success: false };
  }

  window.sendTeacherLoginWhatsApp = function (teacherId) {
    const t = appData.teachers.find((x) => x.id === teacherId);
    if (!t) return;
    if (!t.phone) return showToast('لا يوجد رقم جوال مسجل لهذا المعلم!', 'warning');
    const cIds = Array.isArray(t.circleIds) ? t.circleIds : [];
    const cName = cIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || 'حلقتك';
    const msg = `السلام عليكم ورحمة الله وبركاته\nفضيلة المعلم: *${t.name}*\nتم تجهيز حسابك في *${appData.center.name}* لمتابعة *${cName}*.\n\n📱 *رابط الجوال:*\n${buildMobilePortalUrl(cName)}\n\n🔑 *رمز المجمع:* ${appData.center.centerCode}\n🔐 *رمز دخول الحلقة السري:* ${t.pin}\n\nجزاكم الله خيراً وبارك في جهودكم.`;
    openWhatsAppPreviewModal({
      kind: 'single_text',
      phone: t.phone,
      title: `معاينة رسالة دخول المعلم — ${t.name}`,
      recipientsSummary: `المعلم: <strong>${escapeHtml(t.name)}</strong> | الجوال: <span dir="ltr">${escapeHtml(t.phone)}</span> | الحلقة: ${escapeHtml(cName)}`,
      message: msg
    });
  };

  window.sendAllTeachersLoginWhatsApp = function () {
    const list = appData.teachers.filter((t) => t.phone);
    if (list.length === 0) return showToast('لا يوجد معلمون بأرقام جوالات', 'warning');
    const t0 = list[0];
    const c0 = (Array.isArray(t0.circleIds) ? t0.circleIds : []).map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || 'حلقتك';
    const sample = `السلام عليكم ورحمة الله وبركاته\nفضيلة المعلم: *${t0.name}*\nتم تجهيز حسابك في *${appData.center.name}* لمتابعة *${c0}*.\n\n📱 *رابط الجوال:*\n${buildMobilePortalUrl(c0)}\n\n🔑 *رمز المجمع:* ${appData.center.centerCode}\n🔐 *رمز دخول الحلقة السري:* ${t0.pin}`;
    openWhatsAppPreviewModal({
      kind: 'bulk_text',
      title: `معاينة إرسال رموز الدخول للمعلمين (${list.length} معلم)`,
      recipientsSummary: `سيتم إرسال رمز الدخول الشخصي إلى <strong>${list.length} معلماً</strong> عبر الواتساب (نموذج المعاينة للمعلم: ${escapeHtml(t0.name)}).`,
      message: sample,
      onConfirm: async () => {
        for (let i = 0; i < list.length; i++) {
          const t = list[i];
          const cn = (Array.isArray(t.circleIds) ? t.circleIds : []).map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || 'حلقتك';
          const m = `السلام عليكم ورحمة الله وبركاته\nفضيلة المعلم: *${t.name}*\nتم تجهيز حسابك في *${appData.center.name}* لمتابعة *${cn}*.\n\n📱 *رابط الجوال:*\n${buildMobilePortalUrl(cn)}\n\n🔑 *رمز المجمع:* ${appData.center.centerCode}\n🔐 *رمز دخول الحلقة السري:* ${t.pin}\n\nجزاكم الله خيراً.`;
          const res = await sendWhatsAppSafe(t.phone, m);
          if (res && res.error === 'NOT_CONNECTED') break;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    });
  };

  window.sendSupervisorLoginWhatsApp = function (supId) {
    const s = appData.supervisors.find((x) => x.id === supId);
    if (!s) return;
    if (!s.phone) return showToast('لا يوجد رقم جوال مسجل لهذا المشرف!', 'warning');
    const cNames = (!s.circleIds || s.circleIds.length === 0)
      ? 'جميع حلقات البرنامج'
      : s.circleIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ');
    const msg = `السلام عليكم ورحمة الله وبركاته\nالمشرف الفاضل: *${s.name}*\nتم تجهيز حساب الإشراف الخاص بك في *${appData.center.name}* لمتابعة: *${cNames}*.\n(الصلاحية: تحضير معلمي الحلقات ومتابعة حركة حضور الطلاب)\n\n📱 *رابط الدخول من الجوال:*\n${buildMobilePortalUrl(cNames)}\n\n🔑 *رمز المجمع:* ${appData.center.centerCode}\n🔐 *رمز الدخول السري:* ${s.pin}\n\nوفقكم الله وأعانكم.`;
    openWhatsAppPreviewModal({
      kind: 'single_text',
      phone: s.phone,
      title: `معاينة رسالة دخول المشرف — ${s.name}`,
      recipientsSummary: `المشرف: <strong>${escapeHtml(s.name)}</strong> | الجوال: <span dir="ltr">${escapeHtml(s.phone)}</span> | الحلقات: ${escapeHtml(cNames)}`,
      message: msg
    });
  };

  window.sendAllSupervisorsLoginWhatsApp = function () {
    const list = appData.supervisors.filter((s) => s.phone);
    if (list.length === 0) return showToast('لا يوجد مشرفون بأرقام جوالات', 'warning');
    const s0 = list[0];
    const c0 = (!s0.circleIds || s0.circleIds.length === 0) ? 'جميع حلقات البرنامج' : s0.circleIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ');
    const sample = `السلام عليكم ورحمة الله وبركاته\nالمشرف الفاضل: *${s0.name}*\nحساب الإشراف في *${appData.center.name}* (${c0})\n📱 الرابط: ${buildMobilePortalUrl(c0)}\n🔑 رمز المجمع: ${appData.center.centerCode}\n🔐 رمز الدخول: ${s0.pin}`;
    openWhatsAppPreviewModal({
      kind: 'bulk_text',
      title: `معاينة إرسال رموز الدخول لمشرفي الحلقات (${list.length} مشرف)`,
      recipientsSummary: `سيتم إرسال رمز الدخول إلى <strong>${list.length} مشرفاً</strong> عبر الواتساب.`,
      message: sample,
      onConfirm: async () => {
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          const cn = (!s.circleIds || s.circleIds.length === 0) ? 'جميع حلقات البرنامج' : s.circleIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ');
          const m = `السلام عليكم ورحمة الله وبركاته\nالمشرف الفاضل: *${s.name}*\nتم تجهيز حساب الإشراف الخاص بك في *${appData.center.name}* لمتابعة: *${cn}*.\n\n📱 *رابط الدخول من الجوال:*\n${buildMobilePortalUrl(cn)}\n\n🔑 *رمز المجمع:* ${appData.center.centerCode}\n🔐 *رمز الدخول السري:* ${s.pin}`;
          const res = await sendWhatsAppSafe(s.phone, m);
          if (res && res.error === 'NOT_CONNECTED') break;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    });
  };

  window.sendAbsenceAlertWhatsApp = function (studentId, absentCount) {
    const st = appData.students.find((s) => s.id === studentId);
    if (!st) return;
    if (!st.guardianPhone) return showToast('لا يوجد رقم جوال لولي الأمر!', 'warning');
    const cir = getCircleById(st.circleId);
    const msg = `السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب: *${st.name}* (${cir ? cir.name : '---'})\nنود إشعاركم بأن عدد أيام غياب ابنكم عن الحلقة بلغ *${absentCount} أيام*.\nنأمل متابعته وحثه على الانتظام والحضور.\nإدارة *${appData.center.name}*`;
    openWhatsAppPreviewModal({
      kind: 'single_text',
      phone: st.guardianPhone,
      title: `معاينة تنبيه الغياب قبل الإرسال — ${st.name}`,
      recipientsSummary: `ولي أمر الطالب: <strong>${escapeHtml(st.name)}</strong> | الجوال: <span dir="ltr">${escapeHtml(st.guardianPhone)}</span>`,
      message: msg
    });
  };

  window.openBulkWhatsAppModal = function () {
    populateCircleDropdowns();
    document.getElementById('bulk-wa-progress').style.display = 'none';
    openModal('modal-bulk-wa');
  };

  window.startBulkWhatsAppSend = async function () {
    const circleId = document.getElementById('bulk-wa-circle').value;
    const tpl = document.getElementById('bulk-wa-text').value || '';
    const list = getAccessibleStudents(circleId).filter((s) => s.guardianPhone);
    if (list.length === 0) return showToast('لا يوجد طلاب بأرقام جوالات', 'warning');
    const prog = document.getElementById('bulk-wa-progress');
    prog.style.display = 'block';
    let sent = 0, failed = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const exc = getStudentExcellence(s.id);
      const cir = getCircleById(s.circleId);
      const text = tpl
        .replace(/\{الطالب\}/g, s.name)
        .replace(/\{الحلقة\}/g, cir ? cir.name : '---')
        .replace(/\{النقاط\}/g, String(exc.grandTotal))
        .replace(/\{الغياب\}/g, String(exc.absentDays))
        .replace(/\{المجمع\}/g, appData.center.name || 'كتاتيب');
      prog.textContent = `جاري الإرسال (${i + 1}/${list.length}): ${s.name}...`;
      const res = await sendWhatsAppSafe(s.guardianPhone, text);
      if (res && res.success) sent++;
      else { failed++; if (res && res.error === 'NOT_CONNECTED') break; }
      await new Promise((r) => setTimeout(r, 1800));
    }
    prog.textContent = `اكتمل الإرسال! نجح: ${sent} | تعذر: ${failed}`;
  };

  window.openDeveloperWhatsApp = function (msg) {
    const url = `https://wa.me/966538783381?text=${encodeURIComponent(msg || 'السلام عليكم')}`;
    if (window.electronAPI && window.electronAPI.openExternal) window.electronAPI.openExternal(url);
    else window.open(url, '_blank');
  };

  // =========================================================================
  // 15. التقارير وتصدير Excel / PDF / Word
  // =========================================================================
  window.renderReportsTab = function () {
    populateCircleDropdowns();
    const toEl = document.getElementById('rep-to-date');
    const fromEl = document.getElementById('rep-from-date');
    if (toEl && !toEl.value) toEl.value = todayStr();
    if (fromEl && !fromEl.value) {
      const d = new Date(); d.setDate(d.getDate() - 30);
      fromEl.value = d.toISOString().slice(0, 10);
    }
  };

  function buildPrintableHtml(title, bodyHtml, landscape) {
    const logo = appData.center.logo || '';
    const org = appData.center.organization || 'تحفيظ القرآن الكريم';
    const sup = appData.center.generalSupervisor || 'المشرف العام';
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><style>
      @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; }
      * { box-sizing: border-box; font-family: 'Tajawal', Tahoma, Arial, sans-serif; }
      body { direction: rtl; color: #1f2937; margin: 0; padding: 18px 22px; background: #fff; }
      .report-header {
        display: flex; justify-content: space-between; align-items: center; gap: 14px;
        border-bottom: 3px solid #064e3b; padding-bottom: 12px; margin-bottom: 14px;
      }
      .rh-right h2 { margin: 0; color: #064e3b; font-size: 19px; font-weight: 900; }
      .rh-right p { margin: 3px 0 0; color: #475569; font-size: 12.5px; font-weight: 700; }
      .rh-center { text-align: center; }
      .rh-center .bism { color: #047857; font-weight: 800; font-size: 14px; margin-bottom: 3px; }
      .rh-center .rtitle {
        display: inline-block; background: linear-gradient(135deg, #064e3b, #047857); color: #fef3c7;
        padding: 4px 18px; border-radius: 999px; font-size: 14px; font-weight: 800; border: 1.5px solid #d97706;
      }
      .kpi-strip { display: flex; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; }
      .kpi-box {
        flex: 1; min-width: 110px; background: #f3f7f4; border: 1px solid #cce3d4;
        border-right: 4px solid #047857; border-radius: 8px; padding: 8px 12px;
      }
      .kpi-box span { display: block; font-size: 11px; color: #64748b; font-weight: 700; }
      .kpi-box strong { font-size: 17px; color: #064e3b; font-weight: 900; }
      .sec-heading { font-size: 14px; font-weight: 900; color: #064e3b; margin: 14px 0 6px; padding-right: 8px; border-right: 4px solid #d97706; }
      table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 12.5px; }
      th { background: #064e3b; color: #fff; padding: 7px 8px; border: 1px solid #064e3b; text-align: right; font-weight: 800; }
      td { padding: 6px 8px; border: 1px solid #cbd5e1; }
      tr:nth-child(even) { background: #f8fcf9; }
      .gold-cell { font-weight: 900; color: #92400e; background: #fffbeb; }
      .report-footer {
        margin-top: 22px; padding-top: 10px; border-top: 1.5px dashed #cbd5e1;
        display: flex; justify-content: space-between; font-size: 12px; font-weight: 800; color: #064e3b;
      }
      @media print { body { padding: 0; } }
    </style></head><body>
      <div class="report-header">
        <div class="rh-right">
          <h2>${escapeHtml(appData.center.name || 'برنامج كتاتيب')}</h2>
          <p>${escapeHtml(org)} — رمز البرنامج: ${escapeHtml(appData.center.centerCode)}</p>
        </div>
        <div class="rh-center">
          <div style="margin-bottom:6px;">${logo ? `<img src="${logo}" style="width:62px;height:62px;object-fit:contain;border-radius:12px;border:2px solid #d97706;">` : `<div style="width:56px;height:56px;margin:0 auto;border-radius:12px;background:#064e3b;color:#fbbf24;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px;border:2px solid #f59e0b;">📖</div>`}</div>
          <div class="rtitle">${escapeHtml(title)}</div>
        </div>
        <div style="text-align:left;font-size:12px;font-weight:800;color:#064e3b;">
          <div>التاريخ: ${escapeHtml(formatHijriDate(todayStr(), true))}</div>
        </div>
      </div>
      ${bodyHtml}
      <div class="report-footer">
        <div>تاريخ الطباعة: ${escapeHtml(formatHijriDate(todayStr(), true))}</div>
        <div style="color:#b45309;">نظام كتاتيب لإدارة حلقات التحفيظ</div>
        <div>المشرف العام: ${escapeHtml(sup)}</div>
      </div>
    </body></html>`;
  }

  function renderPrintPreviewFrame() {
    const iframe = document.getElementById('print-preview-iframe');
    const lbl = document.getElementById('print-orientation-lbl');
    const toggleBtn = document.getElementById('btn-toggle-orientation');
    if (lbl) lbl.textContent = currentPrintPreview.landscape ? 'اتجاه: أفقي' : 'اتجاه: عمودي';
    if (toggleBtn) toggleBtn.style.display = currentPrintPreview.isRawHtml ? 'none' : 'inline-flex';
    const fullHtml = currentPrintPreview.isRawHtml
      ? currentPrintPreview.rawHtml
      : buildPrintableHtml(currentPrintPreview.title, currentPrintPreview.bodyHtml, currentPrintPreview.landscape);
    if (iframe) iframe.srcdoc = fullHtml;
    return fullHtml;
  }

  window.openPrintPreview = function (title, bodyHtml, fileBase, landscape, rawHtml) {
    currentPrintPreview = {
      title: title || 'تقرير كتاتيب',
      fileBase: fileBase || `تقرير_كتاتيب_${todayStr()}`,
      bodyHtml: bodyHtml || '',
      landscape: Boolean(landscape),
      isRawHtml: Boolean(rawHtml),
      rawHtml: rawHtml || ''
    };
    document.getElementById('print-preview-title').innerHTML = `<i class="fas fa-print"></i> معاينة الطباعة — ${escapeHtml(currentPrintPreview.title)}`;
    renderPrintPreviewFrame();
    openModal('modal-print-preview');
  };

  window.togglePrintPreviewOrientation = function () {
    if (currentPrintPreview.isRawHtml) return;
    currentPrintPreview.landscape = !currentPrintPreview.landscape;
    renderPrintPreviewFrame();
  };

  window.printPreviewIframeNow = function () {
    const iframe = document.getElementById('print-preview-iframe');
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }
  };

  window.savePrintPreviewAsPDF = async function () {
    const html = renderPrintPreviewFrame();
    await saveHtmlAsDoc(html, 'pdf', currentPrintPreview.fileBase, currentPrintPreview.landscape);
  };

  window.savePrintPreviewAsWord = async function () {
    const html = renderPrintPreviewFrame();
    await saveHtmlAsDoc(html, 'word', currentPrintPreview.fileBase, currentPrintPreview.landscape);
  };

  // مولد تقارير احترافية لكل تبويب في البرنامج مع معاينة فورية للطباعة
  window.openTabPrintPreview = function (tabType) {
    const today = todayStr();

    if (tabType === 'dashboard') {
      const cFilter = (document.getElementById('dash-circle-filter') || {}).value || 'all';
      const students = getAccessibleStudents(cFilter);
      const circles = cFilter === 'all' ? getAccessibleCircles() : getAccessibleCircles().filter((c) => c.id === cFilter);
      const ranked = students.map((s) => ({ s, cName: (getCircleById(s.circleId) || {}).name || 'غير مسند', exc: getStudentExcellence(s.id) }))
        .sort((a, b) => b.exc.grandTotal - a.exc.grandTotal);
      const perfect = ranked.filter((x) => x.exc.absentDays === 0);
      const absentTop = ranked.filter((x) => x.exc.absentDays > 0).sort((a, b) => b.exc.absentDays - a.exc.absentDays);

      const body = `
        <div class="kpi-strip">
          <div class="kpi-box"><span>عدد الحلقات</span><strong>${circles.length}</strong></div>
          <div class="kpi-box"><span>إجمالي الطلاب</span><strong>${students.length}</strong></div>
          <div class="kpi-box"><span>المواظبون (0 غياب)</span><strong>${perfect.length}</strong></div>
          <div class="kpi-box"><span>إجمالي نقاط التميز</span><strong>${ranked.reduce((a, x) => a + x.exc.grandTotal, 0)}</strong></div>
        </div>
        <div class="sec-heading">أولاً: أوائل التميز الشامل</div>
        <table><thead><tr><th>المركز</th><th>الطالب</th><th>الحلقة</th><th>نقاط الحضور</th><th>الحفظ</th><th>نقاط التميز</th><th>المجموع</th></tr></thead><tbody>
          ${ranked.slice(0, 20).map((r, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHtml(r.s.name)}</strong></td><td>${escapeHtml(r.cName)}</td><td>${r.exc.attendancePoints}</td><td>${r.exc.hifzPoints}</td><td>${r.exc.motivationPoints}</td><td class="gold-cell">${r.exc.grandTotal}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;">لا توجد بيانات</td></tr>'}
        </tbody></table>
        <div class="sec-heading">ثانياً: الطلاب الأكثر غياباً</div>
        <table><thead><tr><th>#</th><th>الطالب</th><th>الحلقة</th><th>أيام الغياب</th><th>جوال ولي الأمر</th></tr></thead><tbody>
          ${absentTop.slice(0, 15).map((r, i) => `<tr><td>${i + 1}</td><td>${escapeHtml(r.s.name)}</td><td>${escapeHtml(r.cName)}</td><td><strong>${r.exc.absentDays}</strong></td><td dir="ltr">${escapeHtml(r.s.guardianPhone || '---')}</td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;">لا يوجد غياب مسجل</td></tr>'}
        </tbody></table>
      `;
      return openPrintPreview('التقرير الإحصائي العام للمجمع', body, `التقرير_العام_كتاتيب_${today}`, false);
    }

    if (tabType === 'circles') {
      const circles = getAccessibleCircles();
      const body = `
        <div class="kpi-strip">
          <div class="kpi-box"><span>إجمالي الحلقات</span><strong>${circles.length}</strong></div>
          <div class="kpi-box"><span>إجمالي الطلاب المسندين</span><strong>${appData.students.filter((s) => s.circleId).length}</strong></div>
        </div>
        <table><thead><tr><th>#</th><th>اسم الحلقة</th><th>الفترة</th><th>الموقع</th><th>المعلم المسند</th><th>عدد الطلاب</th><th>السعة</th></tr></thead><tbody>
          ${circles.map((c, i) => {
            const t = getTeacherForCircle(c.id);
            const cnt = appData.students.filter((s) => s.circleId === c.id).length;
            return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(c.name)}</strong></td><td>${escapeHtml(c.period || 'العصر')}</td><td>${escapeHtml(c.location || '---')}</td><td>${escapeHtml(t ? t.name : '---')}</td><td>${cnt}</td><td>${c.targetCapacity || 20}</td></tr>`;
          }).join('') || '<tr><td colspan="7" style="text-align:center;">لا توجد حلقات</td></tr>'}
        </tbody></table>
      `;
      return openPrintPreview('كشف حلقات التحفيظ وبياناتها', body, `كشف_الحلقات_${today}`, false);
    }

    if (tabType === 'teachers') {
      const teachers = getAccessibleTeachers();
      const body = `
        <div class="kpi-strip"><div class="kpi-box"><span>إجمالي المعلمين</span><strong>${teachers.length}</strong></div></div>
        <table><thead><tr><th>#</th><th>اسم المعلم</th><th>رقم الجوال</th><th>الحلقة المسندة</th><th>عدد طلاب الحلقة</th></tr></thead><tbody>
          ${teachers.map((t, i) => {
            const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
            const cNames = cIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || '---';
            const cnt = appData.students.filter((s) => cIds.includes(s.circleId)).length;
            return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(t.name)}</strong></td><td dir="ltr">${escapeHtml(t.phone || '---')}</td><td>${escapeHtml(cNames)}</td><td>${cnt}</td></tr>`;
          }).join('') || '<tr><td colspan="5" style="text-align:center;">لا يوجد معلمون</td></tr>'}
        </tbody></table>
      `;
      return openPrintPreview('كشف معلمي الحلقات', body, `كشف_المعلمين_${today}`, false);
    }

    if (tabType === 'supervisors') {
      const sups = appData.supervisors;
      const body = `
        <div class="kpi-strip"><div class="kpi-box"><span>عدد مشرفي الحلقات</span><strong>${sups.length}</strong></div></div>
        <table><thead><tr><th>#</th><th>اسم المشرف</th><th>رقم الجوال</th><th>الحلقات المسندة للمتابعة</th></tr></thead><tbody>
          ${sups.map((s, i) => {
            const assigned = (!s.circleIds || s.circleIds.length === 0) ? 'جميع الحلقات' : s.circleIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ');
            return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(s.name)}</strong></td><td dir="ltr">${escapeHtml(s.phone || '---')}</td><td>${escapeHtml(assigned)}</td></tr>`;
          }).join('') || '<tr><td colspan="4" style="text-align:center;">لا يوجد مشرفون</td></tr>'}
        </tbody></table>
      `;
      return openPrintPreview('كشف مشرفي الحلقات', body, `كشف_المشرفين_${today}`, false);
    }

    if (tabType === 'students') {
      const cFilter = (document.getElementById('std-circle-filter') || {}).value || 'all';
      const label = cFilter === 'all' ? 'جميع الحلقات' : cFilter === 'unassigned' ? 'الطلاب غير المسندين' : ((getCircleById(cFilter) || {}).name || '');
      const list = getAccessibleStudents(cFilter);
      const body = `
        <div class="kpi-strip"><div class="kpi-box"><span>النطاق</span><strong>${escapeHtml(label)}</strong></div><div class="kpi-box"><span>عدد الطلاب</span><strong>${list.length}</strong></div></div>
        <table><thead><tr><th>#</th><th>اسم الطالب</th><th>الهوية الوطنية</th><th>جوال ولي الأمر</th><th>الحلقة المسندة</th><th>التميز الكلي</th><th>الغياب</th></tr></thead><tbody>
          ${list.map((s, i) => {
            const exc = getStudentExcellence(s.id);
            const cName = (getCircleById(s.circleId) || {}).name || 'غير مسند';
            return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(s.name)}</strong></td><td dir="ltr">${escapeHtml(s.nationalId || '---')}</td><td dir="ltr">${escapeHtml(s.guardianPhone || '---')}</td><td>${escapeHtml(cName)}</td><td class="gold-cell">${exc.grandTotal}</td><td>${exc.absentDays}</td></tr>`;
          }).join('') || '<tr><td colspan="7" style="text-align:center;">لا يوجد طلاب</td></tr>'}
        </tbody></table>
      `;
      return openPrintPreview(`كشف بيانات الطلاب (${label})`, body, `كشف_الطلاب_${today}`, true);
    }

    if (tabType === 'attendance_students') {
      const attStd = (document.getElementById('att-student-filter') || {}).value || 'all';
      const fromD = (document.getElementById('att-from-date') || {}).value || '';
      const toD = (document.getElementById('att-to-date') || {}).value || '';
      if (attStd && attStd !== 'all') {
        const res = buildStudentHistoryHtml('attendance', attStd, fromD, toD, true);
        return openPrintPreview(res.title, res.html, `سجل_حضور_طالب_${today}`, true);
      }
      const cFilter = (document.getElementById('att-circle-select') || {}).value || 'all';
      const date = (document.getElementById('att-date-input') || {}).value || today;
      const label = cFilter === 'all' ? 'جميع الحلقات' : ((getCircleById(cFilter) || {}).name || '');
      const list = getAccessibleStudents(cFilter);
      let presToday = 0, absToday = 0;
      const rows = list.map((s, i) => {
        const log = appData.dailyLogs.find((x) => x.id === `${s.id}_${date}`) || {};
        if (log.status === 'present' || log.status === 'late') presToday++;
        else if (log.status === 'absent') absToday++;
        const stText = log.status === 'present' ? 'حاضر' : log.status === 'absent' ? 'غائب' : log.status === 'late' ? 'متأخر' : log.status === 'excused' ? 'مستأذن' : 'غير مسجل';
        const stats = getStudentAttendanceStats(s.id, fromD, toD);
        const cName = (getCircleById(s.circleId) || {}).name || '---';
        return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(s.name)}</strong></td><td>${escapeHtml(cName)}</td><td>${stText}</td><td>${stats.attendedDays}</td><td class="gold-cell">${stats.attendancePoints}</td><td>${stats.absent}</td></tr>`;
      }).join('');
      const body = `
        <div class="kpi-strip">
          <div class="kpi-box"><span>الفترة / التاريخ</span><strong>${escapeHtml(fromD || toD ? getPeriodLabel(fromD, toD) : formatHijriDate(date, true))}</strong></div>
          <div class="kpi-box"><span>إجمالي الطلاب</span><strong>${list.length}</strong></div>
          <div class="kpi-box"><span>الحضور اليوم</span><strong>${presToday}</strong></div>
          <div class="kpi-box"><span>الغياب اليوم</span><strong>${absToday}</strong></div>
        </div>
        <table><thead><tr><th>#</th><th>اسم الطالب</th><th>الحلقة</th><th>حالة يوم ${escapeHtml(formatHijriDate(date, false))}</th><th>إجمالي الحضور</th><th>نقاط الحضور</th><th>إجمالي الغياب</th></tr></thead><tbody>${rows || '<tr><td colspan="7" style="text-align:center;">لا توجد بيانات</td></tr>'}</tbody></table>
      `;
      return openPrintPreview(`تقرير حركة حضور الطلاب (${label})`, body, `تقرير_حضور_الطلاب_${date}`, false);
    }

    if (tabType === 'teachers_att') {
      const selT = (document.getElementById('tatt-teacher-filter') || {}).value || 'all';
      const fromD = (document.getElementById('tatt-from-date') || {}).value || '';
      const toD = (document.getElementById('tatt-to-date') || {}).value || '';
      if (selT && selT !== 'all') {
        const res = buildTeacherHistoryHtml(selT, fromD, toD, true);
        return openPrintPreview(res.title, res.html, `سجل_حضور_معلم_${today}`, false);
      }
      const date = (document.getElementById('tatt-date-input') || {}).value || today;
      const teachers = getAccessibleTeachers();
      let sumP = 0, sumL = 0, sumE = 0, sumA = 0;
      const rows = teachers.map((t, i) => {
        const log = appData.teacherLogs.find((x) => x.id === `${t.id}_${date}`) || {};
        const stText = log.status === 'present' ? 'حاضر' : log.status === 'absent' ? 'غائب' : log.status === 'late' ? 'متأخر' : log.status === 'excused' ? 'مستأذن' : 'غير مسجل';
        const stats = getTeacherAttendanceStats(t.id, fromD, toD);
        sumP += stats.present; sumL += stats.late; sumE += stats.excused; sumA += stats.absent;
        const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
        const cNames = cIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || '---';
        return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(t.name)}</strong></td><td>${escapeHtml(cNames)}</td><td>${stText}</td><td>${stats.present}</td><td>${stats.late}</td><td>${stats.excused}</td><td>${stats.absent}</td><td>${escapeHtml(log.notes || '---')}</td></tr>`;
      }).join('');
      const body = `
        <div class="kpi-strip">
          <div class="kpi-box"><span>الفترة / التاريخ</span><strong>${escapeHtml(fromD || toD ? getPeriodLabel(fromD, toD) : formatHijriDate(date, true))}</strong></div>
          <div class="kpi-box"><span>الحضور</span><strong>${sumP}</strong></div>
          <div class="kpi-box"><span>التأخر</span><strong>${sumL}</strong></div>
          <div class="kpi-box"><span>الاستئذان</span><strong>${sumE}</strong></div>
          <div class="kpi-box"><span>الغياب</span><strong>${sumA}</strong></div>
        </div>
        <table><thead><tr><th>#</th><th>اسم المعلم</th><th>الحلقة المسندة</th><th>حالة اليوم</th><th>الحضور</th><th>التأخر</th><th>الاستئذان</th><th>الغياب</th><th>ملاحظة</th></tr></thead><tbody>${rows || '<tr><td colspan="9" style="text-align:center;">لا توجد بيانات</td></tr>'}</tbody></table>
      `;
      return openPrintPreview('تقرير سجل حضور المعلمين الشامل', body, `تقرير_حضور_المعلمين_${date}`, true);
    }

    if (tabType === 'attendance_teachers') {
      const date = (document.getElementById('att-date-input') || {}).value || today;
      const teachers = getAccessibleTeachers();
      const rows = teachers.map((t, i) => {
        const log = appData.teacherLogs.find((x) => x.id === `${t.id}_${date}`) || {};
        const stText = log.status === 'present' ? 'حاضر' : log.status === 'absent' ? 'غائب' : log.status === 'late' ? 'متأخر' : log.status === 'excused' ? 'مستأذن' : 'غير مسجل';
        const stats = getTeacherAttendanceStats(t.id);
        const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
        const cNames = cIds.map((id) => (getCircleById(id) || {}).name).filter(Boolean).join('، ') || '---';
        return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(t.name)}</strong></td><td>${escapeHtml(cNames)}</td><td>${stText}</td><td>${stats.attendedDays}</td><td>${stats.absent}</td><td>${escapeHtml(log.notes || '---')}</td></tr>`;
      }).join('');
      const body = `
        <div class="kpi-strip"><div class="kpi-box"><span>التاريخ</span><strong>${date}</strong></div><div class="kpi-box"><span>عدد المعلمين</span><strong>${teachers.length}</strong></div></div>
        <table><thead><tr><th>#</th><th>اسم المعلم</th><th>الحلقة</th><th>حالة اليوم</th><th>أيام الحضور</th><th>أيام الغياب</th><th>ملاحظة</th></tr></thead><tbody>${rows || '<tr><td colspan="7" style="text-align:center;">لا توجد بيانات</td></tr>'}</tbody></table>
      `;
      return openPrintPreview('تقرير حضور وانضباط المعلمين', body, `تقرير_حضور_المعلمين_${date}`, false);
    }

    if (tabType === 'hifz') {
      const hStd = (document.getElementById('hifz-student-filter') || {}).value || 'all';
      const fromD = (document.getElementById('hifz-from-date') || {}).value || '';
      const toD = (document.getElementById('hifz-to-date') || {}).value || '';
      if (hStd && hStd !== 'all') {
        const res = buildStudentHistoryHtml('hifz', hStd, fromD, toD, true);
        return openPrintPreview(res.title, res.html, `سجل_حفظ_طالب_${today}`, true);
      }
      const cFilter = (document.getElementById('hifz-circle-select') || {}).value || 'all';
      const date = (document.getElementById('hifz-date-input') || {}).value || today;
      const label = cFilter === 'all' ? 'جميع الحلقات' : ((getCircleById(cFilter) || {}).name || '');
      const list = getAccessibleStudents(cFilter).map((s) => ({
        s,
        cName: (getCircleById(s.circleId) || {}).name || '---',
        log: appData.dailyLogs.find((x) => x.id === `${s.id}_${date}`) || {},
        hifz: getStudentHifzStats(s.id, fromD, toD)
      })).sort((a, b) => b.hifz.totalScore - a.hifz.totalScore);
      const body = `
        <div class="kpi-strip">
          <div class="kpi-box"><span>النطاق</span><strong>${escapeHtml(label)}</strong></div>
          <div class="kpi-box"><span>الفترة / التاريخ</span><strong>${escapeHtml(fromD || toD ? getPeriodLabel(fromD, toD) : formatHijriDate(date, true))}</strong></div>
          <div class="kpi-box"><span>إجمالي درجات الحفظ</span><strong>${list.reduce((a, x) => a + x.hifz.totalScore, 0)}</strong></div>
        </div>
        <table><thead><tr><th>المركز</th><th>الطالب</th><th>الحلقة</th><th>حفظ اليوم (${escapeHtml(formatHijriDate(date, false))})</th><th>درجة اليوم</th><th>المراجعة</th><th>المجموع التراكمي</th><th>المتوسط</th></tr></thead><tbody>
          ${list.map((m, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHtml(m.s.name)}</strong></td><td>${escapeHtml(m.cName)}</td><td>${escapeHtml(m.log.hifzSurah || '---')}</td><td>${extractHifzScore(m.log) !== null ? extractHifzScore(m.log) + '/10' : '---'}</td><td>${escapeHtml(m.log.reviewText || '---')}</td><td class="gold-cell">${m.hifz.totalScore}</td><td>${m.hifz.avgScore}/10</td></tr>`).join('') || '<tr><td colspan="8" style="text-align:center;">لا توجد بيانات</td></tr>'}
        </tbody></table>
      `;
      return openPrintPreview(`تقرير تقييم الحفظ (${label})`, body, `تقرير_الحفظ_${date}`, true);
    }

    if (tabType === 'points') {
      const pStd = (document.getElementById('pts-student-filter') || {}).value || 'all';
      const fromD = (document.getElementById('pts-from-date') || {}).value || '';
      const toD = (document.getElementById('pts-to-date') || {}).value || '';
      if (pStd && pStd !== 'all') {
        const res = buildStudentHistoryHtml('points', pStd, fromD, toD, true);
        return openPrintPreview(res.title, res.html, `سجل_نقاط_طالب_${today}`, false);
      }
      const cFilter = (document.getElementById('pts-circle-select') || {}).value || 'all';
      const label = cFilter === 'all' ? 'جميع الحلقات' : ((getCircleById(cFilter) || {}).name || '');
      const list = getAccessibleStudents(cFilter).map((s) => ({
        s, cName: (getCircleById(s.circleId) || {}).name || '---', pts: getStudentMotivationPoints(s.id, fromD, toD)
      })).sort((a, b) => b.pts - a.pts);
      const body = `
        <div class="kpi-strip">
          <div class="kpi-box"><span>النطاق</span><strong>${escapeHtml(label)}</strong></div>
          <div class="kpi-box"><span>الفترة</span><strong>${escapeHtml(getPeriodLabel(fromD, toD))}</strong></div>
          <div class="kpi-box"><span>عدد الطلاب</span><strong>${list.length}</strong></div>
          <div class="kpi-box"><span>إجمالي نقاط التحفيز</span><strong>${list.reduce((a, x) => a + x.pts, 0)}</strong></div>
        </div>
        <table><thead><tr><th>المركز</th><th>اسم الطالب</th><th>الحلقة</th><th>نقاط التميز</th></tr></thead><tbody>
          ${list.map((m, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHtml(m.s.name)}</strong></td><td>${escapeHtml(m.cName)}</td><td class="gold-cell">${m.pts} نقطة</td></tr>`).join('') || '<tr><td colspan="4" style="text-align:center;">لا توجد بيانات</td></tr>'}
        </tbody></table>
      `;
      return openPrintPreview(`تقرير نقاط التحفيز والتميز (${label})`, body, `تقرير_نقاط_التحفيز_${today}`, false);
    }

    if (tabType === 'excellence') {
      const eStd = (document.getElementById('exc-student-filter') || {}).value || 'all';
      const fromD = (document.getElementById('exc-from-date') || {}).value || '';
      const toD = (document.getElementById('exc-to-date') || {}).value || '';
      if (eStd && eStd !== 'all') {
        const res = buildStudentHistoryHtml('excellence', eStd, fromD, toD, true);
        return openPrintPreview(res.title, res.html, `سجل_تميز_طالب_${today}`, true);
      }
      const cFilter = (document.getElementById('exc-circle-select') || {}).value || 'all';
      const label = cFilter === 'all' ? 'جميع الحلقات' : ((getCircleById(cFilter) || {}).name || '');
      const list = getAccessibleStudents(cFilter).map((s) => ({
        s, cName: (getCircleById(s.circleId) || {}).name || '---', exc: getStudentExcellence(s.id, fromD, toD)
      })).sort((a, b) => b.exc.grandTotal - a.exc.grandTotal);
      const body = `
        <div class="kpi-strip">
          <div class="kpi-box"><span>النطاق</span><strong>${escapeHtml(label)}</strong></div>
          <div class="kpi-box"><span>الفترة</span><strong>${escapeHtml(getPeriodLabel(fromD, toD))}</strong></div>
          <div class="kpi-box"><span>نقاط الحضور</span><strong>${list.reduce((a, x) => a + x.exc.attendancePoints, 0)}</strong></div>
          <div class="kpi-box"><span>نقاط الحفظ</span><strong>${list.reduce((a, x) => a + x.exc.hifzPoints, 0)}</strong></div>
          <div class="kpi-box"><span>نقاط التحفيز</span><strong>${list.reduce((a, x) => a + x.exc.motivationPoints, 0)}</strong></div>
          <div class="kpi-box"><span>الإجمالي العام</span><strong>${list.reduce((a, x) => a + x.exc.grandTotal, 0)}</strong></div>
        </div>
        <table><thead><tr><th>المركز</th><th>اسم الطالب</th><th>الحلقة</th><th>نقاط الحضور</th><th>الحفظ (من 10)</th><th>نقاط التميز</th><th>المجموع الكلي</th><th>الغياب</th></tr></thead><tbody>
          ${list.map((m, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHtml(m.s.name)}</strong></td><td>${escapeHtml(m.cName)}</td><td>${m.exc.attendancePoints}</td><td>${m.exc.hifzPoints}</td><td>${m.exc.motivationPoints}</td><td class="gold-cell">${m.exc.grandTotal}</td><td>${m.exc.absentDays}</td></tr>`).join('') || '<tr><td colspan="8" style="text-align:center;">لا توجد بيانات</td></tr>'}
        </tbody></table>
      `;
      return openPrintPreview(`تقرير التميز الشامل (${label})`, body, `تقرير_التميز_الشامل_${today}`, true);
    }
  };

  async function saveHtmlAsDoc(htmlContent, format, baseName, landscape) {
    if (format === 'pdf' && window.electronAPI && window.electronAPI.savePDF) {
      const res = await window.electronAPI.savePDF({ defaultName: `${baseName}.pdf`, htmlContent, landscape: Boolean(landscape) });
      if (res && res.success) showToast('تم حفظ PDF بنجاح ✓', 'success');
      return;
    }
    if (format === 'word' && window.electronAPI && window.electronAPI.saveWord) {
      const res = await window.electronAPI.saveWord({ defaultName: `${baseName}.doc`, htmlContent });
      if (res && res.success) showToast('تم حفظ Word بنجاح ✓', 'success');
      return;
    }
    const w = window.open('', '_blank');
    if (w) { w.document.write(htmlContent); w.document.close(); w.print(); }
  }

  window.exportReport = async function (type, format, overrideCircle) {
    const circleId = overrideCircle || (document.getElementById('rep-circle-select') || {}).value || 'all';
    const fromDate = (document.getElementById('rep-from-date') || {}).value || '';
    const toDate = (document.getElementById('rep-to-date') || {}).value || '';
    const students = getAccessibleStudents(circleId);
    if (students.length === 0) return showToast('لا يوجد طلاب في النطاق المحدد', 'warning');
    const circleLabel = circleId === 'all' ? 'جميع الحلقات' : ((getCircleById(circleId) || {}).name || '');

    const ranked = students.map((s) => ({
      student: s,
      circle: (getCircleById(s.circleId) || {}).name || '---',
      exc: getStudentExcellence(s.id, fromDate, toDate)
    })).sort((a, b) => b.exc.grandTotal - a.exc.grandTotal);

    if (type === 'certificates') {
      const top = ranked.slice(0, 5);
      const htmls = top.map((r, i) => buildCertificateContent('excellence', r.student, i + 1, circleId, r.circle, r.exc).html);
      if (format === 'preview') {
        return openPrintPreview(`شهادة التفوق — ${top[0].student.name}`, '', `شهادة_تفوق_${top[0].student.name}_${todayStr()}`, true, htmls[0]);
      }
      return await saveHtmlAsDoc(htmls[0], 'pdf', `شهادة_تفوق_${top[0].student.name}_${todayStr()}`, true);
    }

    if (format === 'excel') {
      const xls = getXlsxLib();
      if (!xls) return showToast('تعذر تحميل مكتبة إكسل', 'error');
      const aoa = [['المركز', 'الطالب', 'الحلقة', 'أيام الحضور', 'نقاط الحضور', 'نقاط الحفظ (من 10)', 'نقاط التميز', 'التميز الكلي', 'الغياب'],
        ...ranked.map((r, i) => [i + 1, r.student.name, r.circle, r.exc.attendedDays, r.exc.attendancePoints, r.exc.hifzPoints, r.exc.motivationPoints, r.exc.grandTotal, r.exc.absentDays])];
      const wb = xls.utils.book_new();
      xls.utils.book_append_sheet(wb, xls.utils.aoa_to_sheet(aoa), 'كشف كتاتيب');
      downloadXlsxWorkbook(wb, `تقرير_كتاتيب_${todayStr()}.xlsx`);
      return showToast('تم التصدير إلى إكسل بنجاح ✓', 'success');
    }

    const tbl = `
      <div class="kpi-strip">
        <div class="kpi-box"><span>النطاق</span><strong>${escapeHtml(circleLabel)}</strong></div>
        <div class="kpi-box"><span>الفترة</span><strong>${fromDate || 'البداية'} ← ${toDate || todayStr()}</strong></div>
        <div class="kpi-box"><span>عدد الطلاب</span><strong>${ranked.length}</strong></div>
      </div>
      <table><thead><tr><th>المركز</th><th>الطالب</th><th>الحلقة</th><th>نقاط الحضور</th><th>الحفظ</th><th>نقاط التميز</th><th>المجموع الكلي</th><th>الغياب</th></tr></thead><tbody>` +
      ranked.map((r, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHtml(r.student.name)}</strong></td><td>${escapeHtml(r.circle)}</td><td>${r.exc.attendancePoints}</td><td>${r.exc.hifzPoints}</td><td>${r.exc.motivationPoints}</td><td class="gold-cell">${r.exc.grandTotal}</td><td>${r.exc.absentDays}</td></tr>`).join('') +
      `</tbody></table>`;

    const repTitle = type === 'attendance' ? `كشف الحضور والحفظ (${circleLabel})` : `كشف التميز الشامل (${circleLabel})`;
    if (format === 'preview') {
      return openPrintPreview(repTitle, tbl, `تقرير_كتاتيب_${todayStr()}`, true);
    }
    const html = buildPrintableHtml(repTitle, tbl, true);
    await saveHtmlAsDoc(html, format, `كشف_التميز_${todayStr()}`, true);
  };

  window.exportExcellenceExcel = () => exportReport('points', 'excel', (document.getElementById('exc-circle-select') || {}).value || 'all');
  window.exportExcellencePDF = () => exportReport('points', 'pdf', (document.getElementById('exc-circle-select') || {}).value || 'all');

  // =========================================================================
  // 16. الإعدادات + السحابة + الواتساب + التحديث التلقائي + الاشتراك
  // =========================================================================
  window.renderSettingsTab = async function () {
    document.getElementById('set-center-name').value = appData.center.name || '';
    document.getElementById('set-org-name').value = appData.center.organization || '';
    document.getElementById('set-general-supervisor').value = appData.center.generalSupervisor || '';
    document.getElementById('set-gender').value = appData.center.gender || 'boys';
    const hoEl = document.getElementById('set-hijri-offset');
    if (hoEl) hoEl.value = String(Number(appData.center.hijriOffset) || 0);
    const hpEl = document.getElementById('set-hijri-preview');
    if (hpEl) hpEl.textContent = formatHijriDate(todayStr(), true);
    document.getElementById('set-center-code-display').textContent = appData.center.centerCode;
    const FIXED_MOBILE_URL = 'https://abusarahth-cmd.github.io/halaqat/';
    appData.center.mobileUrl = FIXED_MOBILE_URL;
    const mobInp = document.getElementById('set-mobile-url');
    if (mobInp) {
      mobInp.value = FIXED_MOBILE_URL;
      mobInp.disabled = true;
      mobInp.readOnly = true;
    }
    document.getElementById('set-cloud-url').value = appData.center.cloudUrl || '';
    document.getElementById('set-cloud-key').value = appData.center.cloudAnonKey || '';
    const modeBadge = document.getElementById('settings-cloud-mode-badge');
    if (modeBadge) {
      const cfg = window.KatateebCloud ? window.KatateebCloud.getConfig(appData.center) : { configured: false };
      modeBadge.textContent = cfg.configured ? 'سحابة خاصة مفعّلة ✓' : 'غير مربوط بسحابة خاصة (مطلوب)';
      modeBadge.className = `badge ${cfg.configured ? 'badge-gold' : 'badge-danger'}`;
    }
    document.getElementById('settings-last-sync-text').textContent = appData.center.lastSyncAt
      ? `آخر مزامنة ناجحة: ${new Date(appData.center.lastSyncAt).toLocaleString('ar-SA')}`
      : 'آخر مزامنة: لم تتم بعد';

    renderLinkedDevicesSection();

    const qrEl = document.getElementById('mobile-portal-qr');
    if (qrEl && window.electronAPI && window.electronAPI.generateQR) {
      try {
        const res = await window.electronAPI.generateQR(buildMobilePortalUrl());
        if (res && res.success) qrEl.src = res.dataUrl;
      } catch (e) {}
    }
  };

  window.saveCenterSettings = function () {
    appData.center.name = (document.getElementById('set-center-name').value || '').trim() || 'مجمع حلقات تحفيظ القرآن الكريم';
    appData.center.organization = (document.getElementById('set-org-name').value || '').trim();
    appData.center.generalSupervisor = (document.getElementById('set-general-supervisor').value || '').trim() || 'المشرف العام';
    appData.center.gender = document.getElementById('set-gender').value || 'boys';
    const hoEl = document.getElementById('set-hijri-offset');
    if (hoEl) appData.center.hijriOffset = Math.max(-2, Math.min(2, parseInt(hoEl.value, 10) || 0));
    saveData();
    applyThemeAndHeader();
    refreshAllUI();
    showToast('تم حفظ بيانات المجمع والهوية والتاريخ الهجري بنجاح', 'success');
  };

  window.handleCenterLogoUpload = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      const img = new Image();
      img.onload = function () {
        const canvas = document.createElement('canvas');
        const maxD = 220;
        let w = img.width, h = img.height;
        if (w > maxD || h > maxD) { const r = Math.min(maxD / w, maxD / h); w = Math.round(w * r); h = Math.round(h * r); }
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl || !dataUrl.startsWith('data:image/webp') || dataUrl.length > 55000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        }
        appData.center.logo = dataUrl;
        saveData();
        applyThemeAndHeader();
        showToast('تم رفع الشعار وضغطه بنجاح لتسريع المزامنة ✓', 'success');
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  };

  function sanitizeCloudUrl(raw) {
    if (window.KatateebCloud && typeof window.KatateebCloud.normalizeBaseUrl === 'function') {
      return window.KatateebCloud.normalizeBaseUrl(raw);
    }
    return String(raw || '').trim().replace(/\/rest\/v1(\/.*)?$/i, '').replace(/\/+$/, '');
  }

  window.saveCloudSettings = function () {
    const prevUrl = appData.center.cloudUrl || '';
    const prevKey = appData.center.cloudAnonKey || '';
    appData.center.mobileUrl = 'https://abusarahth-cmd.github.io/halaqat/';
    const cleanUrl = sanitizeCloudUrl((document.getElementById('set-cloud-url') || {}).value);
    const urlEl = document.getElementById('set-cloud-url');
    if (urlEl) urlEl.value = cleanUrl;
    appData.center.cloudUrl = cleanUrl;
    appData.center.cloudAnonKey = (document.getElementById('set-cloud-key').value || '').trim();
    appData.center.privateCloudConfirmed = Boolean(appData.center.cloudUrl && appData.center.cloudAnonKey);
    if (appData.center.cloudUrl !== prevUrl || appData.center.cloudAnonKey !== prevKey) {
      appData.center.lastSyncAt = null;
      appData.center.clearedAt = {};
    }
    hasLocalStructuralChanges = true;
    saveData(true);
    renderSettingsTab();
    updateCloudStatusIndicators();
    showToast('تم حفظ وتفعيل السحابة الخاصة — جاري مزامنة جميع بياناتكم...', 'success');
    triggerCloudSync(true, true);
  };

  function checkMandatoryPrivateCloudSetup() {
    const cfg = window.KatateebCloud ? window.KatateebCloud.getConfig(appData.center) : { configured: false };
    if (cfg.configured) return;
    const urlInp = document.getElementById('mand-cloud-url');
    const keyInp = document.getElementById('mand-cloud-key');
    const fb = document.getElementById('mand-cloud-feedback');
    if (urlInp) urlInp.value = appData.center.cloudUrl || '';
    if (keyInp) keyInp.value = appData.center.cloudAnonKey || '';
    if (fb) fb.style.display = 'none';
    toggleMandatoryCloudMode('new');
    openModal('modal-mandatory-cloud');
  }

  let mandatoryCloudMode = 'new';
  window.toggleMandatoryCloudMode = function (mode) {
    mandatoryCloudMode = (mode === 'join' || mode === 'restore_primary') ? mode : 'new';
    const joinBox = document.getElementById('mand-join-fields');
    const btn = document.getElementById('btn-mand-cloud-submit');
    if (joinBox) joinBox.style.display = (mandatoryCloudMode === 'join' || mandatoryCloudMode === 'restore_primary') ? 'block' : 'none';
    if (btn) {
      if (mandatoryCloudMode === 'join') {
        btn.innerHTML = '<i class="fas fa-sync-alt"></i> ربط الجهاز الإضافي وجلب جميع البيانات';
      } else if (mandatoryCloudMode === 'restore_primary') {
        btn.innerHTML = '<i class="fas fa-user-shield"></i> استعادة مجمعي كـ الجهاز الأساسي والدخول للبرنامج';
      } else {
        btn.innerHTML = '<i class="fas fa-check-circle"></i> اختبار وتفعيل السحابة الخاصة والدخول للبرنامج';
      }
    }
  };

  let pendingSecondDeviceSyncSecret = '';

  function savePrimaryDeviceBackupIfPrimary() {
    try {
      const cfg = window.KatateebCloud ? window.KatateebCloud.getConfig(appData.center) : { configured: false };
      if (!appData.center.isSecondaryDevice && cfg.configured) {
        const snap = Object.assign({}, appData, { archives: [] });
        localStorage.setItem(PRIMARY_BACKUP_KEY, JSON.stringify(snap));
      }
    } catch (e) {}
  }

  function hasPrimaryDeviceBackup() {
    try {
      const raw = localStorage.getItem(PRIMARY_BACKUP_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return Boolean(parsed && parsed.center && parsed.center.cloudUrl && parsed.center.cloudAnonKey);
    } catch (e) {
      return false;
    }
  }

  function updateRestorePrimaryLockButton() {
    const btn = document.getElementById('btn-restore-primary-lock');
    if (!btn) return;
    btn.style.display = hasPrimaryDeviceBackup() ? 'flex' : 'none';
  }

  window.restorePrimaryDeviceFromBackup = function () {
    try {
      const raw = localStorage.getItem(PRIMARY_BACKUP_KEY);
      if (!raw) return showToast('لا توجد نسخة محفوظة للجهاز الأساسي على هذا الكمبيوتر', 'warning');
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.center) return showToast('نسخة الجهاز الأساسي غير صالحة', 'error');
      const existingArchives = Array.isArray(appData.archives) ? appData.archives.slice() : [];
      appData = mergeDefaults(parsed);
      appData.center.isSecondaryDevice = false;
      appData.center.secondaryLinkedAt = null;
      appData.center.privateCloudConfirmed = Boolean(appData.center.cloudUrl && appData.center.cloudAnonKey);
      appData.archives = existingArchives;
      saveData(true);

      currentSession = {
        role: 'admin',
        userId: 'admin',
        userName: appData.center.generalSupervisor || 'المشرف العام',
        allowedCircleIds: null
      };
      const lockEl = document.getElementById('lock-screen');
      if (lockEl) lockEl.classList.add('hidden');
      const errEl = document.getElementById('lock-error');
      if (errEl) errEl.style.display = 'none';
      const mandEl = document.getElementById('modal-mandatory-cloud');
      if (mandEl) mandEl.classList.remove('open');

      applyRoleVisibility();
      refreshAllUI();
      switchTab('dashboard');
      triggerCloudSync(false, false);
      showToast('تمت العودة إلى حساب المشرف الأساسي بنجاح ✓', 'success');
    } catch (err) {
      showToast('تعذر استعادة حساب الجهاز الأساسي: ' + err.message, 'error');
    }
  };

  window.copySecondDeviceLinkCode = function () {
    if (appData.center.isSecondaryDevice) {
      return showToast('صلاحية نسخ كود ربط جهاز ثانٍ متاحة من الجهاز الأساسي فقط!', 'error');
    }
    const cfg = window.KatateebCloud ? window.KatateebCloud.getConfig(appData.center) : { configured: false };
    if (!cfg.configured) return showToast('اربط السحابة الخاصة أولاً في هذا الجهاز ثم انسخ كود الربط', 'warning');
    const code = window.KatateebCloud.encodeSecondDeviceCode(appData.center);
    if (!code) return showToast('تعذر توليد كود الربط', 'error');
    copyTextQuick(code, 'تم نسخ كود ربط الجهاز الثاني ✓ — الصقه في الجهاز الآخر وأدخل الرقم السري فقط');
  };

  window.onPasteSecondDeviceCode = function (prefix) {
    const raw = ((document.getElementById(prefix === 'mand' ? 'mand-join-bundle' : 'link2-bundle-code') || {}).value || '').trim();
    const okEl = document.getElementById('link2-bundle-ok');
    if (!raw || !window.KatateebCloud || !window.KatateebCloud.decodeSecondDeviceCode) {
      if (okEl) okEl.style.display = 'none';
      return;
    }
    const decoded = window.KatateebCloud.decodeSecondDeviceCode(raw);
    if (!decoded) {
      if (okEl) okEl.style.display = 'none';
      return;
    }
    pendingSecondDeviceSyncSecret = decoded.syncSecret || '';
    if (prefix === 'mand') {
      const cEl = document.getElementById('mand-join-code');
      const uEl = document.getElementById('mand-cloud-url');
      const kEl = document.getElementById('mand-cloud-key');
      if (cEl) cEl.value = decoded.centerCode;
      if (uEl) uEl.value = decoded.cloudUrl;
      if (kEl) kEl.value = decoded.cloudAnonKey;
    } else {
      const cEl = document.getElementById('link2-center-code');
      const uEl = document.getElementById('link2-cloud-url');
      const kEl = document.getElementById('link2-cloud-key');
      if (cEl) cEl.value = decoded.centerCode;
      if (uEl) uEl.value = decoded.cloudUrl;
      if (kEl) kEl.value = decoded.cloudAnonKey;
      if (okEl) okEl.style.display = 'block';
    }
  };

  function getLocalAdminDeviceId() {
    let id = '';
    try { id = localStorage.getItem('katateeb_admin_device_id_v1') || ''; } catch (e) {}
    if (!id) {
      id = `DEV-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      try { localStorage.setItem('katateeb_admin_device_id_v1', id); } catch (e) {}
    }
    return id;
  }

  function getLocalComputerName() {
    try {
      if (typeof require === 'function') {
        const os = require('os');
        if (os && typeof os.hostname === 'function') {
          const h = String(os.hostname() || '').trim();
          if (h) return h;
        }
      }
    } catch (e) {}
    return 'جهاز إضافي';
  }

  function checkIfThisSecondaryDeviceRevoked(meta) {
    if (!appData.center.isSecondaryDevice || !meta) return false;
    const myId = getLocalAdminDeviceId();
    const myLinkedMs = Date.parse(appData.center.secondaryLinkedAt || 0) || 0;
    const revokeBeforeMs = meta.secondaryRevokeBefore ? (Date.parse(meta.secondaryRevokeBefore) || 0) : 0;
    if (revokeBeforeMs > 0 && (myLinkedMs === 0 || revokeBeforeMs >= myLinkedMs - 1500)) {
      return true;
    }
    const revList = Array.isArray(meta.revokedDevices) ? meta.revokedDevices : [];
    const hit = revList.find((r) => r && r.id === myId);
    if (hit) {
      const revMs = Date.parse(hit.revokedAt || 0) || 0;
      if (revMs === 0 || revMs >= myLinkedMs - 1500) return true;
    }
    return false;
  }

  function forceLogoutRevokedSecondaryDevice(reasonText) {
    const existingArchives = Array.isArray(appData.archives) ? appData.archives.slice() : [];
    appData = createDefaultData();
    appData.archives = existingArchives;
    saveData(true);
    try {
      const pins = getSavedDesktopPins();
      delete pins.admin;
      localStorage.setItem(SAVED_DESKTOP_PINS_KEY, JSON.stringify(pins));
    } catch (e) {}
    document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
    const lockEl = document.getElementById('lock-screen');
    if (lockEl) lockEl.classList.remove('hidden');
    const pinInp = document.getElementById('unlock-pin-input');
    if (pinInp) pinInp.value = '';
    const errEl = document.getElementById('lock-error');
    if (errEl) {
      errEl.textContent = (reasonText || 'تم تسجيل خروج هذا الجهاز الإضافي وإلغاء ربطه من الجهاز الأساسي للمشرف العام.') + ' (للدخول كجهاز جديد الرقم السري الافتراضي: 2129)';
      errEl.style.display = 'block';
    }
    updateRestorePrimaryLockButton();
    refreshAllUI();
    showToast('تم إنهاء جلسة هذا الجهاز الإضافي', 'warning');
  }

  function registerThisSecondaryDeviceInMeta() {
    const myId = getLocalAdminDeviceId();
    const nowIso = new Date().toISOString();
    appData.center.isSecondaryDevice = true;
    appData.center.secondaryLinkedAt = nowIso;
    const list = Array.isArray(appData.center.linkedDevices) ? appData.center.linkedDevices.slice() : [];
    const idx = list.findIndex((d) => d && d.id === myId);
    const entry = {
      id: myId,
      name: getLocalComputerName(),
      linkedAt: nowIso,
      lastSeenAt: nowIso
    };
    if (idx >= 0) list[idx] = entry;
    else list.unshift(entry);
    appData.center.linkedDevices = list;
    appData.center.revokedDevices = (appData.center.revokedDevices || []).filter((r) => r && r.id !== myId);
  }

  function renderLinkedDevicesSection() {
    const badge = document.getElementById('device-role-status-badge');
    const controls = document.getElementById('primary-device-controls');
    const wrap = document.getElementById('linked-devices-list');
    if (!wrap) return;

    const isSec = Boolean(appData.center.isSecondaryDevice);
    if (badge) {
      badge.textContent = isSec ? 'جهاز إضافي مرتبط بالجهاز الأساسي' : 'الجهاز الأساسي (يتحكم بالأجهزة المرتبطة)';
      badge.className = `badge ${isSec ? 'badge-info' : 'badge-success'}`;
    }
    if (controls) controls.style.display = isSec ? 'none' : 'flex';
    // الجهاز الإضافي لا يملك صلاحية نسخ كود ربط جهاز آخر أو ربط جهاز جديد
    const copyLinkBtn = document.getElementById('btn-copy-second-device-code');
    if (copyLinkBtn) copyLinkBtn.style.display = isSec ? 'none' : 'inline-flex';
    const linkSecBtn = document.getElementById('btn-settings-link-second');
    if (linkSecBtn) linkSecBtn.style.display = isSec ? 'none' : 'inline-flex';

    if (isSec) {
      const linkedDate = appData.center.secondaryLinkedAt ? new Date(appData.center.secondaryLinkedAt).toLocaleString('ar-SA') : '---';
      wrap.innerHTML = `
        <div style="background:#eff6ff;border:1.5px solid #93c5fd;border-radius:0.8rem;padding:0.8rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
          <div style="font-size:0.83rem;color:#1e3a8a;font-weight:700;">
            <i class="fas fa-laptop"></i> هذا الجهاز يعمل كـ <strong>جهاز إضافي مرتبط</strong> (${escapeHtml(getLocalComputerName())} • ${escapeHtml(getLocalAdminDeviceId())}) منذ ${escapeHtml(linkedDate)}.
          </div>
          <button type="button" class="btn btn-sm btn-danger" onclick="unlinkThisSecondaryDevice()"><i class="fas fa-sign-out-alt"></i> فصل هذا الجهاز وتسجيل الخروج</button>
        </div>
      `;
      return;
    }

    const devices = Array.isArray(appData.center.linkedDevices) ? appData.center.linkedDevices : [];
    if (devices.length === 0) {
      wrap.innerHTML = `
        <div style="background:#f8fafc;border:1px dashed var(--border);border-radius:0.8rem;padding:0.85rem 1rem;font-size:0.82rem;color:var(--text-muted);font-weight:700;text-align:center;">
          لا توجد أجهزة إضافية مرتبطة حالياً. عند ربط جهاز ثانٍ باستخدام «كود ربط الجهاز الثاني» سيظهر هنا تلقائياً مع زر لتسجيل خروجه في أي وقت.
        </div>
      `;
      return;
    }

    wrap.innerHTML = devices.map((d) => {
      const lTime = d.linkedAt ? new Date(d.linkedAt).toLocaleString('ar-SA') : '---';
      const sTime = d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString('ar-SA') : lTime;
      return `
        <div style="background:#fff;border:1.5px solid #bfdbfe;border-right:4px solid #1d4ed8;border-radius:0.8rem;padding:0.7rem 0.95rem;margin-bottom:0.55rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
          <div>
            <div style="font-weight:900;font-size:0.9rem;color:#1e3a8a;">
              <i class="fas fa-desktop" style="color:#2563eb;margin-left:5px;"></i>${escapeHtml(d.name || 'جهاز إضافي')}
              <code style="font-size:0.75rem;background:#eff6ff;color:#1e40af;padding:2px 7px;border-radius:5px;margin-right:6px;">${escapeHtml(d.id || '')}</code>
            </div>
            <div style="font-size:0.76rem;color:var(--text-muted);font-weight:700;margin-top:2px;">
              تاريخ الربط: ${escapeHtml(lTime)} | آخر نشاط: ${escapeHtml(sTime)}
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-danger" onclick="revokeSecondaryDevice('${escapeHtml(d.id || '')}')">
            <i class="fas fa-sign-out-alt"></i> تسجيل خروج هذا الجهاز
          </button>
        </div>
      `;
    }).join('');
  }

  window.refreshLinkedDevicesNow = async function () {
    await triggerCloudSync(true, false);
    renderLinkedDevicesSection();
  };

  window.revokeSecondaryDevice = async function (deviceId) {
    if (appData.center.isSecondaryDevice) return showToast('هذا الإجراء متاح من الجهاز الأساسي فقط', 'warning');
    const dev = (appData.center.linkedDevices || []).find((d) => d && d.id === deviceId);
    const label = dev ? `${dev.name} (${dev.id})` : deviceId;
    if (!(await appConfirm(`هل تريد تسجيل خروج الجهاز الإضافي «${label}» وإلغاء ربطه فوراً؟\nسيتم طرد الجهاز الإضافي وحذف بيانات المجمع منه تلقائياً عند أول اتصال.`, 'تسجيل خروج جهاز إضافي'))) return;

    const nowIso = new Date().toISOString();
    appData.center.linkedDevices = (appData.center.linkedDevices || []).filter((d) => d && d.id !== deviceId);
    const rev = (appData.center.revokedDevices || []).filter((r) => r && r.id !== deviceId);
    rev.push({ id: deviceId, revokedAt: nowIso });
    appData.center.revokedDevices = rev.slice(-50);
    hasLocalStructuralChanges = true;
    saveData(true);
    renderLinkedDevicesSection();
    showToast(`تم تسجيل خروج «${label}» — جاري إرسال أمر الفصل عبر السحابة ✓`, 'warning');
    await triggerCloudSync(true, true);
  };

  window.revokeAllSecondaryDevices = async function () {
    if (appData.center.isSecondaryDevice) return showToast('هذا الإجراء متاح من الجهاز الأساسي فقط', 'warning');
    if (!(await appConfirm('هل تريد تسجيل خروج جميع الأجهزة الإضافية المرتبطة حالياً وإلغاء ربطها فوراً؟\nلن يتأثر جهازك الأساسي أبداً، وسيتم تسجيل خروج كل جهاز إضافي تلقائياً.', 'تسجيل خروج جميع الأجهزة الإضافية'))) return;

    const nowIso = new Date().toISOString();
    const prevList = appData.center.linkedDevices || [];
    const rev = Array.isArray(appData.center.revokedDevices) ? appData.center.revokedDevices.slice() : [];
    prevList.forEach((d) => {
      if (d && d.id && !rev.some((r) => r && r.id === d.id)) rev.push({ id: d.id, revokedAt: nowIso });
    });
    appData.center.linkedDevices = [];
    appData.center.revokedDevices = rev.slice(-50);
    appData.center.secondaryRevokeBefore = nowIso;
    hasLocalStructuralChanges = true;
    saveData(true);
    renderLinkedDevicesSection();
    showToast('تم إصدار أمر تسجيل خروج لجميع الأجهزة الإضافية وجاري المزامنة ✓', 'warning');
    await triggerCloudSync(true, true);
  };

  window.unlinkThisSecondaryDevice = async function () {
    if (!appData.center.isSecondaryDevice) return;
    if (!(await appConfirm('هل تريد فصل هذا الجهاز الإضافي وتسجيل الخروج منه؟ (لن تتأثر بيانات السحابة أو الجهاز الأساسي)', 'فصل الجهاز الإضافي'))) return;
    const myId = getLocalAdminDeviceId();
    appData.center.linkedDevices = (appData.center.linkedDevices || []).filter((d) => d && d.id !== myId);
    try {
      await window.KatateebCloud.syncSupervisor(appData);
    } catch (e) {}
    if (hasPrimaryDeviceBackup()) {
      const goBackPrimary = await appConfirm('يوجد حساب «جهاز أساسي» محفوظ على هذا الكمبيوتر مسبقاً. هل تريد العودة إليه مباشرة الآن؟', 'العودة للجهاز الأساسي');
      if (goBackPrimary) {
        window.restorePrimaryDeviceFromBackup();
        return;
      }
    }
    forceLogoutRevokedSecondaryDevice('تم فصل هذا الجهاز الإضافي وتسجيل الخروج بنجاح.');
  };

  function applyPulledAdminState(pulled, cloudUrl, cloudKey, inheritedSyncSecret) {
    const meta = pulled.centerMeta || {};
    // التحقق الفوري مما إذا كان الجهاز الأساسي قد أصدر أمر تسجيل خروج لهذا الجهاز الإضافي
    if (checkIfThisSecondaryDeviceRevoked(meta)) {
      forceLogoutRevokedSecondaryDevice('تم تسجيل خروج هذا الجهاز الإضافي وإلغاء ربطه من الجهاز الأساسي للمشرف العام.');
      return false;
    }

    const existingArchives = Array.isArray(appData.archives) ? appData.archives.slice() : [];
    const oldTeacherPins = new Map((appData.teachers || []).map((t) => [t.id, t.pin]));
    const oldSupPins = new Map((appData.supervisors || []).map((s) => [s.id, s.pin]));

    appData.center.centerCode = pulled.centerCode || appData.center.centerCode;
    appData.center.cloudUrl = sanitizeCloudUrl(cloudUrl);
    appData.center.cloudAnonKey = String(cloudKey || '').trim();
    if (inheritedSyncSecret) appData.center.syncSecret = String(inheritedSyncSecret).trim();
    appData.center.privateCloudConfirmed = true;
    if (meta.name) appData.center.name = meta.name;
    if (meta.organization !== undefined) appData.center.organization = meta.organization;
    if (meta.gender) appData.center.gender = meta.gender;
    if (meta.generalSupervisor) appData.center.generalSupervisor = meta.generalSupervisor;
    if (meta.hijriOffset !== undefined) appData.center.hijriOffset = Number(meta.hijriOffset) || 0;
    if (meta.logo !== undefined) appData.center.logo = meta.logo || '';
    if (meta.pin) appData.center.pin = String(meta.pin);
    if (meta.clearedAt && typeof meta.clearedAt === 'object') appData.center.clearedAt = meta.clearedAt;
    if (Array.isArray(meta.linkedDevices)) appData.center.linkedDevices = meta.linkedDevices;
    if (Array.isArray(meta.revokedDevices)) appData.center.revokedDevices = meta.revokedDevices;
    if (meta.secondaryRevokeBefore !== undefined) appData.center.secondaryRevokeBefore = meta.secondaryRevokeBefore;
    if (Array.isArray(meta.pointCriteria) && meta.pointCriteria.length > 0) appData.pointCriteria = meta.pointCriteria;

    appData.circles = pulled.circles || [];
    appData.teachers = (pulled.teachers || []).map((t) => Object.assign({}, t, {
      pin: t.pin || oldTeacherPins.get(t.id) || ''
    }));
    appData.supervisors = (pulled.supervisors || []).map((s) => Object.assign({}, s, {
      pin: s.pin || oldSupPins.get(s.id) || ''
    }));
    appData.students = pulled.students || [];
    appData.dailyLogs = deduplicateDailyLogs(pulled.dailyLogs || [], appData.students);
    appData.teacherLogs = pulled.teacherLogs || [];
    appData.pointLogs = pulled.pointLogs || [];
    appData.guardianAccounts = Object.assign({}, appData.guardianAccounts || {}, pulled.guardianAccounts || {});
    syncGuardianAccountsFromStudents(true);
    // الحفاظ الكامل على الأرشيف المحلي لهذا الجهاز دون أي مساس
    appData.archives = existingArchives;
    appData.center.lastSyncAt = pulled.serverTime || new Date().toISOString();
    hasLocalStructuralChanges = false;
    return true;
  }

  let linkSecondDeviceFromLock = false;
  window.openLinkSecondDeviceModal = function (fromLock) {
    linkSecondDeviceFromLock = Boolean(fromLock);
    pendingSecondDeviceSyncSecret = '';
    const bundleEl = document.getElementById('link2-bundle-code');
    const okEl = document.getElementById('link2-bundle-ok');
    const codeEl = document.getElementById('link2-center-code');
    const pinEl = document.getElementById('link2-admin-pin');
    const urlEl = document.getElementById('link2-cloud-url');
    const keyEl = document.getElementById('link2-cloud-key');
    const fb = document.getElementById('link2-feedback');
    if (bundleEl) bundleEl.value = '';
    if (okEl) okEl.style.display = 'none';
    if (codeEl) codeEl.value = (!fromLock && appData.center.centerCode) ? appData.center.centerCode : '';
    if (pinEl) pinEl.value = '';
    if (urlEl) urlEl.value = appData.center.cloudUrl || '';
    if (keyEl) keyEl.value = appData.center.cloudAnonKey || '';
    if (fb) fb.style.display = 'none';
    openModal('modal-link-second-device');
  };

  window.submitLinkSecondDevice = async function () {
    const bundleRaw = ((document.getElementById('link2-bundle-code') || {}).value || '').trim();
    if (bundleRaw) onPasteSecondDeviceCode('link2');

    const code = ((document.getElementById('link2-center-code') || {}).value || '').trim().toUpperCase();
    const pin = ((document.getElementById('link2-admin-pin') || {}).value || '').trim();
    const urlEl = document.getElementById('link2-cloud-url');
    const url = sanitizeCloudUrl(urlEl ? urlEl.value : '');
    if (urlEl) urlEl.value = url;
    const key = ((document.getElementById('link2-cloud-key') || {}).value || '').trim();
    const fb = document.getElementById('link2-feedback');
    const btn = document.getElementById('btn-link2-submit');
    const showFb = (txt, kind) => {
      if (!fb) return;
      fb.style.display = 'block';
      fb.style.background = kind === 'ok' ? '#ecfdf5' : kind === 'err' ? '#fef2f2' : '#eff6ff';
      fb.style.color = kind === 'ok' ? '#065f46' : kind === 'err' ? '#991b1b' : '#1e40af';
      fb.style.border = kind === 'ok' ? '1px solid #86efac' : kind === 'err' ? '1px solid #fecaca' : '1px solid #bfdbfe';
      fb.textContent = txt;
    };

    if (!pin) return showFb('يرجى إدخال الرقم السري للمشرف العام.', 'err');
    if (!code || !url || !key) {
      const det = document.getElementById('link2-manual-details');
      if (det) det.open = true;
      return showFb('الصق «كود ربط الجهاز الثاني» من إعدادات الجهاز الأساسي (أو أدخل رمز المجمع ورابط ومفتاح السحابة يدوياً بالأسفل).', 'err');
    }

    if (btn) btn.disabled = true;
    showFb('⏳ جاري التحقق من رمز المجمع والرقم السري وجلب جميع البيانات من السحابة...', 'info');
    try {
      const pulled = await window.KatateebCloud.pullAdminDeviceState(url, key, code, pin);
      if (!pulled.success) {
        return showFb(pulled.message || 'تعذر الربط بالمجمع', 'err');
      }
      // حفظ نسخة أمان من الجهاز الأساسي قبل التحول لوضع الجهاز الإضافي (للعودة بضغطة زر لو كان نفس الكمبيوتر)
      savePrimaryDeviceBackupIfPrimary();
      // إعادة ضبط حالة الجهاز كجهاز إضافي جديد ثم تطبيق البيانات وتسجيل الجهاز في القائمة السحابية ليظهر في الجهاز الأساسي
      appData.center.isSecondaryDevice = false;
      appData.center.secondaryLinkedAt = null;
      applyPulledAdminState(pulled, url, key, pendingSecondDeviceSyncSecret);
      registerThisSecondaryDeviceInMeta();
      saveData(true);
      const pins = getSavedDesktopPins();
      pins.admin = pin;
      localStorage.setItem(SAVED_DESKTOP_PINS_KEY, JSON.stringify(pins));
      // رفع تسجيل الجهاز الإضافي فوراً للسحابة ليظهر في إعدادات الجهاز الأساسي
      try { await window.KatateebCloud.syncSupervisor(appData); } catch (e) {}

      showFb(`✅ تم ربط الجهاز الثاني بمجمع «${appData.center.name}» وجلب ${appData.students.length} طالباً بنجاح!`, 'ok');
      setTimeout(() => {
        closeModal('modal-link-second-device');
        const mandEl = document.getElementById('modal-mandatory-cloud');
        if (mandEl) mandEl.classList.remove('open');
        if (linkSecondDeviceFromLock) {
          currentSession = {
            role: 'admin',
            userId: 'admin',
            userName: appData.center.generalSupervisor || 'المشرف العام',
            allowedCircleIds: null
          };
          const lockEl = document.getElementById('lock-screen');
          if (lockEl) lockEl.classList.add('hidden');
          applyRoleVisibility();
          switchTab('dashboard');
        }
        refreshAllUI();
        updateCloudStatusIndicators();
        showToast(`تم ربط الجهاز الثاني بنجاح — يعمل الآن متزامناً مع الجهاز الأول ✓`, 'success');
      }, 800);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.toggleMandatoryCloudKeyVisibility = function () {
    const inp = document.getElementById('mand-cloud-key');
    const ic = document.getElementById('mand-cloud-key-eye');
    if (!inp) return;
    const isPwd = inp.type === 'password';
    inp.type = isPwd ? 'text' : 'password';
    if (ic) ic.className = isPwd ? 'fas fa-eye-slash' : 'fas fa-eye';
  };

  window.submitMandatoryPrivateCloud = async function () {
    if (mandatoryCloudMode === 'join' || mandatoryCloudMode === 'restore_primary') {
      const bRaw = ((document.getElementById('mand-join-bundle') || {}).value || '').trim();
      if (bRaw) onPasteSecondDeviceCode('mand');
    }
    const urlEl = document.getElementById('mand-cloud-url');
    const url = sanitizeCloudUrl(urlEl ? urlEl.value : '');
    if (urlEl) urlEl.value = url;
    const key = (document.getElementById('mand-cloud-key').value || '').trim();
    const fb = document.getElementById('mand-cloud-feedback');
    const btn = document.getElementById('btn-mand-cloud-submit');
    const showFb = (txt, kind) => {
      if (!fb) return;
      fb.style.display = 'block';
      fb.style.background = kind === 'ok' ? '#ecfdf5' : kind === 'err' ? '#fef2f2' : '#eff6ff';
      fb.style.color = kind === 'ok' ? '#065f46' : kind === 'err' ? '#991b1b' : '#1e40af';
      fb.style.border = kind === 'ok' ? '1px solid #86efac' : kind === 'err' ? '1px solid #fecaca' : '1px solid #bfdbfe';
      fb.textContent = txt;
    };

    if (!url || !key) {
      return showFb('يرجى إدخال رابط السحابة الخاصة (Supabase Project URL) ومفتاحها (Anon Public Key) أولاً.', 'err');
    }
    if (!/^https?:\/\//i.test(url)) {
      return showFb('رابط السحابة يجب أن يبدأ بـ https:// (مثال: https://xxxxxxxx.supabase.co)', 'err');
    }

    if (mandatoryCloudMode === 'join' || mandatoryCloudMode === 'restore_primary') {
      const isRestorePrimary = mandatoryCloudMode === 'restore_primary';
      const code = ((document.getElementById('mand-join-code') || {}).value || '').trim().toUpperCase();
      const pin = ((document.getElementById('mand-join-pin') || {}).value || '').trim();
      if (!code || !pin) {
        return showFb('يرجى إدخال رمز المجمع والرقم السري للمشرف العام.', 'err');
      }
      if (btn) btn.disabled = true;
      showFb(isRestorePrimary ? '⏳ جاري استعادة بيانات مجمعك كـ الجهاز الأساسي من السحابة...' : '⏳ جاري التحقق من رمز المجمع والرقم السري وجلب جميع بيانات الحلقات...', 'info');
      try {
        const pulled = await window.KatateebCloud.pullAdminDeviceState(url, key, code, pin);
        if (!pulled.success) return showFb(pulled.message || 'فشل الربط بالمجمع', 'err');
        if (!isRestorePrimary) savePrimaryDeviceBackupIfPrimary();
        appData.center.isSecondaryDevice = false;
        appData.center.secondaryLinkedAt = null;
        applyPulledAdminState(pulled, url, key, pendingSecondDeviceSyncSecret);
        if (!isRestorePrimary) {
          registerThisSecondaryDeviceInMeta();
        }
        saveData(true);
        const pins = getSavedDesktopPins();
        pins.admin = pin;
        localStorage.setItem(SAVED_DESKTOP_PINS_KEY, JSON.stringify(pins));
        if (!isRestorePrimary) {
          try { await window.KatateebCloud.syncSupervisor(appData); } catch (e) {}
        }
        showFb(isRestorePrimary
          ? `✅ تمت استعادة مجمع «${appData.center.name}» بنجاح بصلاحية «الجهاز الأساسي»!`
          : `✅ تم ربط الجهاز الإضافي بمجمع «${appData.center.name}» بنجاح!`, 'ok');
        setTimeout(() => {
          const el = document.getElementById('modal-mandatory-cloud');
          if (el) el.classList.remove('open');
          refreshAllUI();
          updateCloudStatusIndicators();
        }, 850);
      } finally {
        if (btn) btn.disabled = false;
      }
      return;
    }

    if (btn) btn.disabled = true;
    showFb('⏳ جاري اختبار الاتصال بسحابتك الخاصة والتحقق من تنفيذ كود التأسيس (SQL)...', 'info');
    try {
      const res = window.KatateebCloud && window.KatateebCloud.testCloudConnection
        ? await window.KatateebCloud.testCloudConnection(url, key)
        : { ok: true, message: 'تم الاتصال بنجاح ✓' };
      if (!res.ok) {
        showFb(res.message, 'err');
        return;
      }
      appData.center.mobileUrl = 'https://abusarahth-cmd.github.io/halaqat/';
      appData.center.cloudUrl = url;
      appData.center.cloudAnonKey = key;
      appData.center.privateCloudConfirmed = true;
      appData.center.lastSyncAt = null;
      appData.center.clearedAt = {};
      hasLocalStructuralChanges = true;
      saveData(true);
      showFb('✅ تم التحقق وتفعيل سحابتك الخاصة بنجاح! جاري فتح البرنامج ومزامنة البيانات...', 'ok');
      setTimeout(() => {
        const el = document.getElementById('modal-mandatory-cloud');
        if (el) el.classList.remove('open');
        refreshAllUI();
        updateCloudStatusIndicators();
        triggerCloudSync(true, true);
      }, 900);
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  window.toggleCloudKeyVisibility = function () {
    const inp = document.getElementById('set-cloud-key');
    const ic = document.getElementById('cloud-key-eye-icon');
    if (!inp) return;
    const isPwd = inp.type === 'password';
    inp.type = isPwd ? 'text' : 'password';
    if (ic) ic.className = isPwd ? 'fas fa-eye-slash' : 'fas fa-eye';
  };

  window.testAndSaveCloudSettings = async function () {
    const urlEl = document.getElementById('set-cloud-url');
    const url = sanitizeCloudUrl(urlEl ? urlEl.value : '');
    if (urlEl) urlEl.value = url;
    const key = (document.getElementById('set-cloud-key').value || '').trim();
    const fb = document.getElementById('cloud-test-feedback');
    if (fb) {
      fb.style.display = 'block';
      fb.style.background = '#eff6ff';
      fb.style.color = '#1e40af';
      fb.style.border = '1px solid #bfdbfe';
      fb.textContent = '⏳ جاري اختبار الاتصال بالسحابة والتحقق من الجداول والدوال...';
    }
    if (!window.KatateebCloud || !window.KatateebCloud.testCloudConnection) {
      return window.saveCloudSettings();
    }
    const res = await window.KatateebCloud.testCloudConnection(url, key);
    if (fb) {
      fb.style.display = 'block';
      fb.style.background = res.ok ? '#ecfdf5' : '#fef2f2';
      fb.style.color = res.ok ? '#065f46' : '#991b1b';
      fb.style.border = res.ok ? '1px solid #86efac' : '1px solid #fecaca';
      fb.textContent = res.message;
    }
    if (res.ok) {
      window.saveCloudSettings();
    } else {
      showToast('لم يتم الحفظ: تحقق من رابط ومفتاح السحابة وكود التأسيس SQL', 'error');
    }
  };

  window.resetToDefaultCloud = async function () {
    if (!(await appConfirm('هل تريد إعادة البرنامج للعمل على السحابة الافتراضية المشتركة؟', 'استعادة السحابة الافتراضية'))) return;
    appData.center.cloudUrl = (window.KatateebCloud && window.KatateebCloud.DEFAULT_CLOUD_URL) || '';
    appData.center.cloudAnonKey = (window.KatateebCloud && window.KatateebCloud.DEFAULT_CLOUD_ANON_KEY) || '';
    appData.center.lastSyncAt = null;
    saveData(true);
    renderSettingsTab();
    updateCloudStatusIndicators();
    const fb = document.getElementById('cloud-test-feedback');
    if (fb) fb.style.display = 'none';
    showToast('تمت العودة للسحابة الافتراضية بنجاح', 'success');
    triggerCloudSync(true);
  };

  let cachedCloudSqlSchema = '';
  async function loadCloudSqlSchemaText() {
    if (cachedCloudSqlSchema) return cachedCloudSqlSchema;
    try {
      const res = await fetch('supabase-schema.sql');
      if (res && res.ok) {
        cachedCloudSqlSchema = await res.text();
        return cachedCloudSqlSchema;
      }
    } catch (e) {}
    return '-- تعذر تحميل ملف supabase-schema.sql تلقائياً، يمكنك نسخه من مجلد البرنامج.';
  }

  window.openCloudSetupGuideModal = async function () {
    openModal('modal-cloud-guide');
    const box = document.getElementById('cloud-schema-sql-box');
    if (box) {
      box.value = 'جاري تحميل كود التأسيس (SQL)...';
      box.value = await loadCloudSqlSchemaText();
    }
  };

  window.copyCloudSchemaSql = async function () {
    const sql = await loadCloudSqlSchemaText();
    copyTextQuick(sql, 'تم نسخ كود تأسيس السحابة (SQL) بالكامل ✓ — الصقه في SQL Editor داخل Supabase واضغط Run');
  };

  window.downloadCloudSchemaSql = async function () {
    const sql = await loadCloudSqlSchemaText();
    const blob = new Blob([sql], { type: 'text/sql;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'katateeb-supabase-schema.sql';
    a.click();
    showToast('تم تحميل ملف تأسيس السحابة (SQL) ✓', 'success');
  };

  window.printCloudSetupGuide = function () {
    const el = document.getElementById('cloud-guide-printable-content');
    if (!el) return;
    openPrintPreview(
      'دليل إعداد وربط السحابة الخاصة المجانية لحلقات التحفيظ (Supabase)',
      `<div style="line-height:1.95;font-size:13.5px;">${el.innerHTML}</div>`,
      `دليل_إعداد_السحابة_الخاصة_كتاتيب`,
      false
    );
  };

  window.copyMobilePortalLink = () => copyTextQuick(buildMobilePortalUrl(), 'تم نسخ رابط الجوال المربوط برمز المجمع');

  window.changeAdminPin = function () {
    const cur = (document.getElementById('change-current-pin').value || '').trim();
    const nxt = (document.getElementById('change-new-pin').value || '').trim();
    if (cur !== String(appData.center.pin || '2129')) return showToast('الرقم السري الحالي غير صحيح', 'error');
    if (nxt.length < 4) return showToast('يجب أن يكون 4 أرقام على الأقل', 'warning');
    appData.center.pin = nxt;
    saveData();
    document.getElementById('change-current-pin').value = '';
    document.getElementById('change-new-pin').value = '';
    showToast('تم تحديث الرقم السري للمشرف العام بنجاح', 'success');
  };

  // تصدير واستعادة النسخة الاحتياطية الكاملة لجميع تبويبات وبيانات البرنامج
  window.exportFullBackup = function () {
    const pkg = {
      backupFormat: 'katateeb_full_backup_v2',
      appVersion: '31.0.0',
      exportedAt: new Date().toISOString(),
      hijriDate: formatHijriDate(todayStr(), true),
      counts: {
        circles: (appData.circles || []).length,
        teachers: (appData.teachers || []).length,
        supervisors: (appData.supervisors || []).length,
        students: (appData.students || []).length,
        dailyLogs: (appData.dailyLogs || []).length,
        teacherLogs: (appData.teacherLogs || []).length,
        pointLogs: (appData.pointLogs || []).length,
        pointCriteria: (appData.pointCriteria || []).length,
        archives: (appData.archives || []).length
      },
      appData: appData
    };
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `نسخة_احتياطية_شاملة_كتاتيب_${todayStr()}.json`;
    a.click();
    const c = pkg.counts;
    showToast(`تم تصدير النسخة الكاملة (${c.circles} حلقة، ${c.teachers} معلم، ${c.supervisors} مشرف، ${c.students} طالب، ${c.dailyLogs + c.teacherLogs + c.pointLogs} سجل) ✓`, 'success');
  };

  window.importFullBackup = function (ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async function (e) {
      try {
        const parsed = JSON.parse(e.target.result);
        const payload = (parsed && parsed.backupFormat && parsed.appData && parsed.appData.center) ? parsed.appData : parsed;
        if (!payload || !payload.center) throw new Error('ملف النسخة الاحتياطية غير صالح');
        const cCir = (payload.circles || []).length;
        const cTch = (payload.teachers || []).length;
        const cSup = (payload.supervisors || []).length;
        const cStd = (payload.students || []).length;
        const cLogs = (payload.dailyLogs || []).length + (payload.teacherLogs || []).length + (payload.pointLogs || []).length;
        const confirmMsg = `سيتم استعادة النسخة الاحتياطية الكاملة لجميع التبويبات:\n• الحلقات: ${cCir} | المعلمون: ${cTch} | المشرفون: ${cSup}\n• الطلاب: ${cStd} | إجمالي السجلات: ${cLogs}\nهل أنت متأكد من استبدال البيانات الحالية ومزامنتها سحابياً؟`;
        if (!(await appConfirm(confirmMsg, 'استعادة النسخة الاحتياطية الكاملة'))) {
          ev.target.value = '';
          return;
        }
        const existingArchives = Array.isArray(appData.archives) ? appData.archives.slice() : [];
        appData = mergeDefaults(payload);
        // الحفاظ على جميع السنوات الموجودة في مستودع الأرشيف ودمج أي أرشيفات قادمة من ملف النسخة
        const archMap = new Map();
        existingArchives.forEach((a) => { if (a && a.id) archMap.set(a.id, a); });
        (appData.archives || []).forEach((a) => { if (a && a.id && !archMap.has(a.id)) archMap.set(a.id, a); });
        appData.archives = Array.from(archMap.values()).sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
        saveArchivesVaultToDisk();
        // إعادة ضبط طوابع المسح حتى لا تُحجب السجلات المستعادة عند المزامنة
        appData.center.clearedAt = {};
        saveData(true);
        refreshAllUI();
        showToast('تم استعادة جميع بيانات وتبويبات البرنامج بنجاح — جاري رفعها للسحابة ✓', 'success');
        triggerCloudSync(true);
      } catch (err) { showToast('فشل الاستعادة: ' + err.message, 'error'); }
      ev.target.value = '';
    };
    reader.readAsText(file, 'utf8');
  };

  // مسح جميع البيانات من البرنامج ومن السحابة لكل تبويب مع رسالة تأكيد أمان (للمشرف العام فقط)
  window.wipeTabData = async function (scope) {
    if (currentSession.role !== 'admin') {
      return showToast('عملية المسح متاحة للمشرف العام فقط', 'warning');
    }
    const labels = {
      circles: 'جميع الحلقات والمعلمين',
      supervisors: 'جميع مشرفي الحلقات',
      students: 'جميع بيانات الطلاب وسجلاتهم',
      attendance: 'جميع سجلات حركة حضور الطلاب',
      teachers_att: 'جميع سجلات حضور المعلمين',
      hifz: 'جميع درجات وسجلات الحفظ',
      points: 'جميع سجلات نقاط التحفيز',
      excellence: 'جميع سجلات التميز (الحضور والحفظ ونقاط التحفيز)',
      all: 'جميع بيانات البرنامج بالكامل (الحلقات والمعلمين والمشرفين والطلاب والحضور والحفظ والنقاط)'
    };
    const label = labels[scope] || labels.all;
    const ok = await appConfirm(
      `هل أنت متأكد من مسح ${label} نهائياً من البرنامج وتفريغ السحابة؟\n⚠️ تحذير: سيتم حذف هذه البيانات من السحابة ومن جميع أجهزة المعلمين والمشرفين.\n✅ ملاحظة مهمة: جميع المحفوظات والسنوات الموجودة في تبويب «الأرشيف» لن تتأثر وستبقى محفوظة وسليمة 100%.`,
      'تأكيد مسح البيانات وتفريغ السحابة'
    );
    if (!ok) return;

    const nowIso = new Date().toISOString();
    appData.center.clearedAt = appData.center.clearedAt || {};

    if (scope === 'circles') {
      appData.circles = [];
      appData.teachers = [];
      appData.students.forEach((s) => { s.circleId = ''; });
      appData.supervisors.forEach((sup) => { sup.circleIds = []; });
    } else if (scope === 'supervisors') {
      appData.supervisors = [];
    } else if (scope === 'students') {
      appData.students = [];
      appData.guardianAccounts = {};
      appData.dailyLogs = [];
      appData.pointLogs = [];
      appData.center.clearedAt.dailyLogs = nowIso;
      appData.center.clearedAt.pointLogs = nowIso;
    } else if (scope === 'attendance') {
      appData.dailyLogs = [];
      appData.center.clearedAt.dailyLogs = nowIso;
    } else if (scope === 'teachers_att') {
      appData.teacherLogs = [];
      appData.center.clearedAt.teacherLogs = nowIso;
    } else if (scope === 'hifz') {
      appData.dailyLogs.forEach((l) => {
        l.hifzScore = '';
        l.hifzGrade = '';
        l.hifzSurah = '';
        l.reviewText = '';
        l.reviewGrade = '';
        l.updatedAt = nowIso;
      });
    } else if (scope === 'points') {
      appData.pointLogs = [];
      appData.center.clearedAt.pointLogs = nowIso;
    } else if (scope === 'excellence') {
      appData.dailyLogs = [];
      appData.pointLogs = [];
      appData.center.clearedAt.dailyLogs = nowIso;
      appData.center.clearedAt.pointLogs = nowIso;
    } else {
      // مسح شامل لجميع البيانات النشطة وتفريغ السحابة مع الحفاظ التام على المحفوظات في الأرشيف وإعدادات السحابة
      appData.circles = [];
      appData.teachers = [];
      appData.supervisors = [];
      appData.students = [];
      appData.guardianAccounts = {};
      appData.dailyLogs = [];
      appData.teacherLogs = [];
      appData.pointLogs = [];
      appData.center.clearedAt = {
        all: nowIso,
        dailyLogs: nowIso,
        teacherLogs: nowIso,
        pointLogs: nowIso
      };
    }

    hasLocalStructuralChanges = true;
    saveData(true);
    refreshAllUI();
    showToast(`تم مسح ${label} محلياً — جاري تفريغ السحابة الآن (مع بقاء الأرشيف سليماً)...`, 'warning');
    await triggerCloudSync(true, true);
  };

  function updateCloudStatusIndicators(customText, badgeClass) {
    const cfg = window.KatateebCloud ? window.KatateebCloud.getConfig(appData.center) : { configured: false };
    const topBtn = document.getElementById('btn-top-cloud-sync');
    const topTxt = document.getElementById('top-cloud-status-text');
    const setBadge = document.getElementById('settings-cloud-badge');
    if (customText) {
      if (topTxt) topTxt.textContent = customText;
      if (topBtn && badgeClass) topBtn.className = `badge ${badgeClass}`;
      return;
    }
    if (!cfg.configured) {
      if (topTxt) topTxt.textContent = 'يتطلب إعداد سحابة';
      if (topBtn) topBtn.className = 'badge badge-danger';
      if (setBadge) { setBadge.textContent = 'يتطلب إعداد السحابة'; setBadge.className = 'badge badge-danger'; }
    } else if (!navigator.onLine) {
      if (topTxt) topTxt.textContent = 'أوفلاين';
      if (topBtn) topBtn.className = 'badge badge-danger';
      if (setBadge) { setBadge.textContent = 'أوفلاين'; setBadge.className = 'badge badge-danger'; }
    } else {
      if (topTxt) topTxt.textContent = appData.center.lastSyncAt ? 'متزامن سحابياً ✓' : 'جاهز للمزامنة';
      if (topBtn) topBtn.className = 'badge badge-success';
      if (setBadge) { setBadge.textContent = 'مربوط سحابياً ✓'; setBadge.className = 'badge badge-success'; }
    }
  }

  function getDataFingerprint() {
    const dl = appData.dailyLogs || [];
    const pl = appData.pointLogs || [];
    const tl = appData.teacherLogs || [];
    const st = appData.students || [];
    const cr = appData.circles || [];
    const dSig = dl.map((x) => `${x.id}:${x.status}:${extractHifzScore(x)}:${x.hifzSurah || ''}:${x.notes || ''}:${x.updatedAt || ''}`).sort().join('|');
    const pSig = pl.map((x) => `${x.id}:${x.points}:${x.note || ''}`).sort().join('|');
    const tSig = tl.map((x) => `${x.id}:${x.status}:${x.notes || ''}:${x.updatedAt || ''}`).sort().join('|');
    const sSig = st.map((x) => `${x.id}:${x.name}:${x.circleId}`).sort().join('|');
    const cSig = cr.map((x) => `${x.id}:${x.name}`).sort().join('|');
    const devSig = (appData.center.linkedDevices || []).map((d) => `${d.id}:${d.lastSeenAt || ''}`).sort().join('|');
    return `${cr.length}#${cSig}##${st.length}#${sSig}##${dl.length}#${dSig}##${pl.length}#${pSig}##${tl.length}#${tSig}##${devSig}`;
  }

  function isUserActivelyEditing() {
    if (document.querySelector('.modal-backdrop.open')) return true;
    const ae = document.activeElement;
    if (!ae) return false;
    const tag = (ae.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      const tp = String(ae.type || 'text').toLowerCase();
      return tp === 'text' || tp === 'search' || tp === 'number' || tp === 'tel' || tp === 'password' || tp === 'email';
    }
    // لا نمنع التحديث الفوري للبيانات لمجرد أن التركيز على قائمة <select> أو تاريخ أو مربع اختيار
    return false;
  }

  function refreshActiveTabFast() {
    const activeSec = document.querySelector('.tab-section.active');
    const activeId = activeSec ? activeSec.id : 'tab-dashboard';
    if (activeId === 'tab-dashboard') renderDashboard();
    else if (activeId === 'tab-mosque-screen') renderMosqueScreenTab();
    else if (activeId === 'tab-circles') renderCirclesAndTeachersTab();
    else if (activeId === 'tab-supervisors') renderSupervisorsTab();
    else if (activeId === 'tab-students') renderStudentsTab();
    else if (activeId === 'tab-attendance') renderAttendanceTab();
    else if (activeId === 'tab-teachers-att') renderTeachersAttendanceTab();
    else if (activeId === 'tab-hifz') renderHifzTab();
    else if (activeId === 'tab-points') renderPointsTab();
    else if (activeId === 'tab-excellence') renderExcellenceTab();
    else if (activeId === 'tab-excellence-rules') renderExcellenceRulesTab();
    else if (activeId === 'tab-reports') renderReportsTab();
    else if (activeId === 'tab-settings') renderLinkedDevicesSection();
    // تحديث نص آخر مزامنة في الإعدادات بدون إعادة رسم حقول الإدخال
    const lastSyncEl = document.getElementById('settings-last-sync-text');
    if (lastSyncEl && appData.center.lastSyncAt) {
      lastSyncEl.textContent = `آخر مزامنة ناجحة: ${new Date(appData.center.lastSyncAt).toLocaleString('ar-SA')}`;
    }
  }

  window.triggerCloudSync = async function (showUserToast, forcePush) {
    if (syncInProgress || !window.KatateebCloud) return;
    if (!window.KatateebCloud.getConfig(appData.center).configured) {
      if (showUserToast) showToast('يرجى إعداد سحابتك الخاصة المجانية أولاً من الإعدادات', 'warning');
      return;
    }
    syncInProgress = true;
    lastDesktopSyncAt = Date.now();
    if (showUserToast) updateCloudStatusIndicators('جاري المزامنة...', 'badge-info');
    const beforeFp = getDataFingerprint();
    try {
      let res = null;
      const shouldPush = Boolean(forcePush || hasLocalStructuralChanges || !appData.center.lastSyncAt);
      if (!shouldPush && typeof window.KatateebCloud.pullAdminDeviceState === 'function') {
        // عند عدم وجود تعديلات محلية جديدة: سحب آمن لكامل التحديثات (يدعم عمل جهازين للمشرف العام معاً دون أي تعارض)
        const pulled = await window.KatateebCloud.pullAdminDeviceState(
          appData.center.cloudUrl,
          appData.center.cloudAnonKey,
          appData.center.centerCode,
          appData.center.pin
        );
        if (pulled && pulled.success) {
          const ok = applyPulledAdminState(pulled, appData.center.cloudUrl, appData.center.cloudAnonKey);
          if (ok === false) return;
          res = { success: true, message: 'تم جلب أحدث البيانات من السحابة بنجاح ✓' };
        } else if (pulled && pulled.code === 'NEEDS_SQL_UPDATE') {
          res = await window.KatateebCloud.syncSupervisor(appData);
        } else {
          res = { success: false, message: (pulled && pulled.message) || 'تعذر المزامنة' };
        }
      } else {
        // قبل أي رفع من جهاز إضافي: التحقق أولاً من عدم صدور أمر تسجيل خروج من الجهاز الأساسي
        if (appData.center.isSecondaryDevice && typeof window.KatateebCloud.pullAdminDeviceState === 'function') {
          const chk = await window.KatateebCloud.pullAdminDeviceState(
            appData.center.cloudUrl,
            appData.center.cloudAnonKey,
            appData.center.centerCode,
            appData.center.pin
          );
          if (chk && chk.success && checkIfThisSecondaryDeviceRevoked(chk.centerMeta)) {
            forceLogoutRevokedSecondaryDevice('تم تسجيل خروج هذا الجهاز الإضافي وإلغاء ربطه من الجهاز الأساسي للمشرف العام.');
            return;
          }
        }
        res = await window.KatateebCloud.syncSupervisor(appData);
        if (res && res.success) hasLocalStructuralChanges = false;
      }

      if (res && res.success) {
        appData.dailyLogs = deduplicateDailyLogs(appData.dailyLogs, appData.students);
        const afterFp = getDataFingerprint();
        const hasChanges = beforeFp !== afterFp;
        if (hasChanges || showUserToast) {
          saveData(true);
        } else {
          try { writeActiveDataToLocalStorage(); } catch (e) {}
        }
        // تحديث فوري وسريع للتبويب النشط (بما في ذلك شاشة التميز بالمسجد) دون مقاطعة الكتابة
        if (hasChanges || showUserToast) {
          if (isUserActivelyEditing() && !showUserToast) {
            pendingUiRefresh = true;
          } else if (showUserToast) {
            refreshAllUI();
          } else {
            refreshActiveTabFast();
          }
        }
        if (showUserToast) showToast('تمت المزامنة السحابية بنجاح ✓', 'success');
      } else if (showUserToast && res && res.message) {
        showToast(res.message, 'warning');
      }
    } catch (err) {
      if (showUserToast) showToast('خطأ في المزامنة: ' + err.message, 'error');
    } finally {
      syncInProgress = false;
      updateCloudStatusIndicators();
    }
  };

  window.addEventListener('online', () => { updateCloudStatusIndicators(); triggerCloudSync(false); });
  window.addEventListener('offline', () => updateCloudStatusIndicators());
  window.addEventListener('focus', () => { if (navigator.onLine && appData.center.autoSync && (Date.now() - lastDesktopSyncAt) >= 5000) triggerCloudSync(false); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine && appData.center.autoSync && (Date.now() - lastDesktopSyncAt) >= 5000) triggerCloudSync(false);
  });

  function initWhatsAppListeners() {
    if (!window.whatsappAPI) return;
    window.whatsappAPI.onQR((data) => {
      const qrImg = document.getElementById('wa-qr-img');
      const spin = document.getElementById('wa-qr-spinner');
      if (data && data.qrImage && qrImg) {
        qrImg.src = data.qrImage; qrImg.style.display = 'block';
        if (spin) spin.style.display = 'none';
      }
    });
    window.whatsappAPI.onStatus((d) => updateWhatsAppBadgeUI(Boolean(d && d.connected)));
    window.whatsappAPI.getStatus().then((st) => {
      if (!st) return;
      updateWhatsAppBadgeUI(Boolean(st.connected));
      if (!st.connected && st.qrImage) {
        const qrImg = document.getElementById('wa-qr-img');
        const spin = document.getElementById('wa-qr-spinner');
        if (qrImg) { qrImg.src = st.qrImage; qrImg.style.display = 'block'; }
        if (spin) spin.style.display = 'none';
      }
    }).catch(() => {});
  }

  function updateWhatsAppBadgeUI(connected) {
    const badge = document.getElementById('whatsapp-status-badge');
    const ind = document.getElementById('wa-connection-indicator');
    const qrBox = document.getElementById('wa-qr-container');
    const connBox = document.getElementById('wa-connected-container');
    if (badge) {
      badge.className = `badge ${connected ? 'badge-success' : 'badge-danger'}`;
      badge.innerHTML = connected ? '<i class="fab fa-whatsapp"></i> واتساب متصل' : '<i class="fab fa-whatsapp"></i> واتساب غير متصل';
    }
    if (ind) { ind.className = `badge ${connected ? 'badge-success' : 'badge-danger'}`; ind.textContent = connected ? 'متصل' : 'غير متصل'; }
    if (qrBox) qrBox.style.display = connected ? 'none' : 'flex';
    if (connBox) connBox.style.display = connected ? 'flex' : 'none';
  }

  window.triggerRefreshWhatsAppQR = () => window.whatsappAPI && window.whatsappAPI.refreshQR();
  window.triggerShowWhatsAppWindow = () => window.whatsappAPI && window.whatsappAPI.showWindow();
  window.triggerLogoutWhatsApp = async () => {
    if (await appConfirm('هل تريد إلغاء ربط جلسة الواتساب الحالية؟', 'إلغاء ربط الواتساب')) {
      window.whatsappAPI && window.whatsappAPI.logout();
    }
  };

  let latestUpdaterState = null;

  function initUpdaterListeners() {
    if (!window.updaterAPI) return;
    window.updaterAPI.onStatus((st) => {
      latestUpdaterState = st;
      renderUpdaterState(st);
    });
    window.updaterAPI.getState().then((st) => {
      latestUpdaterState = st;
      renderUpdaterState(st);
    }).catch(() => {});
  }

  function checkAndShowWhatsNewModal() {
    const curRaw = (latestUpdaterState && latestUpdaterState.currentVersion && latestUpdaterState.currentVersion.raw) || '31.0.0';
    const curArabic = (latestUpdaterState && latestUpdaterState.currentVersion && latestUpdaterState.currentVersion.arabic) || 'الإصدار 31';
    const curShort = (latestUpdaterState && latestUpdaterState.currentVersion && latestUpdaterState.currentVersion.short) || 'v31';
    const lastSeen = localStorage.getItem(LAST_SEEN_VER_KEY);
    if (lastSeen === curRaw) return;

    localStorage.setItem(LAST_SEEN_VER_KEY, curRaw);
    const savedNotes = latestUpdaterState && latestUpdaterState.savedReleaseNotes;
    let htmlItems = '';
    if (savedNotes && savedNotes.version === curRaw && savedNotes.notes) {
      const lines = String(savedNotes.notes).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      htmlItems = '<ul style="padding-right:1.2rem;margin:0;">' + lines.map((l) => `<li style="margin-bottom:6px;">${escapeHtml(l)}</li>`).join('') + '</ul>';
    } else if (BUILTIN_CHANGELOGS[curRaw]) {
      htmlItems = '<ul style="padding-right:1.2rem;margin:0;">' + BUILTIN_CHANGELOGS[curRaw].map((l) => `<li style="margin-bottom:6px;">${escapeHtml(l)}</li>`).join('') + '</ul>';
    } else {
      htmlItems = '<p>تم تثبيت أحدث تحسينات الأداء والمزامنة السحابية لبرنامج كتاتيب بنجاح.</p>';
    }

    const badge = document.getElementById('whats-new-ver-badge');
    const body = document.getElementById('whats-new-body');
    if (badge) badge.textContent = `${curArabic} (${curShort})`;
    if (body) body.innerHTML = htmlItems;
    openModal('modal-whats-new');
  }

  let autoUpdateModalShownForThisSession = false;
  let downloadedToastShown = false;

  function renderUpdaterState(st) {
    if (!st) return;
    const verText = st.currentVersion ? `${st.currentVersion.arabic} (${st.currentVersion.short})` : 'الإصدار 31 (v31)';
    const sVer = document.getElementById('sidebar-app-version');
    const setVer = document.getElementById('settings-app-version-badge');
    const box = document.getElementById('updater-settings-status');
    const wrap = document.getElementById('updater-settings-progress-wrap');
    const bar = document.getElementById('updater-settings-progress-bar');
    const pct = document.getElementById('updater-settings-progress-percent');
    const lbl = document.getElementById('updater-settings-progress-label');
    const bDl = document.getElementById('btn-download-update');
    const bIn = document.getElementById('btn-install-update');
    const liveBanner = document.getElementById('live-updater-banner');
    const liveIcon = document.getElementById('live-updater-icon');
    const liveText = document.getElementById('live-updater-text');
    const liveProgBox = document.getElementById('live-updater-progress-box');
    const liveBar = document.getElementById('live-updater-bar');
    const livePct = document.getElementById('live-updater-pct');
    const liveInstallBtn = document.getElementById('btn-banner-install-now');

    if (sVer) sVer.textContent = verText;
    if (setVer) setVer.textContent = verText;
    if (box && st.message) box.textContent = st.message;
    if (bDl) bDl.style.display = st.status === 'available' ? 'inline-flex' : 'none';
    if (bIn) bIn.style.display = st.status === 'downloaded' ? 'inline-flex' : 'none';
    if (wrap) wrap.style.display = st.status === 'downloading' ? 'block' : 'none';

    // إذا وصلت حالة available لأي سبب نطلق التحميل تلقائياً في الخلفية (دون إعادة تشغيل تلقائية)
    if (st.status === 'available' && window.updaterAPI && window.updaterAPI.downloadUpdate) {
      window.updaterAPI.downloadUpdate().catch(() => {});
    }

    if (st.status === 'downloading' || st.status === 'downloaded') {
      const isDone = st.status === 'downloaded';
      const pVal = isDone ? 100 : Math.max(1, st.percent || 0);
      if (liveBanner) liveBanner.style.display = 'flex';
      if (liveIcon) liveIcon.className = isDone ? 'fas fa-check-circle' : 'fas fa-cloud-download-alt fa-spin';
      if (liveText) liveText.textContent = st.message || (isDone ? 'التحديث جاهز — اضغط «تحديث وإعادة التشغيل»' : 'جاري تحميل التحديث تلقائياً...');
      if (liveProgBox) liveProgBox.style.display = isDone ? 'none' : 'flex';
      if (liveBar) liveBar.style.width = `${pVal}%`;
      if (livePct) livePct.textContent = `${pVal}%`;
      if (liveInstallBtn) liveInstallBtn.style.display = isDone ? 'inline-flex' : 'none';

      const mIcon = document.getElementById('auto-upd-icon');
      const mMsg = document.getElementById('auto-upd-msg');
      const mBar = document.getElementById('auto-upd-bar');
      const mMeta = document.getElementById('auto-upd-meta');
      const mInst = document.getElementById('btn-modal-install-now');
      if (mIcon) mIcon.className = isDone ? 'fas fa-check-circle' : 'fas fa-sync-alt fa-spin';
      if (mMsg) mMsg.textContent = st.message || 'جاري تحميل التحديث...';
      if (mBar) mBar.style.width = `${pVal}%`;
      if (mMeta) {
        if (isDone) {
          mMeta.textContent = '100% — جاهز للتثبيت عند الضغط على «تحديث وإعادة التشغيل»';
        } else {
          const mbDone = st.transferred ? (st.transferred / (1024 * 1024)).toFixed(1) : '0';
          const mbTot = st.total ? (st.total / (1024 * 1024)).toFixed(1) : '';
          mMeta.textContent = mbTot ? `${pVal}%  (${mbDone} MB / ${mbTot} MB)` : `${pVal}%`;
        }
      }
      if (mInst) mInst.style.display = isDone ? 'inline-flex' : 'none';

      if (!autoUpdateModalShownForThisSession) {
        autoUpdateModalShownForThisSession = true;
        openModal('modal-auto-update');
      }
    } else if (liveBanner) {
      liveBanner.style.display = 'none';
    }

    if (st.status === 'downloading') {
      if (bar) bar.style.width = `${st.percent || 0}%`;
      if (pct) pct.textContent = `${st.percent || 0}%`;
      if (lbl) lbl.textContent = st.message || 'جاري التحميل تلقائياً...';
    }
    if (st.status === 'downloaded' && !downloadedToastShown) {
      downloadedToastShown = true;
      showToast(st.message || 'التحديث جاهز — اضغط «تحديث وإعادة التشغيل» لتثبيته.', 'success');
    }
    if (st.status === 'error' && !st.silent) {
      closeModal('modal-auto-update');
      autoUpdateModalShownForThisSession = false;
      showToast(st.message || 'تعذر التحقق من التحديثات', 'error');
    }
  }

  window.checkForAppUpdates = async function (manual) {
    if (!window.updaterAPI) return showToast('التحديث التلقائي متاح في النسخة المثبتة', 'info');
    const res = await window.updaterAPI.checkForUpdates({ silent: !manual });
    if (manual && res && res.state && res.state.message) showToast(res.state.message, 'info');
  };
  window.downloadAppUpdate = () => window.updaterAPI && window.updaterAPI.downloadUpdate();
  window.installAppUpdate = () => window.updaterAPI && window.updaterAPI.installUpdate();

  window.updateSubscriptionUI = function () {};
  window.submitSubscriptionFromTab = function () {};

  // =========================================================================
  // 17. تبويب قواعد التميز (بديل الاشتراك — تنعكس مباشرة في البرنامج ولدى المعلمين)
  // =========================================================================
  window.renderExcellenceRulesTab = function () {
    const tbody = document.getElementById('excellence-rules-tbody');
    const cntBadge = document.getElementById('exc-rules-count-badge');
    const rules = appData.pointCriteria || [];
    if (cntBadge) cntBadge.textContent = `${rules.length} قاعدة تميز`;
    if (!tbody) return;
    if (rules.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="empty-state"><i class="fas fa-award"></i>لا توجد قواعد تميز بعد — أضف أول قاعدة من النموذج المجاور (مثال: تميز 1 — 10 نقاط).</td></tr>';
      return;
    }
    tbody.innerHTML = rules.map((r, idx) => `
      <tr>
        <td><strong>${idx + 1}</strong></td>
        <td>
          <input type="text" id="erule-name-${idx}" class="form-control" style="font-weight:800;" value="${escapeHtml(r.name || '')}" onchange="saveExcellenceRuleRow(${idx})">
        </td>
        <td>
          <input type="number" id="erule-pts-${idx}" class="form-control" style="font-weight:900;text-align:center;color:#b45309;" min="1" max="1000" value="${Number(r.points) || 5}" onchange="saveExcellenceRuleRow(${idx})">
        </td>
        <td style="text-align:center;white-space:nowrap;">
          <button type="button" class="btn btn-sm btn-primary" onclick="saveExcellenceRuleRow(${idx})" title="حفظ ومزامنة"><i class="fas fa-save"></i></button>
          <button type="button" class="btn btn-sm btn-danger" onclick="deleteExcellenceRuleRow(${idx})" title="حذف القاعدة"><i class="fas fa-trash"></i></button>
        </td>
      </tr>
    `).join('');
  };

  window.addExcellenceRuleFromTab = function () {
    const nameEl = document.getElementById('rule-new-name');
    const ptsEl = document.getElementById('rule-new-points');
    const colEl = document.getElementById('rule-new-color');
    const name = (nameEl && nameEl.value || '').trim();
    const pts = parseInt((ptsEl && ptsEl.value) || '10', 10);
    if (!name) return showToast('أدخل مسمى التميز (مثال: تميز 1)', 'warning');
    if (isNaN(pts) || pts < 1) return showToast('أدخل عدد نقاط صحيح أكبر من صفر', 'warning');
    appData.pointCriteria.push({
      id: generateId('crit'),
      name,
      points: pts,
      color: (colEl && colEl.value) || '#059669'
    });
    if (nameEl) nameEl.value = '';
    saveData();
    renderExcellenceRulesTab();
    renderPointsTab();
    showToast(`تمت إضافة قاعدة التميز «${name}» (+${pts} نقطة) وجاري عكسها لدى المعلمين ✓`, 'success');
    triggerCloudSync(false);
  };

  window.saveExcellenceRuleRow = function (idx) {
    const rule = appData.pointCriteria[idx];
    if (!rule) return;
    const nameEl = document.getElementById(`erule-name-${idx}`);
    const ptsEl = document.getElementById(`erule-pts-${idx}`);
    const name = (nameEl && nameEl.value || '').trim();
    const pts = parseInt((ptsEl && ptsEl.value) || '0', 10);
    if (!name) return showToast('مسمى التميز لا يمكن أن يكون فارغاً', 'warning');
    if (isNaN(pts) || pts < 1) return showToast('عدد النقاط يجب أن يكون أكبر من صفر', 'warning');
    rule.name = name;
    rule.points = pts;
    saveData();
    renderPointsTab();
    showToast(`تم تحديث «${name}» (+${pts} نقطة) ومزامنتها للمعلمين ✓`, 'success');
    triggerCloudSync(false);
  };

  window.deleteExcellenceRuleRow = async function (idx) {
    const rule = appData.pointCriteria[idx];
    if (!rule) return;
    if (!(await appConfirm(`هل تريد حذف قاعدة التميز «${rule.name}»؟ (النقاط الممنوحة سابقاً للطلاب لن تُحذف)`, 'حذف قاعدة تميز'))) return;
    appData.pointCriteria.splice(idx, 1);
    saveData();
    renderExcellenceRulesTab();
    renderPointsTab();
    showToast('تم حذف قاعدة التميز وتحديث المعلمين', 'info');
    triggerCloudSync(false);
  };

  window.resetDefaultExcellenceRules = async function () {
    if (!(await appConfirm('استعادة قواعد التميز الافتراضية؟ (سيتم استبدال القائمة الحالية بالقواعد الافتراضية)', 'استعادة القواعد الافتراضية'))) return;
    appData.pointCriteria = defaultCriteria();
    saveData();
    renderExcellenceRulesTab();
    renderPointsTab();
    showToast('تمت استعادة قواعد التميز الافتراضية ✓', 'success');
    triggerCloudSync(false);
  };

  // =========================================================================
  // 18. نظام الأرشيف الشامل (للمشرف العام فقط — حفظ، اطلاع، طباعة، إعادة آمنة)
  // =========================================================================
  let activeArchiveId = null;
  let activeArchiveSubTab = 'dashboard';

  function deepCloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getArchivePeriodStats(fromDate, toDate) {
    const daily = (appData.dailyLogs || []).filter((l) => l && l.date && l.date >= fromDate && l.date <= toDate);
    const teacher = (appData.teacherLogs || []).filter((l) => l && l.date && l.date >= fromDate && l.date <= toDate);
    const points = (appData.pointLogs || []).filter((p) => p && p.date && p.date >= fromDate && p.date <= toDate);
    return { daily, teacher, points };
  }

  window.openCreateArchiveModal = function () {
    if (currentSession.role !== 'admin') return showToast('حفظ الأرشيف متاح للمشرف العام فقط', 'warning');
    const today = todayStr();
    const dates = [];
    (appData.dailyLogs || []).forEach((l) => { if (l && l.date) dates.push(l.date); });
    (appData.teacherLogs || []).forEach((l) => { if (l && l.date) dates.push(l.date); });
    (appData.pointLogs || []).forEach((p) => { if (p && p.date) dates.push(p.date); });
    dates.sort();
    const firstDate = dates.length > 0 ? dates[0] : today;
    const lastDate = dates.length > 0 ? dates[dates.length - 1] : today;

    const fromEl = document.getElementById('arch-from-date');
    const toEl = document.getElementById('arch-to-date');
    const titleEl = document.getElementById('arch-title-input');
    const clearCb = document.getElementById('arch-clear-range-cb');
    if (fromEl) fromEl.value = firstDate;
    if (toEl) toEl.value = lastDate;
    if (titleEl) titleEl.value = '';
    if (clearCb) clearCb.checked = false;
    updateArchiveCreatePreview();
    openModal('modal-archive-create');
  };

  window.updateArchiveCreatePreview = function () {
    const box = document.getElementById('arch-create-preview');
    if (!box) return;
    const fromDate = (document.getElementById('arch-from-date') || {}).value || '';
    const toDate = (document.getElementById('arch-to-date') || {}).value || '';
    if (!fromDate || !toDate) {
      box.innerHTML = 'اختر تاريخ البداية وتاريخ النهاية لمعاينة السجلات المشمولة في الأرشيف.';
      return;
    }
    if (fromDate > toDate) {
      box.innerHTML = '<span style="color:#dc2626;">⚠️ تاريخ البداية يجب أن يكون قبل أو مساوياً لتاريخ النهاية!</span>';
      return;
    }
    const st = getArchivePeriodStats(fromDate, toDate);
    const activePtsCnt = st.points.filter((p) => !(typeof p.note === 'string' && p.note.startsWith('REV:'))).length;
    box.innerHTML = `
      <div>📅 الفترة المحددة: <strong>${escapeHtml(formatHijriDate(fromDate, false))}</strong> ← <strong>${escapeHtml(formatHijriDate(toDate, false))}</strong> (${fromDate} إلى ${toDate})</div>
      <div>📊 السجلات المشمولة في الحفظ: <strong>${st.daily.length}</strong> سجل حضور وحفظ طلاب | <strong>${st.teacher.length}</strong> سجل حضور معلمين | <strong>${activePtsCnt}</strong> حركة نقاط تميز</div>
      <div>🗂️ بالإضافة إلى نسخة كاملة من بيانات <strong>${appData.circles.length}</strong> حلقة، <strong>${appData.teachers.length}</strong> معلم، <strong>${appData.supervisors.length}</strong> مشرف، <strong>${appData.students.length}</strong> طالب.</div>
    `;
  };

  window.confirmSaveToArchive = function () {
    if (currentSession.role !== 'admin') return;
    const fromDate = (document.getElementById('arch-from-date') || {}).value || '';
    const toDate = (document.getElementById('arch-to-date') || {}).value || '';
    const rawTitle = ((document.getElementById('arch-title-input') || {}).value || '').trim();
    const shouldClearRange = Boolean((document.getElementById('arch-clear-range-cb') || {}).checked);
    if (!fromDate || !toDate) return showToast('يرجى تحديد التاريخ (من - إلى)', 'warning');
    if (fromDate > toDate) return showToast('تاريخ البداية يجب أن يسبق تاريخ النهاية', 'warning');

    const period = getArchivePeriodStats(fromDate, toDate);
    const title = rawTitle || `أرشيف الفترة (${formatHijriDate(fromDate, false)} إلى ${formatHijriDate(toDate, false)})`;
    const archiveEntry = {
      id: generateId('arch'),
      title,
      fromDate,
      toDate,
      savedAt: new Date().toISOString(),
      centerSnapshot: {
        name: appData.center.name || '',
        organization: appData.center.organization || '',
        generalSupervisor: appData.center.generalSupervisor || ''
      },
      circles: deepCloneJson(appData.circles || []),
      teachers: deepCloneJson(appData.teachers || []),
      supervisors: deepCloneJson(appData.supervisors || []),
      students: deepCloneJson(appData.students || []),
      pointCriteria: deepCloneJson(appData.pointCriteria || []),
      dailyLogs: deepCloneJson(period.daily),
      teacherLogs: deepCloneJson(period.teacher),
      pointLogs: deepCloneJson(period.points)
    };

    if (!Array.isArray(appData.archives)) appData.archives = [];
    appData.archives.unshift(archiveEntry);
    saveArchivesVaultToDisk();

    if (shouldClearRange) {
      appData.dailyLogs = (appData.dailyLogs || []).filter((l) => !l || !l.date || l.date < fromDate || l.date > toDate);
      appData.teacherLogs = (appData.teacherLogs || []).filter((l) => !l || !l.date || l.date < fromDate || l.date > toDate);
      appData.pointLogs = (appData.pointLogs || []).filter((p) => !p || !p.date || p.date < fromDate || p.date > toDate);
      saveData();
    } else {
      saveData(true);
    }
    closeModal('modal-archive-create');
    activeArchiveId = archiveEntry.id;
    activeArchiveSubTab = 'dashboard';
    refreshAllUI();
    switchTab('archive');
    showToast(`تم حفظ «${title}» في الأرشيف المحلي بنجاح ✓`, 'success');
  };

  function calcArchiveStudentStats(arch, studentId) {
    let present = 0, late = 0, absent = 0, excused = 0, attPts = 0, hifzTotal = 0, hifzDays = 0;
    const seen = new Set();
    (arch.dailyLogs || []).forEach((l) => {
      if (!l || l.studentId !== studentId || !l.date || seen.has(l.date)) return;
      seen.add(l.date);
      if (l.status === 'present') present++;
      else if (l.status === 'late') late++;
      else if (l.status === 'absent') absent++;
      else if (l.status === 'excused') excused++;
      attPts += calcDayAttendancePoints(l);
      const sc = extractHifzScore(l);
      if (sc !== null) { hifzTotal += sc; hifzDays++; }
    });
    const allPts = arch.pointLogs || [];
    const revoked = new Set();
    allPts.forEach((p) => { if (p && typeof p.note === 'string' && p.note.startsWith('REV:')) revoked.add(p.note.slice(4)); });
    const motivation = allPts.reduce((sum, p) => {
      if (!p || p.studentId !== studentId) return sum;
      if (typeof p.note === 'string' && p.note.startsWith('REV:')) return sum;
      if (revoked.has(p.id)) return sum;
      return sum + (Number(p.points) || 0);
    }, 0);
    return {
      present, late, absent, excused,
      attendedDays: present + late,
      attPts,
      hifzTotal,
      hifzDays,
      hifzAvg: hifzDays > 0 ? Math.round((hifzTotal / hifzDays) * 10) / 10 : 0,
      motivation,
      grandTotal: attPts + hifzTotal + motivation
    };
  }

  function calcArchiveTeacherStats(arch, teacherId) {
    let present = 0, late = 0, absent = 0, excused = 0;
    const seen = new Set();
    (arch.teacherLogs || []).forEach((l) => {
      if (!l || l.teacherId !== teacherId || !l.date || seen.has(l.date)) return;
      seen.add(l.date);
      if (l.status === 'present') present++;
      else if (l.status === 'late') late++;
      else if (l.status === 'absent') absent++;
      else if (l.status === 'excused') excused++;
    });
    return { present, late, absent, excused, attendedDays: present + late };
  }

  window.renderArchiveTab = function () {
    const listWrap = document.getElementById('archives-list-container');
    const cntBadge = document.getElementById('archives-count-badge');
    const archives = appData.archives || [];
    if (cntBadge) cntBadge.textContent = `${archives.length} أرشيف محفوظ`;
    if (!listWrap) return;

    if (archives.length === 0) {
      listWrap.innerHTML = `
        <div class="empty-state">
          <i class="fas fa-box-open"></i>
          لا توجد فترات محفوظة في الأرشيف بعد.<br>
          اضغط زر <strong>«حفظ في الأرشيف»</strong> في الهيدر العلوي لتحديد الفترة الزمنية (من - إلى) وحفظ جميع التبويبات.
        </div>
      `;
      const vc = document.getElementById('archive-viewer-card');
      if (vc) vc.style.display = 'none';
      return;
    }

    listWrap.innerHTML = archives.map((a) => {
      const isSel = a.id === activeArchiveId;
      const savedStr = a.savedAt ? new Date(a.savedAt).toLocaleString('ar-SA') : '';
      return `
        <div class="archive-card-item ${isSel ? 'selected' : ''}">
          <div style="flex:1;min-width:250px;">
            <div style="font-size:1rem;font-weight:900;color:var(--secondary);margin-bottom:4px;">
              <i class="fas fa-archive" style="color:var(--gold);margin-left:5px;"></i>${escapeHtml(a.title)}
            </div>
            <div style="font-size:0.82rem;color:var(--text-muted);font-weight:700;display:flex;gap:12px;flex-wrap:wrap;">
              <span><i class="fas fa-calendar-alt" style="color:var(--primary);"></i> الفترة: ${escapeHtml(formatHijriDate(a.fromDate, false))} ← ${escapeHtml(formatHijriDate(a.toDate, false))} (${escapeHtml(a.fromDate)} إلى ${escapeHtml(a.toDate)})</span>
              <span><i class="fas fa-clock"></i> الحفظ: ${escapeHtml(savedStr)}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
              <span class="badge badge-info">${(a.circles || []).length} حلقة</span>
              <span class="badge badge-info">${(a.students || []).length} طالب</span>
              <span class="badge badge-success">${(a.dailyLogs || []).length} سجل حضور وحفظ</span>
              <span class="badge badge-gold">${(a.pointLogs || []).filter((p) => !(typeof p.note === 'string' && p.note.startsWith('REV:'))).length} حركة تميز</span>
              <span class="badge badge-warning">${(a.teacherLogs || []).length} تحضير معلمين</span>
            </div>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-sm btn-primary" onclick="viewArchive('${escapeHtml(a.id)}')"><i class="fas fa-eye"></i> استعراض</button>
            <button type="button" class="btn btn-sm btn-outline" onclick="viewArchive('${escapeHtml(a.id)}'); printActiveArchiveView('full');"><i class="fas fa-print"></i> طباعة</button>
            <button type="button" class="btn btn-sm btn-outline" onclick="exportSingleArchiveJson('${escapeHtml(a.id)}')" title="تصدير ملف هذه السنة (JSON)"><i class="fas fa-file-export"></i> تصدير ملف السنة</button>
            <button type="button" class="btn btn-sm btn-success" onclick="restoreArchiveToProgram('${escapeHtml(a.id)}')"><i class="fas fa-undo"></i> إعادة للبرنامج</button>
            <button type="button" class="btn btn-sm btn-danger" onclick="deleteArchive('${escapeHtml(a.id)}')"><i class="fas fa-trash"></i></button>
          </div>
        </div>
      `;
    }).join('');

    if (activeArchiveId && archives.some((x) => x.id === activeArchiveId)) {
      renderArchiveViewer();
    } else {
      const vc = document.getElementById('archive-viewer-card');
      if (vc) vc.style.display = 'none';
    }
  };

  window.viewArchive = function (archId) {
    activeArchiveId = archId;
    renderArchiveTab();
    const vc = document.getElementById('archive-viewer-card');
    if (vc) vc.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  window.closeArchiveViewer = function () {
    activeArchiveId = null;
    const vc = document.getElementById('archive-viewer-card');
    if (vc) vc.style.display = 'none';
    renderArchiveTab();
  };

  window.switchArchiveSubTab = function (sub) {
    activeArchiveSubTab = sub;
    document.querySelectorAll('#archive-subtabs-bar .archive-subtab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-arch-tab') === sub);
    });
    renderArchiveViewer();
  };

  function buildArchiveSubTabHtml(arch, sub) {
    const cMap = new Map((arch.circles || []).map((c) => [c.id, c]));
    const sMap = new Map((arch.students || []).map((s) => [s.id, s]));
    const getCName = (cid) => (cMap.get(cid) || {}).name || 'غير مسند';
    const ranked = (arch.students || []).map((s) => ({
      s,
      cName: getCName(s.circleId),
      st: calcArchiveStudentStats(arch, s.id)
    })).sort((a, b) => b.st.grandTotal - a.st.grandTotal || a.s.name.localeCompare(b.s.name, 'ar'));

    if (sub === 'dashboard') {
      const totGrand = ranked.reduce((acc, x) => acc + x.st.grandTotal, 0);
      const totPres = ranked.reduce((acc, x) => acc + x.st.present, 0);
      const totAbs = ranked.reduce((acc, x) => acc + x.st.absent, 0);
      return `
        <div class="kpi-strip" style="display:grid;grid-template-columns:repeat(4,1fr);gap:0.75rem;margin-bottom:1rem;">
          <div class="stat-card"><div class="stat-info"><h4>الحلقات / المعلمون</h4><div class="val">${(arch.circles || []).length} / ${(arch.teachers || []).length}</div></div></div>
          <div class="stat-card info"><div class="stat-info"><h4>إجمالي الطلاب</h4><div class="val">${(arch.students || []).length}</div></div></div>
          <div class="stat-card"><div class="stat-info"><h4>حضور / غياب الفترة</h4><div class="val">${totPres} / ${totAbs}</div></div></div>
          <div class="stat-card gold"><div class="stat-info"><h4>إجمالي نقاط التميز</h4><div class="val">${totGrand}</div></div></div>
        </div>
        <h4 style="margin-bottom:0.5rem;color:var(--secondary);">أوائل التميز الشامل خلال الفترة المؤرشفة</h4>
        <div class="table-responsive"><table>
          <thead><tr><th>المركز</th><th>الطالب</th><th>الحلقة</th><th>نقاط الحضور</th><th>نقاط الحفظ</th><th>نقاط التميز</th><th>المجموع الكلي</th></tr></thead>
          <tbody>${ranked.slice(0, 20).map((r, i) => `<tr><td>${i + 1}</td><td><strong>${escapeHtml(r.s.name)}</strong></td><td>${escapeHtml(r.cName)}</td><td>${r.st.attPts}</td><td>${r.st.hifzTotal}</td><td>${r.st.motivation}</td><td class="gold-cell"><strong>${r.st.grandTotal}</strong></td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;">لا توجد بيانات</td></tr>'}</tbody>
        </table></div>
      `;
    }

    if (sub === 'circles') {
      const cRows = (arch.circles || []).map((c, i) => {
        const tch = (arch.teachers || []).find((t) => Array.isArray(t.circleIds) ? t.circleIds.includes(c.id) : t.circleId === c.id);
        const cnt = (arch.students || []).filter((s) => s.circleId === c.id).length;
        return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(c.name)}</strong></td><td>${escapeHtml(c.period || 'العصر')}</td><td>${escapeHtml(c.location || '---')}</td><td>${escapeHtml(tch ? tch.name : '---')}</td><td>${cnt}</td></tr>`;
      }).join('');
      const tRows = (arch.teachers || []).map((t, i) => {
        const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
        const cNames = cIds.map(getCName).join('، ') || '---';
        return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(t.name)}</strong></td><td dir="ltr">${escapeHtml(t.phone || '---')}</td><td>${escapeHtml(cNames)}</td></tr>`;
      }).join('');
      return `
        <h4 style="margin-bottom:0.5rem;color:var(--secondary);">الحلقات (${(arch.circles || []).length})</h4>
        <div class="table-responsive" style="margin-bottom:1rem;"><table>
          <thead><tr><th>#</th><th>اسم الحلقة</th><th>الفترة</th><th>الموقع</th><th>المعلم</th><th>الطلاب</th></tr></thead>
          <tbody>${cRows || '<tr><td colspan="6" style="text-align:center;">لا توجد حلقات</td></tr>'}</tbody>
        </table></div>
        <h4 style="margin-bottom:0.5rem;color:var(--secondary);">المعلمون (${(arch.teachers || []).length})</h4>
        <div class="table-responsive"><table>
          <thead><tr><th>#</th><th>اسم المعلم</th><th>الجوال</th><th>الحلقات المسندة</th></tr></thead>
          <tbody>${tRows || '<tr><td colspan="4" style="text-align:center;">لا يوجد معلمون</td></tr>'}</tbody>
        </table></div>
      `;
    }

    if (sub === 'supervisors') {
      const rows = (arch.supervisors || []).map((s, i) => {
        const assigned = (!s.circleIds || s.circleIds.length === 0) ? 'جميع الحلقات' : s.circleIds.map(getCName).join('، ');
        return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(s.name)}</strong></td><td dir="ltr">${escapeHtml(s.phone || '---')}</td><td>${escapeHtml(assigned)}</td></tr>`;
      }).join('');
      return `<div class="table-responsive"><table>
        <thead><tr><th>#</th><th>اسم المشرف</th><th>رقم الجوال</th><th>الحلقات المسندة</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="4" style="text-align:center;">لا يوجد مشرفون</td></tr>'}</tbody>
      </table></div>`;
    }

    if (sub === 'students') {
      const rows = ranked.map((r, i) => `
        <tr><td>${i + 1}</td><td><strong>${escapeHtml(r.s.name)}</strong></td><td dir="ltr">${escapeHtml(r.s.nationalId || '---')}</td><td dir="ltr">${escapeHtml(r.s.guardianPhone || '---')}</td><td>${escapeHtml(r.cName)}</td><td class="gold-cell"><strong>${r.st.grandTotal}</strong></td><td>${r.st.absent}</td></tr>
      `).join('');
      return `<div class="table-responsive"><table>
        <thead><tr><th>#</th><th>اسم الطالب</th><th>الهوية</th><th>جوال ولي الأمر</th><th>الحلقة</th><th>التميز الكلي</th><th>الغياب</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" style="text-align:center;">لا يوجد طلاب</td></tr>'}</tbody>
      </table></div>`;
    }

    if (sub === 'attendance') {
      const rows = ranked.map((r, i) => `
        <tr><td>${i + 1}</td><td><strong>${escapeHtml(r.s.name)}</strong></td><td>${escapeHtml(r.cName)}</td><td>${r.st.present}</td><td>${r.st.late}</td><td>${r.st.excused}</td><td>${r.st.absent}</td><td class="gold-cell"><strong>${r.st.attPts}</strong></td></tr>
      `).join('');
      return `<div class="table-responsive"><table>
        <thead><tr><th>#</th><th>الطالب</th><th>الحلقة</th><th>حضور</th><th>تأخر</th><th>استئذان</th><th>غياب</th><th>نقاط الحضور</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="8" style="text-align:center;">لا توجد سجلات حضور</td></tr>'}</tbody>
      </table></div>`;
    }

    if (sub === 'teachers_att') {
      const rows = (arch.teachers || []).map((t, i) => {
        const ts = calcArchiveTeacherStats(arch, t.id);
        const cIds = Array.isArray(t.circleIds) ? t.circleIds : (t.circleId ? [t.circleId] : []);
        const cNames = cIds.map(getCName).join('، ') || '---';
        return `<tr><td>${i + 1}</td><td><strong>${escapeHtml(t.name)}</strong></td><td>${escapeHtml(cNames)}</td><td>${ts.present}</td><td>${ts.late}</td><td>${ts.excused}</td><td>${ts.absent}</td></tr>`;
      }).join('');
      return `<div class="table-responsive"><table>
        <thead><tr><th>#</th><th>المعلم</th><th>الحلقة</th><th>حضور</th><th>تأخر</th><th>استئذان</th><th>غياب</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" style="text-align:center;">لا توجد سجلات حضور معلمين</td></tr>'}</tbody>
      </table></div>`;
    }

    if (sub === 'hifz') {
      const byHifz = ranked.slice().sort((a, b) => b.st.hifzTotal - a.st.hifzTotal);
      const rows = byHifz.map((r, i) => `
        <tr><td>${i + 1}</td><td><strong>${escapeHtml(r.s.name)}</strong></td><td>${escapeHtml(r.cName)}</td><td>${r.st.hifzDays}</td><td class="gold-cell"><strong>${r.st.hifzTotal}</strong></td><td>${r.st.hifzAvg} / 10</td></tr>
      `).join('');
      return `<div class="table-responsive"><table>
        <thead><tr><th>المركز</th><th>الطالب</th><th>الحلقة</th><th>أيام التسميع</th><th>مجموع درجات الحفظ</th><th>المتوسط</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" style="text-align:center;">لا توجد درجات حفظ</td></tr>'}</tbody>
      </table></div>`;
    }

    if (sub === 'points') {
      const allPts = arch.pointLogs || [];
      const revoked = new Set();
      allPts.forEach((p) => { if (p && typeof p.note === 'string' && p.note.startsWith('REV:')) revoked.add(p.note.slice(4)); });
      const activePts = allPts.filter((p) => p && !(typeof p.note === 'string' && p.note.startsWith('REV:')) && !revoked.has(p.id))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const rows = activePts.map((p, i) => {
        const st = sMap.get(p.studentId);
        return `<tr><td>${i + 1}</td><td>${escapeHtml(formatHijriDate(p.date, true))}</td><td><strong>${escapeHtml(st ? st.name : '---')}</strong></td><td>${escapeHtml(getCName(p.circleId))}</td><td>${escapeHtml(p.criteriaName || p.note || 'تميز')}</td><td class="gold-cell"><strong>+${Number(p.points) || 0}</strong></td><td>${escapeHtml(p.recordedBy || '---')}</td></tr>`;
      }).join('');
      return `<div class="table-responsive"><table>
        <thead><tr><th>#</th><th>التاريخ</th><th>الطالب</th><th>الحلقة</th><th>قاعدة التميز</th><th>النقاط</th><th>بواسطة</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" style="text-align:center;">لا توجد حركات نقاط تميز</td></tr>'}</tbody>
      </table></div>`;
    }

    // excellence
    const rows = ranked.map((r, i) => `
      <tr><td>${i + 1}</td><td><strong>${escapeHtml(r.s.name)}</strong></td><td>${escapeHtml(r.cName)}</td><td>${r.st.attPts}</td><td>${r.st.hifzTotal}</td><td>${r.st.motivation}</td><td class="gold-cell"><strong>${r.st.grandTotal}</strong></td><td>${r.st.absent}</td></tr>
    `).join('');
    return `<div class="table-responsive"><table>
      <thead><tr><th>المركز</th><th>الطالب</th><th>الحلقة</th><th>نقاط الحضور</th><th>الحفظ</th><th>نقاط التميز</th><th>المجموع الكلي</th><th>الغياب</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="8" style="text-align:center;">لا توجد بيانات</td></tr>'}</tbody>
    </table></div>`;
  }

  function renderArchiveViewer() {
    const arch = (appData.archives || []).find((a) => a.id === activeArchiveId);
    const vc = document.getElementById('archive-viewer-card');
    if (!arch || !vc) { if (vc) vc.style.display = 'none'; return; }
    vc.style.display = 'block';
    const tEl = document.getElementById('arch-view-title');
    const sEl = document.getElementById('arch-view-subtitle');
    if (tEl) tEl.innerHTML = `<i class="fas fa-archive" style="color:var(--gold);"></i> ${escapeHtml(arch.title)}`;
    if (sEl) sEl.textContent = `الفترة: ${formatHijriDate(arch.fromDate, false)} ← ${formatHijriDate(arch.toDate, false)} (${arch.fromDate} إلى ${arch.toDate})`;
    document.querySelectorAll('#archive-subtabs-bar .archive-subtab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-arch-tab') === activeArchiveSubTab);
    });
    const content = document.getElementById('archive-viewer-content');
    if (content) content.innerHTML = buildArchiveSubTabHtml(arch, activeArchiveSubTab);
  }

  window.printActiveArchiveView = function (mode) {
    const arch = (appData.archives || []).find((a) => a.id === activeArchiveId);
    if (!arch) return;
    const subLabels = {
      dashboard: 'لوحة المؤشرات',
      circles: 'الحلقات والمعلمون',
      supervisors: 'مشرفو الحلقات',
      students: 'بيانات الطلاب',
      attendance: 'حركة حضور الطلاب',
      teachers_att: 'حضور المعلمين',
      hifz: 'الحفظ (من 10)',
      points: 'نقاط التميز',
      excellence: 'التميز الشامل'
    };
    const periodHeader = `<div class="kpi-strip"><div class="kpi-box"><span>عنوان الأرشيف</span><strong>${escapeHtml(arch.title)}</strong></div><div class="kpi-box"><span>الفترة الزمنية</span><strong>${escapeHtml(formatHijriDate(arch.fromDate, false))} ← ${escapeHtml(formatHijriDate(arch.toDate, false))}</strong></div></div>`;
    if (mode === 'full') {
      const order = ['excellence', 'attendance', 'teachers_att', 'hifz', 'points', 'circles', 'supervisors'];
      const body = periodHeader + order.map((k) => `<div class="sec-heading">${subLabels[k]}</div>${buildArchiveSubTabHtml(arch, k)}`).join('');
      return openPrintPreview(`الأرشيف الشامل — ${arch.title}`, body, `أرشيف_شامل_${arch.fromDate}_${arch.toDate}`, true);
    }
    const label = subLabels[activeArchiveSubTab] || 'الأرشيف';
    const body = periodHeader + buildArchiveSubTabHtml(arch, activeArchiveSubTab);
    return openPrintPreview(`الأرشيف (${label}) — ${arch.title}`, body, `أرشيف_${activeArchiveSubTab}_${arch.fromDate}_${arch.toDate}`, true);
  };

  window.restoreActiveArchive = function () {
    if (activeArchiveId) window.restoreArchiveToProgram(activeArchiveId);
  };

  window.restoreArchiveToProgram = async function (archId) {
    if (currentSession.role !== 'admin') return showToast('استعادة الأرشيف متاحة للمشرف العام فقط', 'warning');
    const arch = (appData.archives || []).find((a) => a.id === archId);
    if (!arch) return;
    const ok = await appConfirm(
      `هل تريد إعادة بيانات «${arch.title}» (${arch.fromDate} ← ${arch.toDate}) إلى البرنامج؟\n✅ تنبيه أمان: ستبقى جميع البيانات المسجلة قبل تاريخ ${arch.fromDate} وبعد تاريخ ${arch.toDate} سليمة تماماً دون أي تعديل أو تأثر.`,
      'إعادة الأرشيف إلى البرنامج'
    );
    if (!ok) return;

    const fromDate = arch.fromDate;
    const toDate = arch.toDate;

    // 1. استعادة الكيانات المفقودة فقط (دون حذف أو تعديل البيانات الحالية)
    const mergeMissingById = (targetArr, sourceArr) => {
      const existingIds = new Set((targetArr || []).map((x) => x && x.id));
      (sourceArr || []).forEach((item) => {
        if (item && item.id && !existingIds.has(item.id)) {
          targetArr.push(deepCloneJson(item));
          existingIds.add(item.id);
        }
      });
    };
    mergeMissingById(appData.circles, arch.circles);
    mergeMissingById(appData.teachers, arch.teachers);
    mergeMissingById(appData.supervisors, arch.supervisors);
    mergeMissingById(appData.students, arch.students);
    mergeMissingById(appData.pointCriteria, arch.pointCriteria);
    syncGuardianAccountsFromStudents(true);

    // 2. الحفاظ الكامل على كل ما قبل fromDate وما بعد toDate، وإعادة سجلات الفترة المؤرشفة بدقة
    const nowIso = new Date().toISOString();
    const keepOutsideRange = (arr) => (arr || []).filter((x) => !x || !x.date || x.date < fromDate || x.date > toDate);

    const restoredDaily = deepCloneJson(arch.dailyLogs || []).map((l) => Object.assign({}, l, { updatedAt: nowIso }));
    const restoredTeacher = deepCloneJson(arch.teacherLogs || []).map((l) => Object.assign({}, l, { updatedAt: nowIso }));
    const restoredPoints = deepCloneJson(arch.pointLogs || []);

    appData.dailyLogs = deduplicateDailyLogs(keepOutsideRange(appData.dailyLogs).concat(restoredDaily), appData.students);
    appData.teacherLogs = keepOutsideRange(appData.teacherLogs).concat(restoredTeacher);
    appData.pointLogs = keepOutsideRange(appData.pointLogs).concat(restoredPoints);

    // إعادة ضبط طوابع المسح لضمان صعود البيانات المستعادة إلى السحابة
    appData.center.clearedAt = {};
    saveData(true);
    refreshAllUI();
    showToast(`تمت إعادة بيانات الفترة (${arch.fromDate} إلى ${arch.toDate}) إلى البرنامج بنجاح دون المساس بما قبلها أو بعدها ✓`, 'success');
    triggerCloudSync(true);
  };

  window.deleteArchive = async function (archId) {
    if (currentSession.role !== 'admin') return;
    const arch = (appData.archives || []).find((a) => a.id === archId);
    if (!arch) return;
    if (!(await appConfirm(`هل تريد حذف الأرشيف «${arch.title}» من قائمة الأرشيف فقط؟ (لن تتأثر بيانات البرنامج النشطة)`, 'حذف من الأرشيف'))) return;
    appData.archives = (appData.archives || []).filter((a) => a.id !== archId);
    if (activeArchiveId === archId) activeArchiveId = null;
    saveArchivesVaultToDisk();
    renderArchiveTab();
    showToast('تم حذف الأرشيف بنجاح', 'info');
  };

  window.exportSingleArchiveJson = function (archId) {
    const arch = (appData.archives || []).find((a) => a.id === archId);
    if (!arch) return;
    const pkg = {
      backupFormat: 'katateeb_single_archive_v1',
      appVersion: '31.0.0',
      exportedAt: new Date().toISOString(),
      archive: arch
    };
    const safeName = String(arch.title || 'أرشيف').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60);
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `أرشيف_${safeName}_${arch.fromDate || todayStr()}.json`;
    a.click();
    showToast(`تم تصدير ملف السنة «${arch.title}» بنجاح ✓`, 'success');
  };

  window.importBackupIntoArchive = function (ev) {
    if (currentSession.role !== 'admin') {
      ev.target.value = '';
      return showToast('استيراد الأرشيف متاح للمشرف العام فقط', 'warning');
    }
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async function (e) {
      try {
        const parsed = JSON.parse(e.target.result);
        let newArch = null;

        if (parsed && parsed.backupFormat === 'katateeb_single_archive_v1' && parsed.archive) {
          newArch = deepCloneJson(parsed.archive);
          newArch.id = generateId('arch');
          newArch.savedAt = new Date().toISOString();
        } else {
          const payload = (parsed && parsed.backupFormat && parsed.appData && parsed.appData.center) ? parsed.appData : parsed;
          if (!payload || !payload.center) throw new Error('الملف المختار ليس نسخة احتياطية أو ملف أرشيف صالح لبرنامج كتاتيب');

          const daily = Array.isArray(payload.dailyLogs) ? payload.dailyLogs : [];
          const teacher = Array.isArray(payload.teacherLogs) ? payload.teacherLogs : [];
          const points = Array.isArray(payload.pointLogs) ? payload.pointLogs : [];
          const dates = [];
          daily.forEach((l) => { if (l && l.date) dates.push(l.date); });
          teacher.forEach((l) => { if (l && l.date) dates.push(l.date); });
          points.forEach((p) => { if (p && p.date) dates.push(p.date); });
          dates.sort();
          const fromDate = dates.length > 0 ? dates[0] : todayStr();
          const toDate = dates.length > 0 ? dates[dates.length - 1] : todayStr();

          newArch = {
            id: generateId('arch'),
            title: `أرشيف مستورد (${formatHijriDate(fromDate, false)} إلى ${formatHijriDate(toDate, false)})`,
            fromDate,
            toDate,
            savedAt: new Date().toISOString(),
            centerSnapshot: {
              name: (payload.center && payload.center.name) || '',
              organization: (payload.center && payload.center.organization) || '',
              generalSupervisor: (payload.center && payload.center.generalSupervisor) || ''
            },
            circles: deepCloneJson(payload.circles || []),
            teachers: deepCloneJson(payload.teachers || []),
            supervisors: deepCloneJson(payload.supervisors || []),
            students: deepCloneJson(payload.students || []),
            pointCriteria: deepCloneJson(payload.pointCriteria || []),
            dailyLogs: deepCloneJson(daily),
            teacherLogs: deepCloneJson(teacher),
            pointLogs: deepCloneJson(points)
          };
        }

        const customTitle = await appPrompt(
          `أدخل اسماً مميزاً لهذه السنة / الفترة داخل الأرشيف (لن تتأثر بيانات السنة الحالية أو السحابة أبداً):`,
          newArch.title,
          'استيراد نسخة إلى الأرشيف فقط'
        );
        if (customTitle === null) {
          ev.target.value = '';
          return;
        }
        if (String(customTitle).trim()) newArch.title = String(customTitle).trim();

        if (!Array.isArray(appData.archives)) appData.archives = [];
        appData.archives.unshift(newArch);
        saveArchivesVaultToDisk();
        activeArchiveId = newArch.id;
        activeArchiveSubTab = 'dashboard';
        renderArchiveTab();
        showToast(`تم استيراد «${newArch.title}» إلى الأرشيف المحلي بنجاح دون المساس ببيانات البرنامج الحالية أو السحابة ✓`, 'success');
      } catch (err) {
        showToast('تعذر استيراد الملف إلى الأرشيف: ' + err.message, 'error');
      }
      ev.target.value = '';
    };
    reader.readAsText(file, 'utf8');
  };

  window.openArchiveGuideModal = function () {
    openModal('modal-archive-guide');
  };

  window.printArchiveGuide = function () {
    const el = document.getElementById('archive-guide-printable-content');
    if (!el) return;
    openPrintPreview(
      'دليل آلية عمل الحفظ في الأرشيف والمستودع السنوي — برنامج كتاتيب',
      `<div style="line-height:1.95;font-size:13.5px;">${el.innerHTML}</div>`,
      `دليل_آلية_عمل_الأرشيف_كتاتيب`,
      false
    );
  };

  // =========================================================================
  // 19. شاشة التميز (أول 30 طالباً للعرض على الشاشات الكبيرة داخل المسجد)
  // =========================================================================
  function updateMosqueClock() {
    const clk = document.getElementById('mosque-tv-clock');
    if (clk) {
      try {
        clk.textContent = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
      } catch (e) {
        const d = new Date();
        clk.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      }
    }
    const hijri = document.getElementById('mosque-tv-hijri');
    if (hijri) hijri.innerHTML = `<i class="fas fa-calendar-day"></i> ${escapeHtml(formatHijriDate(todayStr(), true))}`;
  }

  window.renderMosqueScreenTab = function () {
    const podiumEl = document.getElementById('mosque-tv-podium');
    const gridEl = document.getElementById('mosque-tv-grid');
    if (!podiumEl || !gridEl) return;

    const circleFilter = (document.getElementById('mosque-circle-filter') || {}).value || 'all';
    const cirObj = circleFilter !== 'all' ? getCircleById(circleFilter) : null;
    const logoEl = document.getElementById('mosque-tv-logo');
    const titleEl = document.getElementById('mosque-tv-title');
    const subEl = document.getElementById('mosque-tv-subtitle');
    if (logoEl) logoEl.src = appData.center.logo || 'icon.png';
    if (titleEl) {
      titleEl.textContent = cirObj
        ? `لوحة شرف التميز — ${cirObj.name} (أول 30 طالباً)`
        : `لوحة شرف التميز — أول 30 طالباً`;
    }
    if (subEl) {
      subEl.textContent = `${appData.center.name || 'مجمع حلقات تحفيظ القرآن الكريم'}${appData.center.organization ? ' — ' + appData.center.organization : ''}`;
    }
    updateMosqueClock();

    const students = getAccessibleStudents(circleFilter);
    const top30 = students
      .map((s) => ({
        student: s,
        circleName: (getCircleById(s.circleId) || {}).name || 'غير مسند',
        exc: getStudentExcellence(s.id)
      }))
      .sort((a, b) => b.exc.grandTotal - a.exc.grandTotal || b.exc.motivationPoints - a.exc.motivationPoints || a.student.name.localeCompare(b.student.name, 'ar'))
      .slice(0, 30);

    if (top30.length === 0) {
      podiumEl.innerHTML = '';
      gridEl.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:3rem;color:#d1fae5;font-size:1.1rem;font-weight:800;"><i class="fas fa-trophy" style="font-size:2.4rem;color:#fbbf24;display:block;margin-bottom:0.65rem;"></i>لا يوجد طلاب مسجلون في النطاق المحدد بعد.</div>';
      return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    const top3 = top30.slice(0, 3);
    podiumEl.innerHTML = top3.map((item, i) => `
      <div class="mosque-podium-card ${i === 0 ? 'rank-first' : ''}">
        <div style="display:flex;align-items:center;gap:0.75rem;min-width:0;flex:1;">
          <div class="mosque-podium-medal">${medals[i]}</div>
          <div style="min-width:0;flex:1;">
            <div style="font-size:1.12rem;font-weight:900;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.student.name)}</div>
            <div style="font-size:0.8rem;color:#fde68a;font-weight:700;margin-top:2px;">${escapeHtml(item.circleName)}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;font-size:0.72rem;color:#d1fae5;font-weight:700;">
              <span>حضور: ${item.exc.attendancePoints}</span> •
              <span>حفظ: ${item.exc.hifzPoints}</span> •
              <span>تميز: ${item.exc.motivationPoints}</span>
            </div>
          </div>
        </div>
        <div class="mosque-podium-pts">
          <strong>${item.exc.grandTotal}</strong>
          <span>نقطة</span>
        </div>
      </div>
    `).join('');

    const rest = top30.slice(3);
    gridEl.innerHTML = rest.map((item, i) => `
      <div class="mosque-rank-card">
        <span class="mosque-rank-num">${i + 4}</span>
        <div class="mosque-rank-info">
          <div class="mosque-rank-name">${escapeHtml(item.student.name)}</div>
          <div class="mosque-rank-circle">${escapeHtml(item.circleName)}</div>
        </div>
        <span class="mosque-rank-score">${item.exc.grandTotal}</span>
      </div>
    `).join('');
  };

  function syncMosqueFullscreenButton() {
    const stage = document.getElementById('mosque-tv-stage');
    const btnExit = document.getElementById('btn-mosque-exit-fs');
    const isFs = Boolean(document.fullscreenElement || (stage && stage.classList.contains('is-fullscreen')));
    if (btnExit) btnExit.style.display = isFs ? 'inline-flex' : 'none';
  }

  window.toggleMosqueFullscreen = function () {
    const stage = document.getElementById('mosque-tv-stage');
    if (!stage) return;
    const isFs = Boolean(document.fullscreenElement || stage.classList.contains('is-fullscreen'));
    if (isFs) {
      stage.classList.remove('is-fullscreen');
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      syncMosqueFullscreenButton();
      return;
    }
    stage.classList.add('is-fullscreen');
    if (stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => {});
    }
    syncMosqueFullscreenButton();
  };

  document.addEventListener('fullscreenchange', () => {
    const stage = document.getElementById('mosque-tv-stage');
    if (!document.fullscreenElement && stage) stage.classList.remove('is-fullscreen');
    syncMosqueFullscreenButton();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const stage = document.getElementById('mosque-tv-stage');
      if (stage && stage.classList.contains('is-fullscreen')) {
        stage.classList.remove('is-fullscreen');
        syncMosqueFullscreenButton();
      }
    }
  });
  setInterval(updateMosqueClock, 30000);

  window.printUserGuide = function () {
    const el = document.getElementById('user-guide-printable-content');
    if (!el) return;
    openPrintPreview(
      'آلية العمل ودليل الاستخدام الشامل — برنامج كتاتيب لإدارة حلقات التحفيظ',
      `<div style="line-height:1.95;font-size:13px;">${el.innerHTML}</div>`,
      `دليل_استخدام_برنامج_كتاتيب`,
      false
    );
  };

  document.addEventListener('DOMContentLoaded', () => {
    loadData();
    initTermsAndLock();
    updateRestorePrimaryLockButton();
    applyThemeAndHeader();
    populateCircleDropdowns();
    initWhatsAppListeners();
    initUpdaterListeners();
    window.updateSubscriptionUI();

    // تحديث مؤجل للواجهة فور انتهاء المستخدم من الكتابة في أي حقل
    document.addEventListener('focusout', () => {
      setTimeout(() => {
        if (pendingUiRefresh && !isUserActivelyEditing()) {
          pendingUiRefresh = false;
          refreshAllUI();
        }
      }, 150);
    });

    // مزامنة سحابية ذكية كل 12 ثانية فقط أثناء ظهور النافذة لتوفير باقة السحابة المجانية مع رفع فوري عند كل حفظ
    if (syncAutoTimer) clearInterval(syncAutoTimer);
    syncAutoTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (navigator.onLine && appData.center.autoSync) triggerCloudSync(false);
    }, 12000);
  });
})();
