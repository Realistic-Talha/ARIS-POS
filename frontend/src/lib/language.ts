import i18n from '@/lib/i18n';

export type AppLanguage = 'en' | 'ur';

export const LANGUAGE_CACHE_KEY = 'alrajput-language';

type AttributeSnapshot = {
  placeholder?: string;
  title?: string;
  ariaLabel?: string;
};

const originalTextByNode = new WeakMap<Text, string>();
const originalAttrsByElement = new WeakMap<HTMLElement, AttributeSnapshot>();

let observer: MutationObserver | null = null;
let isApplyingTranslations = false;

const partialPhraseMap: Array<[string, string]> = [
  ['Search products... (Cement, Steel, Tiles)', 'آئٹمز تلاش کریں... (سیمنٹ، سریا، ٹائلز)'],
  ['Search inventory...', 'اسٹاک تلاش کریں...'],
  ['Search products...', 'آئٹمز تلاش کریں...'],
  ['Search customers...', 'خریدار تلاش کریں...'],
  ['Search suppliers...', 'سپلائر تلاش کریں...'],
  ['Customer name (optional)', 'خریدار کا نام (اختیاری)'],
  ['Try a different search or category', 'مختلف تلاش یا زمرہ آزمائیں'],
  ['Click products to add them', 'شامل کرنے کے لیے آئٹمز پر کلک کریں'],
  ['Reason for adjustment...', 'درستگی کی وجہ لکھیں...'],
  ['No stock movement logs available.', 'اسٹاک آمد و رفت کا ریکارڈ دستیاب نہیں۔'],
  ['No products found', 'کوئی آئٹم نہیں ملا'],
  ['Checkout failed. Please ensure backend is running and try again.', 'بل مکمل نہیں ہوا۔ براہ کرم بیک اینڈ چلتا ہوا ہو اور دوبارہ کوشش کریں۔'],
  ['Unable to load products from backend.', 'بیک اینڈ سے آئٹمز لوڈ نہیں ہو سکے۔'],
  ['Failed to load settings from backend.', 'بیک اینڈ سے ترتیبات لوڈ نہیں ہو سکیں۔'],
  ['Settings saved successfully.', 'ترتیبات کامیابی سے محفوظ ہو گئیں۔'],
  ['Failed to save settings.', 'ترتیبات محفوظ نہیں ہو سکیں۔'],
  ['Failed to create user.', 'سٹاف اکاؤنٹ نہیں بن سکا۔'],
  ['User created successfully.', 'سٹاف اکاؤنٹ کامیابی سے بن گیا۔'],
  ['Password updated successfully.', 'پاس ورڈ کامیابی سے اپڈیٹ ہو گیا۔'],
  ['Failed to update password.', 'پاس ورڈ اپڈیٹ نہیں ہو سکا۔'],
  ['Please fill name, email and password for new user.', 'نئے سٹاف کے لیے نام، ای میل اور پاس ورڈ درج کریں۔'],
  ['No user available to update password.', 'پاس ورڈ اپڈیٹ کرنے کے لیے کوئی سٹاف موجود نہیں۔'],
  ['New password and confirm password must match.', 'نیا پاس ورڈ اور تصدیقی پاس ورڈ ایک جیسے ہونے چاہئیں۔'],
  ['Thank you for your business! Returns accepted within 7 days.', 'خریداری کا شکریہ! 7 دن کے اندر واپسی قبول ہے۔'],
  ['Manage stock procurement from suppliers', 'سپلائر سے مال کی خریداری مینج کریں'],
  ['Close', 'بند کریں'],
  ['per ', 'فی '],
  [' in stock', ' اسٹاک میں'],
  ['+ Add User', '+ سٹاف شامل کریں'],
  ['v1.0.0', 'ورژن 1.0.0'],
];

function getCachedLanguage(): AppLanguage {
  const cached = localStorage.getItem(LANGUAGE_CACHE_KEY);
  return cached === 'ur' ? 'ur' : 'en';
}

export function cacheLanguage(language: AppLanguage) {
  void i18n.changeLanguage(language);
  localStorage.setItem(LANGUAGE_CACHE_KEY, language);
}

