# دليل تشغيل ونشر «ارتقاء» خطوة بخطوة

ستحتاج إلى حساب GitHub لرفع الكود، وحساب Google يملك صلاحية إنشاء مشروع Firebase وربطه بالفوترة. سيحفظ GitHub ملفات المشروع. ستستضيف Firebase Hosting التطبيق وتربطه بخدمات تسجيل الدخول وقاعدة البيانات والملفات.

## ١. فك الضغط وتجهيز الطرفية

1. نزّل `irtiqaa.zip` وفك الضغط في مجلد يمكنك العثور عليه.
2. افتح المجلد المستخرج `irtiqaa` في محرّر مثل VS Code. افتح طرفية داخل المجلد الذي يحتوي على `package.json` و`firebase.json`. على Windows يمكنك استخدام **Git Bash** لتشغيل الأوامر أدناه كما هي. على macOS وLinux استخدم الطرفية المعتادة.
3. ثبّت Node.js 22 LTS وGit وGoogle Cloud CLI على جهازك. تحتاج Java 21 إذا أردت تشغيل اختبارات المحاكيات محليًا. افتح طرفية جديدة بعد التثبيت وتحقق من الأدوات.

```bash
node --version
npm --version
git --version
gcloud --version
java -version
```

4. ثبّت اعتماديات الواجهة واعتماديات الخادم. تُثبّت هذه الأوامر أيضًا Firebase CLI المحلي بحسب ملفات القفل الموجودة في الحزمة.

```bash
npm ci
npm --prefix functions ci
```

