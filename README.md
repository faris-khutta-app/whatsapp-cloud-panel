# لوحة رسائل واتساب (Cloud API الرسمي)

لوحة ويب عربية لإدارة رسائل واتساب لمؤسسة، مبنية فقط على **WhatsApp Business Cloud API** الرسمي من Meta (Graph API v21.0). لا تستخدم أي مكتبة غير رسمية.

الملفات: `server.js` (الخادم) و `public/index.html` (الواجهة).

## ما تفعله اللوحة
1. **الإعدادات:** حفظ Permanent Token و Phone Number ID و WhatsApp Business Account ID، وزر "تحقق" يختبرها.
2. **إرسال رسالة:** رقم بصيغة دولية ونص، يرسل إلى `POST https://graph.facebook.com/v21.0/{PhoneNumberID}/messages`.
3. **القوالب:** يعرض القوالب المعتمدة من `GET https://graph.facebook.com/v21.0/{WABA_ID}/message_templates` ويرسل القالب للرقم.
4. **الوسائط:** رفع ملف إلى `POST .../{PhoneNumberID}/media`، وإرسال صورة أو مستند برابط أو بمعرّف الوسائط.
5. **السجل:** يعرض استجابة Meta كاملة أسفل الصفحة. الرمز (Token) لا يظهر أبدا في الواجهة ولا في السجل.

## الحماية
- كل شيء مقفل بكلمة مرور تضبطها في متغير البيئة `ACCESS_PASSWORD`. بدونها اللوحة مقفلة تماما.
- بعد 8 محاولات خاطئة يُحظر العنوان 10 دقائق.
- الرمز يُخزَّن على الخادم فقط. الأفضل وضعه في متغيرات البيئة (`WA_TOKEN`, `WA_PHONE_NUMBER_ID`, `WA_WABA_ID`) لأن ملفات الخادم المجاني على Render تُمسح عند إعادة التشغيل، بينما متغيرات البيئة تبقى.

## التشغيل محليا
```
npm install
ACCESS_PASSWORD=كلمة-مرورك npm start
```
ثم افتح http://localhost:3000. الاختبارات: `npm test`.

## كيف تحصل على بيانات Meta (خطوات بسيطة)

### قبل البدء تحتاج
- حساب فيسبوك شخصي.
- **رقم هاتف مخصص للعمل** لا يكون مسجلا في واتساب العادي ولا في واتساب للأعمال. إذا كان مسجلا يجب حذف حساب واتساب عليه أولا.
- بيانات المؤسسة: الاسم القانوني، العنوان، الموقع أو صفحة فيسبوك، وأحيانا مستند رسمي (سجل تجاري) للتوثيق.

### 1) إنشاء تطبيق Meta
1. ادخل https://developers.facebook.com وسجّل كمطوّر.
2. اضغط **My Apps** ثم **Create App**.
3. اختر نوع التطبيق **Business** (الأعمال) ثم أكمل الاسم والبريد.
4. من لوحة التطبيق أضف المنتج **WhatsApp** (Set up).
5. اربط التطبيق بحساب **Meta Business** لمؤسستك (أو أنشئه من https://business.facebook.com).

### 2) Phone Number ID و WhatsApp Business Account ID
1. في التطبيق افتح **WhatsApp ← API Setup**.
2. أضف رقم الهاتف الخاص بالعمل (Add phone number) وأدخل رمز التحقق الذي يصلك برسالة أو مكالمة.
3. في نفس الصفحة سترى:
   - **Phone number ID** ← انسخه وضعه في حقل Phone Number ID.
   - **WhatsApp Business Account ID** ← انسخه وضعه في حقل WhatsApp Business Account ID.

### 3) Permanent Token (الرمز الدائم)
الرمز المؤقت في صفحة API Setup ينتهي بعد 24 ساعة، فلا تستخدمه. للحصول على رمز دائم:
1. ادخل https://business.facebook.com/settings ثم **Users ← System Users**.
2. اضغط **Add** وأنشئ مستخدم نظام باسم مثل `wa-panel` بدور **Admin**.
3. اضغط **Add Assets** واختر **Apps**، ثم اختر تطبيقك وفعّل **Full control**.
4. اضغط **Generate New Token** واختر التطبيق، ثم اختر الصلاحيتين:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
5. اضغط Generate وانسخ الرمز فورا. لا يُعرض مرة ثانية. ضعه في حقل Permanent Token.
6. لا ترسل الرمز لأحد ولا تضعه في دردشة.

### 4) القوالب (Templates)
- الرسالة الحرة تصل فقط خلال 24 ساعة من آخر رسالة كتبها العميل.
- لمراسلة عميل جديد أنشئ قالبا من https://business.facebook.com/wa/manage/message-templates وانتظر اعتماده، ثم يظهر في صفحة القوالب في اللوحة.

### 5) حدود وتكاليف
- أول 1000 محادثة خدمة شهريا مجانية. رسائل القوالب التسويقية لها سعر حسب الدولة.
- راجع الأسعار الحالية في https://developers.facebook.com/docs/whatsapp/pricing
- أرسل فقط لمن وافق على استلام رسائلك.

## النشر على Render (مجاني)
1. ارفع المشروع إلى GitHub.
2. في Render: **New ← Web Service** واختر المستودع. البيئة Node، أمر البناء `npm install`، أمر التشغيل `node server.js`، والخطة Free.
3. أضف متغير البيئة `ACCESS_PASSWORD` (وبقية المتغيرات اختياريا).

## الترخيص
MIT