function splitWhitespace(value: string) {
  const leading = value.match(/^\s*/)?.[0] ?? '';
  const trailing = value.match(/\s*$/)?.[0] ?? '';
  const core = value.slice(leading.length, value.length - trailing.length);
  return { leading, core, trailing };
}

function translateCoreText(value: string) {
  if (!value) {
    return value;
  }

  const packTranslated = i18n.t(value, { defaultValue: value });
  if (packTranslated !== value) {
    return packTranslated;
  }

  let output = value;
  for (const [from, to] of partialPhraseMap) {
    output = output.replaceAll(from, to);
  }

  output = output
    .replace(/\bRevenue\b/g, 'فروخت')
    .replace(/\bProfit\b/g, 'منافع')
    .replace(/\bSales\b/g, 'فروخت')
    .replace(/\bSupplier\b/g, 'سپلائر')
    .replace(/\bSuppliers\b/g, 'سپلائرز')
    .replace(/\bPurchase\b/g, 'خریداری')
    .replace(/\bPurchases\b/g, 'پرچیز')
    .replace(/\bExpense\b/g, 'خرچ')
    .replace(/\bExpenses\b/g, 'اخراجات')
    .replace(/\bDelivery\b/g, 'ڈلیوری')
    .replace(/\bDeliveries\b/g, 'ڈلیوریز')
    .replace(/\bCustomer\b/g, 'خریدار')
    .replace(/\bCustomers\b/g, 'خریدار')
    .replace(/\bUsers\b/g, 'سٹاف')
    .replace(/\bUser\b/g, 'سٹاف')
    .replace(/\bSave\b/g, 'محفوظ کریں')
    .replace(/\bAmount\b/g, 'رقم')
    .replace(/\bDate\b/g, 'تاریخ')
    .replace(/\bPayment\b/g, 'وصولی')
    .replace(/\bInvoice\b/g, 'بل')
    .replace(/\bProduct\b/g, 'آئٹم')
    .replace(/\bStock\b/g, 'اسٹاک')
    .replace(/\bValue\b/g, 'ویلیو')
    .replace(/\bSearch\b/g, 'تلاش')
    .replace(/\bSettings\b/g, 'ترتیبات')
    .replace(/\bReport\b/g, 'رپورٹ')
    .replace(/\bReports\b/g, 'رپورٹس')
    .replace(/\bOrder\b/g, 'بل')
    .replace(/\bTotal\b/g, 'کل')
    .replace(/\bSubtotal\b/g, 'ذیلی کل')
    .replace(/\bDiscount\b/g, 'ڈسکاؤنٹ')
    .replace(/\bRefresh\b/g, 'ریفریش')
    .replace(/\bPhone\b/g, 'فون')
    .replace(/\bAddress\b/g, 'پتہ')
    .replace(/\bStatus\b/g, 'حالت')
    .replace(/\bCategory\b/g, 'زمرہ')
    .replace(/\bActions\b/g, 'کارروائی');

  output = output
    .replaceAll('Rs.', 'روپے')
    .replaceAll('INV-', 'بل-');

  return output;
}

function translateText(value: string) {
  const { leading, core, trailing } = splitWhitespace(value);
  if (!core) {
    return value;
  }

  const translated = translateCoreText(core);
  return `${leading}${translated}${trailing}`;
}

function rememberAttrs(element: HTMLElement) {
  if (originalAttrsByElement.has(element)) {
    return;
  }

  originalAttrsByElement.set(element, {
    placeholder: element.getAttribute('placeholder') ?? undefined,
    title: element.getAttribute('title') ?? undefined,
    ariaLabel: element.getAttribute('aria-label') ?? undefined,
  });
}

function translateElementAttributes(element: HTMLElement) {
  rememberAttrs(element);

  const placeholder = element.getAttribute('placeholder');
  if (placeholder) {
    const translated = translateText(placeholder);
    if (translated !== placeholder) {
      element.setAttribute('placeholder', translated);
    }
  }

  const title = element.getAttribute('title');
  if (title) {
    const translated = translateText(title);
    if (translated !== title) {
      element.setAttribute('title', translated);
    }
  }

  const ariaLabel = element.getAttribute('aria-label');
  if (ariaLabel) {
    const translated = translateText(ariaLabel);
    if (translated !== ariaLabel) {
      element.setAttribute('aria-label', translated);
    }
  }
}

