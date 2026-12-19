/**
 * أدوات حفظ واستعادة حالة الجلسة داخل التبويب (sessionStorage)
 * تضمن عدم رجوع اللاعب للخلف أو فقدان تقدّمه عند تحديث الصفحة (Refresh)
 * مع بقاء كل تبويب مستقلاً عند تجربة اللعب الجماعي من نفس المتصفح.
 */

export function saveTabState<T>(key: string, data: T): void {
  try {
    sessionStorage.setItem(`min_awwal_tab_${key}`, JSON.stringify(data));
  } catch {
    // ignore quota errors cleanly
  }
}

export function loadTabState<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(`min_awwal_tab_${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function clearTabState(key: string): void {
  try {
    sessionStorage.removeItem(`min_awwal_tab_${key}`);
  } catch {
    // ignore
  }
}
