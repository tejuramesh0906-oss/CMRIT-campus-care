/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * CMRIT Campus Care — In-App 6-Digit OTP Password Reset Workflow.
 * Executes completely inside Campus Care with:
 * 1. Registered Email entry -> Send OTP
 * 2. 6-box OTP entry + Verify OTP + Resend OTP (60s cooldown) + 5-min expiry countdown
 * 3. New Password & Confirm Password with Show/Hide toggles + strength rules -> Update Password
 * 4. Success confirmation ("Password changed successfully") -> return to Login
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Mail,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
  ShieldCheck,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { authService } from '../../services/authService.ts';
import { evaluatePasswordStrength, validatePasswordStrength } from '../../core/validation.ts';

interface ResetPasswordPageProps {
  initialEmail?: string;
  onCancel: () => void;
  onSuccessReturnToLogin: (email: string, successMessage: string) => void;
}

type OtpFlowStep = 'email' | 'verify_otp' | 'change_password' | 'success';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({
  initialEmail = '',
  onCancel,
  onSuccessReturnToLogin,
}) => {
  const [step, setStep] = useState<OtpFlowStep>('email');
  const [email, setEmail] = useState(initialEmail);
  const [requestId, setRequestId] = useState<string>('');
  const [resetToken, setResetToken] = useState<string>('');

  // 6 individual digit boxes for OTP entry
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([null, null, null, null, null, null]);

  // Timers (in seconds remaining)
  const [expiresAtMs, setExpiresAtMs] = useState<number>(0);
  const [expiryRemainingSec, setExpiryRemainingSec] = useState<number>(0);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number>(0);
  const [cooldownRemainingSec, setCooldownRemainingSec] = useState<number>(0);

  // Change password form fields
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Feedback & loading
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialEmail && !email) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  // Countdown tick for 5-min OTP expiration and 60s Resend cooldown
  useEffect(() => {
    if (step !== 'verify_otp') return;

    const updateCountdowns = () => {
      const now = Date.now();
      setExpiryRemainingSec(expiresAtMs > now ? Math.ceil((expiresAtMs - now) / 1000) : 0);
      setCooldownRemainingSec(
        cooldownUntilMs > now ? Math.ceil((cooldownUntilMs - now) / 1000) : 0
      );
    };

    updateCountdowns();
    const timer = setInterval(updateCountdowns, 500);
    return () => clearInterval(timer);
  }, [step, expiresAtMs, cooldownUntilMs]);

  // Auto-focus first OTP box when entering verify_otp step
  useEffect(() => {
    if (step === 'verify_otp') {
      const t = setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 60);
      return () => clearTimeout(t);
    }
  }, [step]);

  // Step 1: Request 6-digit OTP
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setErrorMessage('Please enter your registered CMRIT college email address.');
      return;
    }

    setIsSubmitting(true);
    const result = await authService.sendForgotPasswordOtp(trimmedEmail, { isResend: false });
    setIsSubmitting(false);

    if (result.success && result.requestId) {
      const now = Date.now();
      const ttlMs = (result.expiresInSeconds || 300) * 1000;
      const cooldownMs = (result.cooldownSeconds || 60) * 1000;
      setEmail(result.email || trimmedEmail);
      setRequestId(result.requestId);
      setResetToken('');
      setOtpDigits(['', '', '', '', '', '']);
      setExpiresAtMs(result.expiresAt || now + ttlMs);
      setCooldownUntilMs(now + cooldownMs);
      setInfoMessage(
        result.message ||
          `A 6-digit verification code has been sent to ${result.email || trimmedEmail}.`
      );
      setStep('verify_otp');
    } else {
      if (result.retryAfterSeconds && step === 'email') {
        setCooldownUntilMs(Date.now() + result.retryAfterSeconds * 1000);
      }
      setErrorMessage(result.error || 'Unable to send OTP verification email.');
    }
  };

  // Resend OTP (enforces 60-second cooldown)
  const handleResendOtp = async () => {
    if (cooldownRemainingSec > 0 || isResending || isSubmitting) return;
    setErrorMessage(null);
    setInfoMessage(null);

    setIsResending(true);
    const result = await authService.sendForgotPasswordOtp(email, { isResend: true });
    setIsResending(false);

    if (result.success && result.requestId) {
      const now = Date.now();
      const ttlMs = (result.expiresInSeconds || 300) * 1000;
      const cooldownMs = (result.cooldownSeconds || 60) * 1000;
      setRequestId(result.requestId);
      setResetToken('');
      setOtpDigits(['', '', '', '', '', '']);
      setExpiresAtMs(result.expiresAt || now + ttlMs);
      setCooldownUntilMs(now + cooldownMs);
      setInfoMessage(
        result.message || 'A new 6-digit verification code has been sent to your email.'
      );
      otpInputRefs.current[0]?.focus();
    } else {
      if (result.retryAfterSeconds) {
        setCooldownUntilMs(Date.now() + result.retryAfterSeconds * 1000);
      }
      setErrorMessage(result.error || 'Could not resend OTP right now.');
    }
  };

  // 6-box input handlers
  const handleOtpDigitChange = (index: number, rawValue: string) => {
    setErrorMessage(null);
    const cleaned = rawValue.replace(/\D/g, '');

    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    // Handle multi-character input / autofill into boxes
    if (cleaned.length > 1) {
      const next = [...otpDigits];
      const chars = cleaned.slice(0, 6).split('');
      for (let i = 0; i < 6; i++) {
        next[i] = chars[i] || '';
      }
      setOtpDigits(next);
      const targetFocus = Math.min(chars.length, 5);
      otpInputRefs.current[targetFocus]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
      } else if (index > 0) {
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
        otpInputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
      e.preventDefault();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    setErrorMessage(null);
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    const focusIndex = Math.min(pasted.length - 1, 5);
    otpInputRefs.current[Math.max(0, focusIndex)]?.focus();
  };

  // Step 2: Verify 6-digit OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const fullOtp = otpDigits.join('');
    if (!/^\d{6}$/.test(fullOtp)) {
      setErrorMessage('Please enter all 6 digits of your verification code.');
      return;
    }

    setIsSubmitting(true);
    const result = await authService.verifyForgotPasswordOtp({
      email,
      requestId,
      otp: fullOtp,
    });
    setIsSubmitting(false);

    if (result.success && result.resetToken) {
      setResetToken(result.resetToken);
      setNewPassword('');
      setConfirmPassword('');
      setStep('change_password');
    } else {
      setErrorMessage(result.error || 'Verification failed. Please check the 6-digit code.');
    }
  };

  // Step 3: Change password inside Campus Care
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      setErrorMessage(strength.error || 'Password does not meet security policy.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please verify both fields are identical.');
      return;
    }

    setIsSubmitting(true);
    const result = await authService.updatePasswordWithOtpSession({
      email,
      requestId,
      resetToken,
      newPassword,
      confirmPassword,
    });
    setIsSubmitting(false);

    if (result.success) {
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setStep('success');
    } else {
      setErrorMessage(result.error || 'Unable to update password. Please try again.');
    }
  };

  const strengthReport = evaluatePasswordStrength(newPassword);
  const fullOtpValue = otpDigits.join('');
  const isOtpExpired = step === 'verify_otp' && expiryRemainingSec <= 0;

  return (
    <div className="space-y-4" data-testid="forgot-password-otp-flow">
      {/* Header Row & Step Progress */}
      <div className="space-y-2.5 pb-2 border-b border-slate-200">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-teal-700 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 leading-snug">
              {step === 'email' && 'Forgot Password — Email Verification'}
              {step === 'verify_otp' && 'Enter 6-Digit Verification Code'}
              {step === 'change_password' && 'Set New Campus Care Password'}
              {step === 'success' && 'Password Updated'}
            </h2>
          </div>
          {step !== 'success' && (
            <button
              type="button"
              onClick={onCancel}
              className="text-[11px] font-medium text-slate-500 hover:text-slate-900 underline cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 pt-0.5"
            >
              <ArrowLeft className="w-3 h-3 shrink-0" />
              <span>Back to Sign In</span>
            </button>
          )}
        </div>

        {step !== 'success' && (
          <div className="grid grid-cols-3 gap-1.5 text-[10px] font-semibold">
            <div
              className={`py-1 px-2 rounded text-center border ${
                step === 'email'
                  ? 'bg-teal-50 border-teal-300 text-teal-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              1. Registered Email
            </div>
            <div
              className={`py-1 px-2 rounded text-center border ${
                step === 'verify_otp'
                  ? 'bg-teal-50 border-teal-300 text-teal-900'
                  : step === 'change_password'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-400'
              }`}
            >
              2. 6-Digit OTP
            </div>
            <div
              className={`py-1 px-2 rounded text-center border ${
                step === 'change_password'
                  ? 'bg-teal-50 border-teal-300 text-teal-900'
                  : 'bg-slate-50 border-slate-200 text-slate-400'
              }`}
            >
              3. New Password
            </div>
          </div>
        )}
      </div>

      {/* Feedback Banners */}
      {errorMessage && (
        <div
          className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2"
          role="alert"
        >
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{errorMessage}</span>
        </div>
      )}

      {infoMessage && !errorMessage && step !== 'success' && (
        <div
          className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-xs flex items-start gap-2"
          role="status"
        >
          <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{infoMessage}</span>
        </div>
      )}

      {/* STEP 1: ENTER EMAIL */}
      {step === 'email' && (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Enter your registered college email address. We will send a 6-digit One-Time Password (OTP) directly to your inbox for in-app verification.
          </p>

          <div className="space-y-1">
            <label htmlFor="forgot-email" className="block text-xs font-semibold text-slate-700">
              Registered college email ID
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Enter your @cmrit.ac.in email"
                className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700 min-h-[44px]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 min-h-[44px]"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Sending OTP...</span>
              </>
            ) : (
              <span>Send OTP</span>
            )}
          </button>
        </form>
      )}

      {/* STEP 2: 6-DIGIT OTP VERIFICATION */}
      {step === 'verify_otp' && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-slate-700">
              Code sent to <strong className="font-mono text-slate-900">{email}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMessage(null);
                setInfoMessage(null);
                setStep('email');
              }}
              className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 underline cursor-pointer"
            >
              Change email
            </button>
          </div>

          {/* 5-Minute Expiry Bar */}
          <div
            className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
              isOtpExpired
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : expiryRemainingSec <= 60
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            <div className="flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{isOtpExpired ? 'Verification code expired' : 'OTP expires in'}</span>
            </div>
            <span className="font-mono font-bold tabular-nums">
              {isOtpExpired ? '0:00' : formatCountdown(expiryRemainingSec)}
            </span>
          </div>

          {/* 6 Input Boxes */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 text-center">
              Enter the 6-digit verification code
            </label>
            <div
              className="flex items-center justify-center gap-2 sm:gap-2.5"
              role="group"
              aria-label="6-digit verification code inputs"
            >
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  id={`otp-digit-${idx}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={1}
                  aria-label={`OTP digit ${idx + 1}`}
                  value={digit}
                  onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  disabled={isSubmitting}
                  className="w-10 h-12 sm:w-12 sm:h-13 text-center text-lg sm:text-xl font-mono font-bold border-2 border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20 transition-all disabled:opacity-50"
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || fullOtpValue.length !== 6 || isOtpExpired}
            className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 min-h-[44px]"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Verifying OTP...</span>
              </>
            ) : (
              <span>Verify OTP</span>
            )}
          </button>

          {/* Resend OTP with 60-second cooldown */}
          <div className="pt-1 flex items-center justify-between text-xs">
            <span className="text-slate-500">Didn&apos;t receive the code?</span>
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={cooldownRemainingSec > 0 || isResending || isSubmitting}
              className="inline-flex items-center gap-1.5 font-semibold text-teal-800 hover:text-teal-950 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
              <span>
                {isResending
                  ? 'Sending new OTP...'
                  : cooldownRemainingSec > 0
                  ? `Resend OTP (${cooldownRemainingSec}s)`
                  : 'Resend OTP'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* STEP 3: CHANGE PASSWORD INSIDE CAMPUS CARE */}
      {step === 'change_password' && (
        <form onSubmit={handleUpdatePassword} className="space-y-4">
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              OTP verified for <strong className="font-mono">{email}</strong>. Create a new password below.
            </span>
          </div>

          <div className="space-y-1">
            <label htmlFor="reset-new-password" className="block text-xs font-semibold text-slate-700">
              New Password
            </label>
            <div className="relative">
              <input
                id="reset-new-password"
                type={showNewPassword ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="At least 8 chars with A-Z, a-z, 0-9 & symbol"
                className="w-full pl-3 pr-10 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700 min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Password Strength Bar & Criteria */}
            <div className="pt-1.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Password strength:</span>
                <span
                  className={`font-semibold ${
                    strengthReport.score >= 5
                      ? 'text-emerald-700'
                      : strengthReport.score >= 4
                      ? 'text-teal-700'
                      : strengthReport.score >= 3
                      ? 'text-amber-700'
                      : 'text-rose-600'
                  }`}
                >
                  {strengthReport.label}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1 h-1.5">
                {[1, 2, 3, 4, 5].map((barIdx) => (
                  <div
                    key={barIdx}
                    className={`rounded-full transition-colors ${
                      strengthReport.score >= barIdx
                        ? strengthReport.score === 5
                          ? 'bg-emerald-600'
                          : strengthReport.score >= 3
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                        : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 text-[10px] pt-0.5">
                <span className={strengthReport.checks.minLength ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {strengthReport.checks.minLength ? '✓' : '•'} 8+ characters
                </span>
                <span className={strengthReport.checks.hasUppercase ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {strengthReport.checks.hasUppercase ? '✓' : '•'} Uppercase (A-Z)
                </span>
                <span className={strengthReport.checks.hasLowercase ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {strengthReport.checks.hasLowercase ? '✓' : '•'} Lowercase (a-z)
                </span>
                <span className={strengthReport.checks.hasDigit ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {strengthReport.checks.hasDigit ? '✓' : '•'} Number (0-9)
                </span>
                <span className={strengthReport.checks.hasSpecialChar ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                  {strengthReport.checks.hasSpecialChar ? '✓' : '•'} Symbol (!@#$...)
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-slate-700">
              Confirm Password
            </label>
            <div className="relative">
              <input
                id="reset-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Re-enter your new password"
                className="w-full pl-3 pr-10 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700 min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {confirmPassword && newPassword !== confirmPassword && (
              <p className="text-[11px] text-rose-600 font-medium">
                Passwords do not match.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting || !strengthReport.valid || newPassword !== confirmPassword}
            className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 min-h-[44px]"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Updating Password...</span>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                <span>Update Password</span>
              </>
            )}
          </button>
        </form>
      )}

      {/* STEP 4: SUCCESS STATE */}
      {step === 'success' && (
        <div className="py-4 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-7 h-7" />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-bold text-slate-900">
              Password changed successfully
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
              The password for <strong className="font-mono text-slate-900">{email}</strong> has been updated. Your previous password can no longer be used.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              onSuccessReturnToLogin(
                email,
                'Password changed successfully. Please sign in with your new password.'
              )
            }
            className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-2 min-h-[44px]"
          >
            <span>Proceed to Sign In</span>
          </button>
        </div>
      )}
    </div>
  );
};
