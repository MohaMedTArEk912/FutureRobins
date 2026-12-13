type Translate = (english: string, arabic: string) => string;

export type AuthEmailStage = 'send' | 'verify' | 'reset';

export class AuthEmailError extends Error {
    readonly status: number;
    readonly code?: string;
    readonly field?: string;

    constructor(message: string, status: number, code?: string, field?: string) {
        super(message);
        this.status = status;
        this.code = code;
        this.field = field;
    }
}

export function toAuthEmailError(payload: unknown, status: number): AuthEmailError {
    const data = payload && typeof payload === 'object' ? payload as Record<string, unknown> : {};
    const issues = Array.isArray(data.errors) ? data.errors : [];
    const issue = issues.find((entry) => entry && typeof entry === 'object' && entry.field === 'email') ?? issues[0];
    return new AuthEmailError(
        typeof data.message === 'string' ? data.message : 'Email request failed',
        status,
        typeof data.code === 'string' ? data.code : undefined,
        typeof issue?.field === 'string' ? issue.field : undefined
    );
}

export function normalizeEmailAddress(value: string): string {
    return value.trim().toLowerCase();
}

export function emailAddressIssue(value: string, tx: Translate): string | null {
    const email = normalizeEmailAddress(value);
    if (!email) return tx('Enter your email address.', 'اكتب عنوان إيميلك.');
    const valid = /^[^\s@]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i.test(email);
    const local = email.split('@')[0];
    if (email.length > 254 || local.length > 64 || !valid || !/^[a-z0-9._'+-]+$/i.test(local) || /(^\.|\.\.|\.$)/.test(local)) {
        return tx('Enter a valid email address, like name@example.com.', 'اكتب عنوان إيميل صحيح، زي name@example.com.');
    }
    if (/\.(local|localhost|invalid|test|example)$/.test(email)) {
        return tx('Use an email address that can receive messages.', 'استخدم إيميل تقدر تستقبل عليه رسائل.');
    }
    return null;
}

export function normalizeEmailCode(value: string): string {
    return value
        .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
        .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
        .replace(/\D/g, '')
        .slice(0, 6);
}

export function isEmailFieldError(error: unknown): boolean {
    return error instanceof AuthEmailError && (
        error.field === 'email' || error.code === 'INVALID_EMAIL' || error.code === 'EMAIL_IN_USE'
    );
}

export function authEmailErrorMessage(error: unknown, stage: AuthEmailStage, tx: Translate): string {
    if (error instanceof AuthEmailError) {
        switch (error.code) {
            case 'INVALID_EMAIL':
                return tx('Enter a valid email address that can receive messages.', 'اكتب عنوان إيميل صحيح تقدر تستقبل عليه رسائل.');
            case 'EMAIL_IN_USE':
                return tx('This email already has an account. Sign in or reset your password.', 'الإيميل ده ليه حساب بالفعل. سجل دخول أو استرجع كلمة السر.');
            case 'VERIFICATION_EMAIL_UNAVAILABLE':
                return tx('We couldn’t send the verification email. Check the address and try again in a moment.', 'مقدرناش نبعت إيميل التفعيل. راجع عنوان الإيميل وجرب تاني بعد شوية.');
            case 'VERIFICATION_EXPIRED':
            case 'VERIFICATION_LINK_INVALID':
                return tx('This verification link or code is expired, invalid, or already used. Request a new code or sign in.', 'رابط أو كود التفعيل منتهي أو مش صحيح أو اتستخدم قبل كده. اطلب كود جديد أو سجل دخول.');
            case 'VERIFICATION_CODE_INVALID':
                return tx('That code didn’t match. Enter the latest 6-digit code from your email.', 'الكود ده مش صحيح. اكتب آخر كود من ٦ أرقام وصلك على الإيميل.');
            case 'VERIFICATION_ATTEMPTS_EXCEEDED':
                return tx('Too many incorrect codes. Request a new code and try again.', 'محاولات كتير بكود غلط. اطلب كود جديد وجرب تاني.');
            case 'RESET_CODE_INVALID':
                return tx('That reset code is invalid or expired. Request a new code and use the latest email.', 'كود تغيير كلمة السر مش صحيح أو منتهي. اطلب كود جديد واستخدم آخر إيميل وصلك.');
        }
        if (error.field === 'name') {
            return tx('Full name must be at least 2 characters.', 'الاسم الكامل لازم يكون حرفين على الأقل.');
        }
        if (error.field === 'password') {
            return tx('Password must be at least 6 characters.', 'كلمة السر لازم تكون ٦ حروف أو أرقام على الأقل.');
        }
        if (error.field === 'email') {
            return tx('Enter a valid email address, like name@example.com.', 'اكتب عنوان إيميل صحيح، زي name@example.com.');
        }
        if (error.status === 429) {
            return tx('Too many requests. Please wait a little before trying again.', 'في طلبات كتير. استنى شوية قبل ما تجرب تاني.');
        }
    }

    if (stage === 'verify') {
        return tx('We couldn’t verify your email. Try the latest code or request a new one.', 'مقدرناش نأكد إيميلك. جرّب آخر كود وصلك أو اطلب كود جديد.');
    }
    if (stage === 'reset') {
        return tx('We couldn’t reset your password. Check the latest code or request a new one.', 'مقدرناش نغيّر كلمة السر. راجع آخر كود وصلك أو اطلب كود جديد.');
    }
    return tx('We couldn’t process the email request. Check your connection and try again.', 'مقدرناش ننفّذ طلب الإيميل. راجع اتصالك وجرب تاني.');
}