- [Node.js](https://nodejs.org/en/download)
- [Git](https://git-scm.com/install/)
- [Google Cloud CLI](https://docs.cloud.google.com/sdk/docs/install)

## ٢. رفع الكود إلى GitHub

يمكنك إكمال إعداد Firebase قبل هذه المرحلة أو بعدها. إذا كان لديك مستودع يحتوي على عمل سابق، افتح نسخة محلية منه وضع ملفات التطبيق في المكان المتفق عليه، ثم راجع التغييرات قبل الالتزام بها. الأوامر التالية خاصة بمستودع جديد وفارغ.

1. سجّل دخولك إلى GitHub وافتح **New repository**. اختر حسابك أو مؤسستك في **Owner**، واكتب اسم المستودع `irtiqaa`، واختر **Private** إذا كان الوصول للفريق فقط.
2. أنشئ المستودع من دون توليد README أو .gitignore أو رخصة من GitHub. انسخ رابط HTTPS من صفحة المستودع. شكله `https://github.com/OWNER/irtiqaa.git`.
3. شغّل الأوامر من مجلد المشروع. توقّف عند `git status --short` وراجع الأسماء. يجب أن ترى ملفات المشروع مثل `README.md` و`firestore.rules` و`.env.example`، بينما يستبعد `.gitignore` ملف `.env` الفعلي و`node_modules/` ومخرجات البناء.

```bash
git init -b main
git add .
git status --short
git commit -m "Add Irtiqaa learning application"
git remote add origin https://github.com/OWNER/irtiqaa.git
git push -u origin main
```

4. استبدل `OWNER` بمالك المستودع. إذا طلب Git تعريف مؤلف الالتزام، استخدم `git config user.name "YOUR NAME"` و`git config user.email "YOUR GITHUB EMAIL"` من داخل المجلد ثم أعد أمر الالتزام. إذا طلب المصادقة عند الرفع، يمكنك استخدام جلسة GitHub CLI بعد تثبيته عبر `gh auth login` ثم `gh auth setup-git`. راجع الملفات في صفحة المستودع بعد الرفع. يمكنك أيضًا استخدام GitHub Desktop لإضافة المجلد المحلي ونشره كمستودع خاص.

[رفع مشروع محلي إلى GitHub](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)

## ٣. إنشاء مشروع Firebase وتشغيل خدماته

1. افتح [Firebase Console](https://console.firebase.google.com/)، واضغط **Create a project** أو **Add project**. اختر اسم العرض «ارتقاء». انسخ **Project ID** الذي يظهر أثناء الإنشاء أو في **Project settings → General**. احتفظ به لأن اسم العرض ومعرّف المشروع قيمتان مختلفتان. Analytics اختياري لهذا التطبيق.
2. اربط المشروع بخطة **Blaze** من صفحة الاستخدام والفوترة. تتيح الخطة نشر Functions وتهيئة Cloud Storage.
3. من **Build → Authentication** اضغط **Get started**، ثم **Sign-in method → Email/Password**. فعّل **Email/Password** واحفظ. اترك الدخول بالبريد من خلال رابط **Email link** معطّلًا. واجهة ارتقاء تستخدم اسم المستخدم، وتحوله داخليًا إلى معرّف يتوافق مع Firebase.
4. من إعدادات Authentication، انتقل إلى **Upgrade to Identity Platform** إذا ظهرت الترقية. ضمن **Authentication → Settings → User actions** عطّل سماح العملاء بإنشاء الحسابات وحذفها. إذا لم تجد الإعداد، نفّذ أمر Identity Platform الموجود في القسم ٥ بعد تهيئة Google Cloud CLI. إنشاء الحسابات من لوحة الإدارة يعمل عبر Admin SDK.
5. من **Build → Firestore Database → Create database** اختر **Standard edition** وقاعدة البيانات الافتراضية `(default)`. اختر موقع التخزين وابدأ في **Production mode**. ستنشر قواعد التطبيق في القسم ٧.
6. من **Build → Storage → Get started** أنشئ الحاوية الافتراضية واربطها بالمشروع. دوّن اسمها كما يظهر في **Files** من دون `gs://`. الحاويات الحديثة غالبًا تنتهي بـ `.firebasestorage.app`، وقد تنتهي القديمة بـ `.appspot.com`. استخدم الاسم الفعلي.
7. من **Project overview** اضغط أيقونة **Web** `</>`، أو اذهب إلى **Project settings → General → Your apps → Add app → Web**. سمّ التطبيق `Irtiqaa Web` واضغط **Register app**. سيظهر كائن إعداد اسمه `firebaseConfig`. احتفظ بالقيم `apiKey` و`authDomain` و`projectId` و`storageBucket` و`appId`.

- [إدارة حسابات Firebase Authentication](https://firebase.google.com/docs/auth/users)
- [إنشاء حاوية Firebase Storage](https://firebase.google.com/docs/storage/web/start)
- [قواعد Firebase ونشرها](https://firebase.google.com/docs/rules/manage-deploy)

## ٤. ربط نسخة المشروع المستخرجة بـ Firebase

أنشئ ملف الإعداد المحلي من القالب. إذا سبق أن استخدمت المحاكيات محليًا فافتح ملف `.env` الموجود وعدّل قيمه مباشرة.

```bash
cp .env.example .env
```

افتح `.env` في محرر النصوص، واملأ القيم المقابلة في `firebaseConfig`، واستخدم معرّف المشروع نفسه في `GOOGLE_CLOUD_PROJECT`.

| اسم السطر في `.env` | ما تضعه فيه |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | قيمة `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | قيمة `authDomain` كاملة |
| `VITE_FIREBASE_PROJECT_ID` | قيمة `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | قيمة `storageBucket` من دون `gs://` |
| `VITE_FIREBASE_APP_ID` | قيمة `appId` كاملة |
| `VITE_FIREBASE_EMULATORS` | `false` عند النشر |
| `GOOGLE_CLOUD_PROJECT` | معرّف مشروع Firebase للإدارة الأولى |

احفظ الملف باسم `.env` في المجلد نفسه الذي يحتوي على `package.json`. تأكد من أن الامتداد الفعلي هو `.env` وأن نظام Windows لم يضف `.txt`. اترك سطري `FIREBASE_AUTH_EMULATOR_HOST` و`FIRESTORE_EMULATOR_HOST` معلّقين أو احذفهما في نسخة الإنتاج. يفيد الأمر التالي في تأكيد أن Git يتجاهل الملف.

```bash
git check-ignore .env
```

تتضمن الحزمة `.firebaserc.example` لمن يريد ضبط مشروع افتراضي للـ CLI. في أوامر هذا الدليل نمرّر `--project` صراحة في كل خطوة نشر.

## ٥. تسجيل دخول الأدوات وضبط سياسة الحسابات

استخدم حساب Google الذي يستطيع إدارة المشروع. ستحتاج إلى معرّف المشروع واسم الحاوية اللذين دوّنتهما أعلاه.

```bash
npx firebase login
npx firebase projects:list
gcloud auth login
export IRTIQAA_PROJECT_ID='YOUR_FIREBASE_PROJECT_ID'
export IRTIQAA_STORAGE_BUCKET='YOUR_FIREBASE_STORAGE_BUCKET'
gcloud config set project "$IRTIQAA_PROJECT_ID"
```

استبدل القيمتين المكتوبتين بالأحرف الكبيرة داخل علامات الاقتباس. تحقّق من ظهور المعرف نفسه في `projects:list`. متغيّرا الطرفية `IRTIQAA_PROJECT_ID` و`IRTIQAA_STORAGE_BUCKET` صالحان داخل الطرفية الحالية. إذا فتحت طرفية أخرى، عيّنهما فيها أيضًا.

إذا عطّلت إنشاء الحسابات وحذفها من شاشة Authentication، انتقل إلى القسم التالي. إذا لم تجد الخيار في الشاشة، شغّل الأمر بعد تفعيل Identity Platform. يحتاج حساب Google إلى صلاحية تعديل إعدادات Authentication.

```bash
curl -fsS -X PATCH \
  -H "Authorization: Bearer $(gcloud auth print-access-token)" \
  -H 'Content-Type: application/json' \
  --data '{"client":{"permissions":{"disabledUserSignup":true,"disabledUserDeletion":true}}}' \
  "https://identitytoolkit.googleapis.com/admin/v2/projects/${IRTIQAA_PROJECT_ID}/config?updateMask=client.permissions"
```

[مرجع تعديل إعداد Identity Platform](https://docs.cloud.google.com/identity-platform/docs/reference/rest/v2/projects/updateConfig)

## ٦. السماح للواجهة بتحميل التسجيلات وتهيئة خدمة الخادم

1. انسخ قالب CORS إلى ملف محلي وافتح النسخة. عدّل النطاقات في المثال الآتي باستخدام **Project ID** في مكان `YOUR_FIREBASE_PROJECT_ID`. أضف عنوان موقعك المخصّص إلى نفس القائمة إذا كنت قد ربطته بالفعل. أصول CORS هي اسم النطاق وبروتوكوله، من دون مسار أو شرطة مائلة في آخر العنوان.

```bash
cp storage.cors.example.json storage.cors.json.local
```

```json
[
  {
    "origin": [
      "http://localhost:3000",
      "https://YOUR_FIREBASE_PROJECT_ID.web.app",
      "https://YOUR_FIREBASE_PROJECT_ID.firebaseapp.com"
    ],
    "method": ["GET", "HEAD"],
    "responseHeader": ["Content-Type"],
    "maxAgeSeconds": 3600
  }
]
```

2. طبّق الملف على حاوية Storage. إعداد CORS يسمح للمتصفح بطلب التسجيل من نطاق الواجهة، وتظل قواعد Storage هي التي تقرر من يستطيع قراءة التسجيل.

```bash
gcloud storage buckets update "gs://$IRTIQAA_STORAGE_BUCKET" --cors-file=storage.cors.json.local
```

3. تستخدم Cloud Functions من الجيل الثاني حساب تشغيل. في مشروع جديد، حسابها الافتراضي هو حساب Compute Engine. اعثر على **Project number** في إعدادات المشروع. حساب التشغيل الافتراضي يظهر بالشكل `PROJECT_NUMBER-compute@developer.gserviceaccount.com`. من **Google Cloud Console → IAM & Admin → IAM** امنح حساب تشغيل Functions في مشروع ارتقاء دور **Cloud Datastore User** لقراءة وكتابة بيانات Firestore، ودور **Firebase Authentication Admin** لإدارة الحسابات. من **Cloud Storage → Buckets → حاوية ارتقاء → Permissions** امنح الحساب نفسه دور **Storage Object Viewer** على الحاوية لفحص ملف الفيديو عند النشر. إذا كان مشروعك يستخدم حساب تشغيل مخصصًا، امنح الأدوار للحساب الذي سيشغّل الدالتين `mutate` و`progress`. تُدار صلاحيات ربط قواعد Storage بـ Firestore على حساب خدمة Firebase Storage عند طلب Firebase في خطوة النشر التالية.

- [حسابات تشغيل Cloud Functions](https://firebase.google.com/docs/functions/manage-functions)
- [ربط قواعد Storage بمستندات Firestore](https://firebase.google.com/docs/storage/security/rules-conditions)
- [إعداد CORS في Cloud Storage](https://docs.cloud.google.com/storage/docs/configuring-cors)

## ٧. بناء التطبيق ونشره

1. راجع معرّف المشروع ثم شغّل أمر النشر. يحتوي المشروع على `firebase.json` والقواعد والفهارس وإعداد Hosting.

```bash
printf '%s\n' "$IRTIQAA_PROJECT_ID"
npm run deploy -- --project "$IRTIQAA_PROJECT_ID"
```

2. عند أول تشغيل، قد يطلب Firebase CLI تفعيل خدمات Google Cloud أو السماح لـ Cloud Storage Security Rules بقراءة Firestore؛ وافق إذا ظهر اسم مشروع ارتقاء الصحيح. وقد يعرض إعداد سياسة الاحتفاظ بملفات نشر Functions في Artifact Registry.
3. عند ظهور **Deploy complete**، انسخ **Hosting URL** من المخرجات. افتح الرابط وتحقق من ظهور شاشة تسجيل الدخول. افحص **Firestore Database → Indexes** إذا طلبت إحدى اللوحات فهرسًا، وانتظر وصول الفهارس إلى حالة جاهزة.
4. في الإصدارات التالية، ارفع الكود إلى GitHub بالأوامر المعتادة، وشغّل أمر النشر مرة أخرى من مجلد المشروع بعد مراجعة التغييرات.

[مرجع أوامر Firebase CLI](https://firebase.google.com/docs/cli)

## ٨. إنشاء أول حساب إدارة

1. استخدم حساب خدمة مخوّل لإدارة Firebase Authentication والكتابة إلى Firestore. يمكنك استخدام حساب تشغيل Functions الذي أعددته في القسم ٦. من **Google Cloud Console → IAM & Admin → Service Accounts** افتح صفحة حساب الخدمة ثم تبويب **Permissions → Grant access**. أضف حساب Google الذي سيجري التأسيس وامنحه دور **Service Account Token Creator** على حساب الخدمة هذا. إذا ظهر طلب لتفعيل **IAM Service Account Credentials API** في المشروع، فعّله.
2. في طرفية جهازك، انسخ بريد حساب الخدمة من صفحة الحساب وضعه في الأمر أدناه. ينتج تسجيل الدخول بيانات اعتماد قصيرة الأجل باستخدام حساب الخدمة، ويُبقي المفاتيح خارج المشروع. اعتماد Firebase CLI من القسم ٥ يسمح بالنشر. اعتماد التطبيق هنا يسمح لأداة التأسيس بالكتابة إلى Firebase Authentication وFirestore.

```bash
export IRTIQAA_BOOTSTRAP_SERVICE_ACCOUNT='YOUR_SERVICE_ACCOUNT_EMAIL'
gcloud auth application-default login --impersonate-service-account="$IRTIQAA_BOOTSTRAP_SERVICE_ACCOUNT"
npm run bootstrap
```

3. ستُسأل عن **اسم المدير** الذي سيظهر داخل التطبيق، ثم **اسم المستخدم** الذي ستدخل به في شاشة ارتقاء، ثم **كلمة المرور**. اكتب كلمة المرور واضغط Enter رغم عدم ظهور الحروف في الطرفية. طول كلمة المرور المقبول من ١٠ إلى ١٢٠ رمزًا. يحفظ التطبيق بيانات الدخول عبر Firebase Authentication.
4. انتظر رسالة «تم إنشاء حساب الإدارة الأولى»، ثم سجّل دخولك على رابط Hosting باسم المستخدم وكلمة المرور اللذين حددتهما. يُستخدم أمر التأسيس مرة واحدة لكل مشروع. تنشئ الحسابات الإضافية من **الحسابات → حساب جديد** داخل لوحة الإدارة.
5. إذا ظهر خطأ صلاحيات، راجع **Service Account Token Creator** على حساب الخدمة نفسه، ودوري **Firebase Authentication Admin** و**Cloud Datastore User** لحساب الخدمة داخل المشروع. إذا ظهر خطأ مرتبط بمشروع حصة الاستخدام، فتحقق من صلاحية استخدام خدمات المشروع ثم شغّل `gcloud auth application-default set-quota-project "$IRTIQAA_PROJECT_ID"`. إذا توقف التأسيس بعد حجز اسم المدير وقبل رسالة النجاح، أعد تشغيله مستخدمًا اسم المستخدم نفسه.
6. إذا أضفت صلاحية **Service Account Token Creator** مؤقتًا لغرض التأسيس، يمكنك إزالتها بعد تأكيد أول دخول من صفحة حساب الخدمة.

- [استخدام حساب خدمة لبيانات الاعتماد المحلية](https://docs.cloud.google.com/docs/authentication/use-service-account-impersonation)
- [متطلبات مصادقة Firebase Admin SDK](https://firebase.google.com/docs/admin/setup)

## ٩. التحقق على الموقع المنشور قبل إدخال بيانات الطلاب

1. أنشئ من لوحة الإدارة حسابًا لكل دور تريد تجربته. اجعل الطالب التجريبي في الصف السادس، وأنشئ ولي أمر مستقلًا ومعلمًا ومسؤول تسجيل.
2. من **الحسابات** افتح حساب ولي الأمر واضغط **الطلاب المرتبطون** ثم اختر الطالب التجريبي. من **المجموعات** أنشئ مجموعة للصف السادس وأسندها إلى المعلم التجريبي.
3. ادخل بحساب مسؤول التسجيل من نافذة خاصة. افتح **طلبات التسجيل → طلب جديد** وأدخل طلبًا تجريبيًا. بعد حفظه استخدم **توزيع على مجموعة** لاختيار حساب الطالب والمجموعة.
4. بحساب المعلم، افتح **مجموعاتي → الطلاب → الحضور والنتائج** وسجّل حضور الطالب. بحساب ولي الأمر تحقق من ظهور الحصة. راجع أن المجموعات الأخرى غائبة عن لوحة المعلم، وأن ولي الأمر يرى فقط الطلاب المرتبطين به.
5. بحساب الإدارة، أضف مسودة تمرين أو نموذج اختبار في الصف السادس، ثم انشره. ادخل بحساب الطالب وحل النشاط، ثم راجع النتيجة من لوحة الطالب ولوحة المعلم وولي الأمر. جرّب أيضًا رفع مقطع MP4 قصير إن كنت ستستخدم التسجيلات الخاصة.
6. أضف لاحقًا مواد الإطلاق المعتمدة للصفوف السادس إلى التاسع بعد مراجعتها ومطابقتها للمنهج.

## تشخيص الحالات الشائعة

| ما يظهر | ما تراجعه |
| --- | --- |
| اتصال Firebase غير معدّ لهذه النسخة | افحص قيم `VITE_FIREBASE_*` في `.env` داخل مجلد المشروع، ثم أعد بناء الواجهة ونشرها. |
| مشروعك غائب من `firebase projects:list` | تحقق من حساب Google الذي سجلت به في Firebase CLI ومن صلاحيات هذا الحساب في المشروع. |
| رسالة أن الحساب غير مفعّل في ارتقاء | ادخل باسم المستخدم الذي أنشأته أداة التأسيس أو لوحة إدارة ارتقاء. بيانات لوحة الدور تُحفظ في Firestore عند إنشاء الحساب من هذه المسارات. |
| الدوال الإدارية تعيد خطأً داخليًا | افتح **Functions → Logs**، وراجع دور حساب تشغيل الدالة في IAM وقيمة Project ID. |
| الفيديو يعمل على نطاق ويخفق على آخر | افحص أن عنوان النطاق الذي فتحته مطابق لقائمة CORS وأن القاعدة تسمح للطالب من الصف المحدد بقراءة التسجيل المنشور. |
| فشل الرفع إلى GitHub | افحص `git remote -v` وتأكد من اسم المالك والمستودع وحساب GitHub وصلاحية الكتابة. |
| تريد تجربة محلية قبل تفعيل الفوترة | اتبع قسم التشغيل المحلي في `README.md` باستخدام `.env.emulator.example`. شغّل المحاكيات في طرفية، وأنشئ حساب الإدارة وشغّل الواجهة من طرفية ثانية. |

يوفّر `npm test` اختبارات الصلاحيات على المحاكيات. يمكن تشغيل البناء وحده بواسطة `npm run build`. ويُعاد بناء نسخة Hosting بعد أي تغيير لقيم إعداد الواجهة.