function restoreElementAttributes(element: HTMLElement) {
  const attrs = originalAttrsByElement.get(element);
  if (!attrs) {
    return;
  }

  if (attrs.placeholder === undefined) {
    element.removeAttribute('placeholder');
  } else {
    element.setAttribute('placeholder', attrs.placeholder);
  }

  if (attrs.title === undefined) {
    element.removeAttribute('title');
  } else {
    element.setAttribute('title', attrs.title);
  }

  if (attrs.ariaLabel === undefined) {
    element.removeAttribute('aria-label');
  } else {
    element.setAttribute('aria-label', attrs.ariaLabel);
  }
}

function shouldSkipTextNode(node: Text) {
  const parent = node.parentElement;
  if (!parent) {
    return true;
  }

  const tagName = parent.tagName;
  return tagName === 'SCRIPT' || tagName === 'STYLE' || tagName === 'NOSCRIPT';
}

function translateTextNode(textNode: Text) {
  if (shouldSkipTextNode(textNode)) {
    return;
  }

  const original = originalTextByNode.get(textNode) ?? textNode.nodeValue ?? '';
  if (!originalTextByNode.has(textNode)) {
    originalTextByNode.set(textNode, original);
  }

  const translated = translateText(original);
  if (translated !== textNode.nodeValue) {
    textNode.nodeValue = translated;
  }
}

function processNodeForTranslation(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    translateTextNode(node as Text);
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return;
  }

  const element = node as HTMLElement;
  translateElementAttributes(element);

  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);

  while (walker.nextNode()) {
    const current = walker.currentNode;

    if (current.nodeType === Node.TEXT_NODE) {
      translateTextNode(current as Text);
      continue;
    }

    if (current.nodeType === Node.ELEMENT_NODE) {
      translateElementAttributes(current as HTMLElement);
    }
  }
}

function translateDocumentTree() {
  processNodeForTranslation(document.body);
}

function restoreDocumentTree() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);

  while (walker.nextNode()) {
    const current = walker.currentNode;

    if (current.nodeType === Node.TEXT_NODE) {
      const textNode = current as Text;
      const original = originalTextByNode.get(textNode);
      if (typeof original === 'string' && original !== textNode.nodeValue) {
        textNode.nodeValue = original;
      }
      continue;
    }

    if (current.nodeType === Node.ELEMENT_NODE) {
      restoreElementAttributes(current as HTMLElement);
    }
  }
}

function stopObserver() {
  observer?.disconnect();
  observer = null;
}

function startObserver() {
  if (observer) {
    return;
  }

  observer = new MutationObserver((records) => {
    if (isApplyingTranslations) {
      return;
    }

    isApplyingTranslations = true;
    try {
      for (const record of records) {
        if (record.type === 'characterData' && record.target.nodeType === Node.TEXT_NODE) {
          translateTextNode(record.target as Text);
          continue;
        }

        if (record.type === 'attributes' && record.target.nodeType === Node.ELEMENT_NODE) {
          translateElementAttributes(record.target as HTMLElement);
          continue;
        }

        if (record.type === 'childList') {
          record.addedNodes.forEach((node) => {
            processNodeForTranslation(node);
          });
        }
      }
    } finally {
      isApplyingTranslations = false;
    }
  });

  observer.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['placeholder', 'title', 'aria-label'],
  });
}

export function applyLanguage(language: AppLanguage) {
  const root = document.documentElement;

  if (language === 'ur') {
    root.setAttribute('lang', 'ur');
    root.setAttribute('dir', 'rtl');
    root.classList.add('urdu-mode');
    cacheLanguage('ur');
    isApplyingTranslations = true;
    try {
      translateDocumentTree();
    } finally {
      isApplyingTranslations = false;
    }
    startObserver();
  } else {
    stopObserver();
    restoreDocumentTree();
    root.setAttribute('lang', 'en');
    root.setAttribute('dir', 'ltr');
    root.classList.remove('urdu-mode');
    cacheLanguage('en');
  }
}

export function bootstrapLanguage() {
  applyLanguage(getCachedLanguage());
}

export function isUrduEnabled() {
  return getCachedLanguage() === 'ur';
}
