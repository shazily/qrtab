export type OrderingLanguage = "en" | "ar";
export const orderingCopy = {
  en: {
    viewDemo: "View-only demo", fullDemo: "Full ordering demo", enter: "Enter full service ordering experience", leave: "Switch to view-only menu",
    clearTitle: "Switch to view-only menu?", clearBody: "Your unsent cart will be cleared. Submitted orders stay saved.", cancel: "Keep ordering", clear: "Clear cart & switch", busy: "Please wait…",
    disabled: "Ordering is unavailable. You can still browse the menu; please order with the restaurant team.",
    onMenu: "You’re on Digital Menu.", ready: "Ready for guests to scan and order from their table?", requestTable: "Request table ordering", sent: "Request sent — we’ll follow up to enable table ordering.",
    mode: "Operating mode", free: "Digital Menu & Printable QRs", active: "Active", premium: "Full-Service Ordering", locked: "Premium · Request activation",
    freeFeatures: "Menu items, categories, allergen tags and printable table QR codes.", premiumFeatures: "Guest ordering, waiter approval, kitchen screens, VAT bill closeout and delivery channel tracking.",
    request: "Request Full-Service Ordering", received: "Request received", contacted: "Under review", activated: "Activated", declined: "Not activated", requestTitle: "Request full-service ordering",
    name: "Contact name", phone: "Phone / WhatsApp", tables: "Number of tables", notes: "Note / POS interest (optional)", submit: "Send inquiry", saved: "Inquiry saved for the TableQR team to review.", close: "Close", error: "We couldn’t save your inquiry. Please try again.",
    requests: "Upgrade requests", all: "All statuses", noRequests: "No upgrade requests.", enable: "Enable ordering", disable: "Disable ordering", confirm: "Confirm", changeTitle: "Change ordering access?", openOrders: "Open orders", finish: "Existing orders can still be completed and billed.", changed: "Ordering access updated.", invalidPhone: "Enter an international phone number, for example +971501234567.",
  },
  ar: {
    viewDemo: "عرض تجريبي للقائمة فقط", fullDemo: "عرض تجريبي للطلبات", enter: "الدخول إلى تجربة الطلب بالخدمة الكاملة", leave: "العودة إلى عرض القائمة فقط",
    clearTitle: "العودة إلى عرض القائمة فقط؟", clearBody: "سيتم مسح سلة الطلبات غير المرسلة. تبقى الطلبات المرسلة محفوظة.", cancel: "متابعة الطلب", clear: "مسح السلة والعودة", busy: "يرجى الانتظار…",
    disabled: "الطلب غير متاح. يمكنك تصفح القائمة والطلب من فريق المطعم.",
    onMenu: "أنت على القائمة الرقمية.", ready: "هل أنت جاهز ليطلب الضيوف من طاولتهم عبر رمز QR؟", requestTable: "طلب تفعيل الطلب من الطاولة", sent: "تم إرسال الطلب — سنتواصل معك لتفعيل الطلب من الطاولة.",
    mode: "وضع التشغيل", free: "قائمة رقمية ورموز QR قابلة للطباعة", active: "مفعّل", premium: "طلبات بالخدمة الكاملة", locked: "خدمة مدفوعة · طلب التفعيل",
    freeFeatures: "الأطباق والفئات ومعلومات الحساسية ورموز QR للطاولات.", premiumFeatures: "طلبات الضيوف وموافقة النادل وشاشات المطبخ وإغلاق الفاتورة مع الضريبة وتتبع طلبات التوصيل.",
    request: "طلب تفعيل الخدمة الكاملة", received: "تم استلام الطلب", contacted: "قيد المراجعة", activated: "تم التفعيل", declined: "لم يتم التفعيل", requestTitle: "طلب الخدمة الكاملة",
    name: "اسم جهة الاتصال", phone: "الهاتف / واتساب", tables: "عدد الطاولات", notes: "ملاحظة / نظام نقاط البيع (اختياري)", submit: "إرسال الطلب", saved: "تم حفظ طلبك لمراجعته من فريق TableQR.", close: "إغلاق", error: "تعذر حفظ الطلب. يرجى المحاولة مجدداً.",
    requests: "طلبات الترقية", all: "جميع الحالات", noRequests: "لا توجد طلبات ترقية.", enable: "تفعيل الطلبات", disable: "إيقاف الطلبات", confirm: "تأكيد", changeTitle: "تغيير إمكانية الطلب؟", openOrders: "الطلبات المفتوحة", finish: "يمكن إكمال الطلبات الحالية وإغلاق فواتيرها.", changed: "تم تحديث إمكانية الطلب.", invalidPhone: "أدخل رقم هاتف دولياً، مثلاً ‎+971501234567.",
  },
} as const;