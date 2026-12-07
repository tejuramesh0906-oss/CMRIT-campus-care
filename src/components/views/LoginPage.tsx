/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Shield,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Lock,
  GraduationCap,
  ArrowRight,
  RefreshCw,
  Eye,
  EyeOff,
  UserCheck,
  Building,
  School,
  Info,
  Briefcase,
  Layers,
  Sparkles,
  ShieldCheck,
  Clock,
  ArrowLeft,
} from 'lucide-react';
import { authService } from '../../services/authService.ts';
import { AuthState, UserRole, StudentBranch, ComplaintDepartment } from '../../types/index.ts';
import {
  SUPPORTED_BRANCHES,
  BRANCH_METADATA,
  COMPLAINT_DEPARTMENTS,
  COMPLAINT_DEPARTMENT_METADATA,
} from '../../core/validation.ts';
import { ResetPasswordPage } from './ResetPasswordPage.tsx';

interface LoginPageProps {
  authState: AuthState;
  initialEmail?: string;
  initialSuccessMessage?: string | null;
  initialShowForgotPassword?: boolean;
  onClearError?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  authState,
  initialEmail = '',
  initialSuccessMessage = null,
  initialShowForgotPassword = false,
}) => {
  const [activeTab, setActiveTab] = useState<'signin' | 'signup'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(initialShowForgotPassword);

  // Form states
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Role-Selection Sign-up state
  const [selectedRole, setSelectedRole] = useState<UserRole>('student');
  const [selectedBranch, setSelectedBranch] = useState<StudentBranch>('CSE');
  const [selectedCoordinatorDept, setSelectedCoordinatorDept] = useState<ComplaintDepartment>('CSE');
  const [department, setDepartment] = useState('');
  const [usn, setUsn] = useState('');

  // UI feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(initialSuccessMessage);

  React.useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
    if (initialSuccessMessage) {
      setSuccessMessage(initialSuccessMessage);
    }
    if (initialShowForgotPassword) {
      setShowForgotPassword(true);
    }
  }, [initialEmail, initialSuccessMessage, initialShowForgotPassword]);

  const resetFormFeedback = () => {
    setErrorMessage(null);
    setErrorCode(null);
    setSuccessMessage(null);
  };

  const handleTabSwitch = (tab: 'signin' | 'signup') => {
    setActiveTab(tab);
    resetFormFeedback();
    setShowForgotPassword(false);
  };

  // 1. Email / Password Sign In Handler
  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormFeedback();
    setIsSubmitting(true);

    const result = await authService.signInWithEmail(email, password);
    setIsSubmitting(false);

    if (!result.success && result.error) {
      setErrorMessage(result.error);
    }
  };

  // 2. Email / Password Sign Up Handler with 5-Role Policy Enforcement
  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFormFeedback();

    // Prevent Admin public self-registration immediately on client & backend
    if (selectedRole === 'admin') {
      setErrorMessage(
        'Security Policy: Administrator accounts must never be created through public self-registration. Contact an authorized campus administrator.'
      );
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-enter your password.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    const effectiveDepartment =
      selectedRole === 'coordinator' ? selectedCoordinatorDept : selectedBranch;

    setIsSubmitting(true);
    const result = await authService.signUpWithEmail(
      fullName,
      email,
      password,
      confirmPassword,
      selectedRole,
      selectedRole === 'coordinator' ? undefined : selectedBranch,
      effectiveDepartment,
      selectedRole === 'student' ? usn : undefined,
      selectedRole === 'coordinator' ? selectedCoordinatorDept : undefined
    );
    setIsSubmitting(false);

    if (result.success) {
      setSuccessMessage(
        result.message ||
          (selectedRole === 'coordinator' || selectedRole === 'hod'
            ? `${selectedRole === 'hod' ? 'HOD' : 'Department Coordinator'} registration submitted and awaiting Administrator approval.`
            : 'Account created successfully!')
      );
    } else if (result.error) {
      setErrorMessage(result.error);
      setErrorCode(result.code || null);
    }
  };

  // 3. Google Workspace Sign In Handler
  const handleGoogleSignIn = async () => {
    setIsGoogleSigningIn(true);
    resetFormFeedback();

    const result = await authService.signInWithGoogle();
    setIsGoogleSigningIn(false);
    if (!result.success && result.error) {
      setErrorMessage(result.error);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between text-slate-900 selection:bg-teal-100 selection:text-teal-900">
      {/* Top University Brand Header */}
      <header className="w-full bg-white border-b border-slate-200 py-3.5 px-4 sm:px-8 shadow-2xs">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="w-5 h-5 text-teal-700 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold tracking-tight text-slate-900">
              CMR Institute of Technology, Bengaluru
            </span>
          </div>
          <div className="text-[11px] text-slate-500 hidden sm:flex items-center gap-2 font-mono">
            <span>AECS Layout, ITPL Main Road</span>
            <span aria-hidden="true">·</span>
            <span className="text-teal-700 font-medium">@cmrit.ac.in</span>
          </div>
        </div>
      </header>

      {/* Main Authentication Card */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 my-4">
        <div className="w-full max-w-2xl space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-5">
            {/* Header Brand Wordmark */}
            <div className="text-center space-y-1.5 pb-2">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-slate-900 text-white font-bold text-lg shadow-xs mb-1">
                CC
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                CMRIT Campus Care
              </h1>
              <p className="text-xs text-slate-500">
                Institutional grievance resolution and campus maintenance portal.
              </p>
            </div>

            {/* PENDING ADMINISTRATOR APPROVAL GATE */}
            {authState.status === 'pending_approval' ? (
              <div className="space-y-4" data-testid="pending-approval-screen">
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                      <Clock className="w-5 h-5 text-amber-700 shrink-0" />
                      <span>Account Pending Administrator Verification</span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-200/80 text-amber-950 border border-amber-300 shrink-0">
                      Pending Approval
                    </span>
                  </div>

                  <p className="text-xs text-amber-900 leading-relaxed">
                    {authState.reason ||
                      'Your institutional registration has been recorded and requires verification by an authorized Campus Administrator before role privileges are enabled.'}
                  </p>

                  <div className="p-3 rounded-lg bg-white border border-amber-200/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                        Applicant
                      </span>
                      <span className="font-semibold text-slate-900">{authState.profile.name}</span>
                      <span className="block text-[11px] font-mono text-slate-500">
                        {authState.profile.email}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold block">
                        Requested Role & Department
                      </span>
                      <span className="font-semibold text-slate-900 uppercase">
                        {authState.profile.role === 'coordinator'
                          ? 'Department Coordinator'
                          : authState.profile.role === 'hod'
                          ? 'Head of Department (HOD)'
                          : authState.profile.role}
                      </span>
                      <span className="block text-[11px] font-mono text-teal-800">
                        Dept: {authState.profile.assignedDepartment || authState.profile.branch || 'General'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 text-[11px] text-amber-800 pt-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      Security Policy: Selecting a role during registration never automatically grants permissions. Access to the{' '}
                      {authState.profile.role === 'hod' ? 'HOD monitoring' : 'Department Coordinator'} workspace will activate immediately once an authorized Administrator approves your request.
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    resetFormFeedback();
                    setPassword('');
                    setConfirmPassword('');
                    setActiveTab('signin');
                    authService.signOut();
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Return to Sign In</span>
                </button>
              </div>
            ) : authState.status === 'access_denied' ? (
              <div className="space-y-4" data-testid="access-denied-screen">
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 space-y-2.5">
                  <div className="flex items-center gap-2 text-rose-900 font-bold text-sm">
                    <ShieldAlert className="w-5 h-5 text-rose-700 shrink-0" />
                    <span>Access Restricted</span>
                  </div>
                  <p className="text-xs text-rose-800 leading-relaxed">{authState.reason}</p>
                  {authState.email && (
                    <div className="text-[11px] font-mono text-rose-700 bg-white/80 px-2.5 py-1.5 rounded border border-rose-200">
                      Account: {authState.email}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetFormFeedback();
                    setPassword('');
                    setConfirmPassword('');
                    setActiveTab('signin');
                    authService.signOut();
                  }}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 min-h-[44px]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Return to Sign In</span>
                </button>
              </div>
            ) : (
              <>
                {/* Authentication Mode Switcher */}
                <div
                  className="flex bg-slate-100 p-1 rounded-lg border border-slate-200"
                  role="tablist"
                  aria-label="Authentication modes"
                >
                  <button
                    type="button"
                    id="tab-signin"
                    role="tab"
                    aria-selected={activeTab === 'signin'}
                    aria-controls="panel-signin"
                    onClick={() => handleTabSwitch('signin')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-md transition-all cursor-pointer min-h-[44px] flex items-center justify-center ${
                      activeTab === 'signin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    id="tab-signup"
                    role="tab"
                    aria-selected={activeTab === 'signup'}
                    aria-controls="panel-signup"
                    onClick={() => handleTabSwitch('signup')}
                    className={`flex-1 py-2 text-xs font-semibold rounded-md transition-all cursor-pointer min-h-[44px] flex items-center justify-center ${
                      activeTab === 'signup'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sign Up
                  </button>
                </div>

            {/* Error & Feedback Banners */}
            {errorMessage && (
              <div
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5"
                role="alert"
              >
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-2">
                  <p className="leading-relaxed">{errorMessage}</p>
                  {(errorCode === 'auth/email-already-in-use' ||
                    errorMessage.toLowerCase().includes('already exists')) &&
                    activeTab === 'signup' && (
                      <div className="flex flex-wrap items-center gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('signin');
                            setShowForgotPassword(false);
                            resetFormFeedback();
                          }}
                          className="font-semibold text-teal-800 hover:text-teal-950 underline cursor-pointer"
                        >
                          Sign in instead
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('signin');
                            resetFormFeedback();
                            setShowForgotPassword(true);
                          }}
                          className="font-semibold text-slate-800 hover:text-slate-950 underline cursor-pointer"
                        >
                          Reset password via OTP
                        </button>
                      </div>
                    )}
                </div>
              </div>
            )}

            {successMessage && (
              <div
                className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5"
                role="status"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{successMessage}</span>
              </div>
            )}

            {/* TAB 1: SIGN IN VIEW */}
            {activeTab === 'signin' && !showForgotPassword && (
              <form
                onSubmit={handleEmailSignIn}
                className="space-y-3.5"
                id="panel-signin"
                role="tabpanel"
                aria-labelledby="tab-signin"
              >
                <div className="space-y-1">
                  <label htmlFor="signin-email" className="block text-xs font-semibold text-slate-700">
                    Email address
                  </label>
                  <input
                    id="signin-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your @cmrit.ac.in email"
                    className="w-full px-3 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 font-sans min-h-[44px]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="signin-password" className="block text-xs font-semibold text-slate-700">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        resetFormFeedback();
                        setShowForgotPassword(true);
                      }}
                      className="text-[11px] font-medium text-teal-700 hover:text-teal-900 underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="signin-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-3 pr-10 py-2.5 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 font-sans min-h-[44px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || authState.status === 'loading'}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 min-h-[44px]"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Signing In...</span>
                    </>
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>

                <div className="text-center text-xs text-slate-600 pt-1">
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => handleTabSwitch('signup')}
                    className="font-semibold text-teal-700 hover:text-teal-900 underline cursor-pointer"
                  >
                    Sign Up
                  </button>
                </div>
              </form>
            )}

            {/* IN-APP 6-DIGIT OTP FORGOT PASSWORD WORKFLOW */}
            {activeTab === 'signin' && showForgotPassword && (
              <ResetPasswordPage
                initialEmail={email}
                onCancel={() => {
                  resetFormFeedback();
                  setShowForgotPassword(false);
                }}
                onSuccessReturnToLogin={(updatedEmail, successMsg) => {
                  setEmail(updatedEmail);
                  setPassword('');
                  setShowForgotPassword(false);
                  setErrorMessage(null);
                  setSuccessMessage(successMsg);
                }}
              />
            )}

            {/* TAB 2: SIGN UP VIEW WITH ALL 5 ROLE OPTIONS */}
            {activeTab === 'signup' && (
              <form
                onSubmit={handleEmailSignUp}
                className="space-y-3.5"
                id="panel-signup"
                role="tabpanel"
                aria-labelledby="tab-signup"
              >
                {/* 1. Five Role Selection Grid */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Select Account Role *
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      data-testid="role-option-student"
                      onClick={() => {
                        setSelectedRole('student');
                        resetFormFeedback();
                      }}
                      className={`p-2 rounded-lg border text-[11px] font-semibold text-center transition-all cursor-pointer min-h-[54px] flex flex-col items-center justify-center gap-1 ${
                        selectedRole === 'student'
                          ? 'border-teal-700 bg-teal-50 text-teal-900 ring-1 ring-teal-700 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <GraduationCap className="w-3.5 h-3.5 shrink-0" />
                      <span>Student</span>
                    </button>

                    <button
                      type="button"
                      data-testid="role-option-teacher"
                      onClick={() => {
                        setSelectedRole('teacher');
                        resetFormFeedback();
                      }}
                      className={`p-2 rounded-lg border text-[11px] font-semibold text-center transition-all cursor-pointer min-h-[54px] flex flex-col items-center justify-center gap-1 ${
                        selectedRole === 'teacher'
                          ? 'border-indigo-700 bg-indigo-50 text-indigo-900 ring-1 ring-indigo-700 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <School className="w-3.5 h-3.5 shrink-0" />
                      <span>Teacher</span>
                    </button>

                    <button
                      type="button"
                      data-testid="role-option-coordinator"
                      onClick={() => {
                        setSelectedRole('coordinator');
                        resetFormFeedback();
                      }}
                      className={`p-2 rounded-lg border text-[11px] font-semibold text-center leading-tight transition-all cursor-pointer min-h-[54px] flex flex-col items-center justify-center gap-1 ${
                        selectedRole === 'coordinator'
                          ? 'border-sky-700 bg-sky-50 text-sky-950 ring-1 ring-sky-700 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Department Coordinator</span>
                    </button>

                    <button
                      type="button"
                      data-testid="role-option-hod"
                      onClick={() => {
                        setSelectedRole('hod');
                        resetFormFeedback();
                      }}
                      className={`p-2 rounded-lg border text-[11px] font-semibold text-center transition-all cursor-pointer min-h-[54px] flex flex-col items-center justify-center gap-1 ${
                        selectedRole === 'hod'
                          ? 'border-purple-700 bg-purple-50 text-purple-950 ring-1 ring-purple-700 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Building className="w-3.5 h-3.5 shrink-0" />
                      <span>HOD</span>
                    </button>

                    <button
                      type="button"
                      data-testid="role-option-admin"
                      onClick={() => {
                        setSelectedRole('admin');
                        resetFormFeedback();
                      }}
                      className={`col-span-2 sm:col-span-1 p-2 rounded-lg border text-[11px] font-semibold text-center transition-all cursor-pointer min-h-[54px] flex flex-col items-center justify-center gap-1 ${
                        selectedRole === 'admin'
                          ? 'border-slate-900 bg-slate-100 text-slate-900 ring-1 ring-slate-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Administrator</span>
                    </button>
                  </div>
                </div>

                {/* Role-Specific Guidance & Security Policy Notices */}
                {selectedRole === 'student' && (
                  <div className="p-2.5 bg-teal-50 border border-teal-200 rounded-lg text-teal-900 text-xs flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                    <span className="text-[11px] leading-relaxed">
                      <strong>Student Registration:</strong> Register with your engineering branch to lodge campus complaints and track resolution updates in real time.
                    </span>
                  </div>
                )}

                {selectedRole === 'teacher' && (
                  <div className="p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg text-indigo-950 text-xs flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 text-indigo-700 shrink-0 mt-0.5" />
                    <span className="text-[11px] leading-relaxed">
                      <strong>Teacher Registration:</strong> Register with your academic department to submit campus complaints and handle complaints assigned to you by your Department Coordinator.
                    </span>
                  </div>
                )}

                {selectedRole === 'coordinator' && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Department Coordinator — Admin Approval Required</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-amber-900">
                      Select the department you coordinate below. Your account will remain <strong>pending verification</strong> until approved by an authorized Administrator. Once approved, you can view department complaints and resolve them or assign them to a teacher.
                    </p>
                  </div>
                )}

                {selectedRole === 'hod' && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Head of Department (HOD) — Admin Approval Required</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-amber-900">
                      Select your academic department below. Your HOD account will remain <strong>pending verification</strong> until approved by an authorized Administrator. Once approved, you can monitor department complaints, teachers, and coordinator activities.
                    </p>
                  </div>
                )}

                {selectedRole === 'admin' && (
                  <div
                    className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-950 text-xs space-y-1.5"
                    data-testid="admin-blocked-notice"
                  >
                    <div className="flex items-center gap-1.5 font-bold">
                      <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
                      <span>Administrator Self-Registration Prohibited</span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-rose-900">
                      Administrator accounts must never be created through public self-registration. Administrators manage users, departments, reports, and overall application settings (and cannot route, assign, or forward complaints). Please select Student, Teacher, Department Coordinator, or HOD, or contact an authorized Administrator at <strong className="font-mono">admin@cmrit.ac.in</strong>.
                    </p>
                  </div>
                )}

                {/* Common Identity Fields */}
                <div className="space-y-1">
                  <label htmlFor="signup-name" className="block text-xs font-semibold text-slate-700">
                    Full name *
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    required
                    disabled={selectedRole === 'admin'}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Rohit Sharma or Dr. Priya V."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 font-sans min-h-[44px] disabled:opacity-50"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="signup-email" className="block text-xs font-semibold text-slate-700">
                    College email (@cmrit.ac.in) *
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    required
                    disabled={selectedRole === 'admin'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your @cmrit.ac.in email"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 font-sans min-h-[44px] disabled:opacity-50"
                  />
                </div>

                {/* Role Specific Fields */}
                {selectedRole === 'student' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label htmlFor="signup-branch" className="block text-xs font-semibold text-slate-700">
                        Engineering Branch *
                      </label>
                      <select
                        id="signup-branch"
                        value={selectedBranch}
                        onChange={(e) => setSelectedBranch(e.target.value as StudentBranch)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 min-h-[44px]"
                      >
                        {SUPPORTED_BRANCHES.map((b) => (
                          <option key={b} value={b}>
                            {b} — {BRANCH_METADATA[b].name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="signup-usn" className="block text-xs font-semibold text-slate-700">
                        VTU USN (Optional)
                      </label>
                      <input
                        id="signup-usn"
                        type="text"
                        value={usn}
                        onChange={(e) => setUsn(e.target.value.toUpperCase())}
                        placeholder="1CR21CS142"
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 font-mono min-h-[44px]"
                      />
                    </div>
                  </div>
                )}

                {selectedRole === 'teacher' && (
                  <div className="space-y-1">
                    <label htmlFor="signup-dept" className="block text-xs font-semibold text-slate-700">
                      Academic Department *
                    </label>
                    <select
                      id="signup-dept"
                      value={selectedBranch}
                      onChange={(e) => {
                        const br = e.target.value as StudentBranch;
                        setSelectedBranch(br);
                        setDepartment(BRANCH_METADATA[br]?.name || '');
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 min-h-[44px]"
                    >
                      {SUPPORTED_BRANCHES.map((b) => (
                        <option key={b} value={b}>
                          Department of {BRANCH_METADATA[b].name} ({b})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedRole === 'coordinator' && (
                  <div className="space-y-1">
                    <label htmlFor="signup-coordinator-dept" className="block text-xs font-semibold text-slate-700">
                      Coordinated Department *
                    </label>
                    <select
                      id="signup-coordinator-dept"
                      value={selectedCoordinatorDept}
                      onChange={(e) => {
                        const dept = e.target.value as ComplaintDepartment;
                        setSelectedCoordinatorDept(dept);
                        setDepartment(COMPLAINT_DEPARTMENT_METADATA[dept]?.description || dept);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-700 min-h-[44px]"
                    >
                      {COMPLAINT_DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept} — {COMPLAINT_DEPARTMENT_METADATA[dept].description}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedRole === 'hod' && (
                  <div className="space-y-1">
                    <label htmlFor="signup-hod-dept" className="block text-xs font-semibold text-slate-700">
                      HOD Academic Department *
                    </label>
                    <select
                      id="signup-hod-dept"
                      value={selectedBranch}
                      onChange={(e) => {
                        const br = e.target.value as StudentBranch;
                        setSelectedBranch(br);
                        setDepartment(BRANCH_METADATA[br]?.name || '');
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-700 min-h-[44px]"
                    >
                      {SUPPORTED_BRANCHES.map((b) => (
                        <option key={b} value={b}>
                          Department of {BRANCH_METADATA[b].name} ({b})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Password Fields */}
                <div className="space-y-1">
                  <label htmlFor="signup-password" className="block text-xs font-semibold text-slate-700">
                    Password *
                  </label>
                  <div className="relative">
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      disabled={selectedRole === 'admin'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a password (min. 6 characters)"
                      className="w-full pl-3 pr-10 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 font-sans min-h-[44px] disabled:opacity-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="signup-confirm-password" className="block text-xs font-semibold text-slate-700">
                    Confirm password *
                  </label>
                  <div className="relative">
                    <input
                      id="signup-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      disabled={selectedRole === 'admin'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full pl-3 pr-10 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 font-sans min-h-[44px] disabled:opacity-50"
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
                </div>

                <button
                  type="submit"
                  disabled={
                    isSubmitting ||
                    authState.status === 'loading' ||
                    selectedRole === 'admin'
                  }
                  className="w-full py-2.5 px-4 rounded-lg bg-teal-800 hover:bg-teal-900 text-white font-semibold text-xs sm:text-sm shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 min-h-[44px]"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Processing Registration...</span>
                    </>
                  ) : selectedRole === 'admin' ? (
                    <span>Administrator Self-Registration Disabled</span>
                  ) : selectedRole === 'coordinator' ? (
                    <span>Submit Coordinator Registration for Approval</span>
                  ) : selectedRole === 'hod' ? (
                    <span>Submit HOD Registration for Approval</span>
                  ) : selectedRole === 'teacher' ? (
                    <span>Create Teacher Account</span>
                  ) : (
                    <span>Create Student Account</span>
                  )}
                </button>

                <div className="text-center text-xs text-slate-600 pt-1">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => handleTabSwitch('signin')}
                    className="font-semibold text-teal-700 hover:text-teal-900 underline cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              </form>
            )}
              </>
            )}

            {/* Strict Domain Advisory */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Shield className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Strict Domain Restriction</span>
              </div>
              <p className="text-slate-600 leading-relaxed text-[11px]">
                Access is strictly restricted to verified <strong className="font-mono text-slate-800">@cmrit.ac.in</strong> email addresses. External domains are rejected.
              </p>
            </div>

            {/* Supported Branches Footer */}
            <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
              <span>Supported Branches:</span>
              <span className="font-mono text-slate-700 font-medium">ECE · CSML · AIML · CSE · ISE · CSDS</span>
            </div>
          </div>

          {/* TRY DEMO ACCOUNTS SECTION (Below Supported Branches) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="text-center space-y-1 pb-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                <span>Interactive Sandbox</span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Try Demo Accounts</h2>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Explore how CMRIT Campus Care works for different roles.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
              {/* 1. STUDENT DEMO CARD */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 hover:border-teal-400 p-3.5 flex flex-col justify-between space-y-3 transition-all shadow-2xs hover:shadow-xs group">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-teal-100 text-teal-900 border border-teal-200">
                      <GraduationCap className="w-3 h-3 text-teal-700" />
                      <span>Student</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">CSE Dept</span>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-snug">
                    Submit & track grievances, browse Common Complaints, and click &ldquo;This affects me&rdquo;.
                  </p>

                  <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] space-y-1 font-mono">
                    <div className="truncate">
                      <span className="text-slate-400">Email: </span>
                      <span className="font-semibold text-slate-900">student.demo@cmrit.ac.in</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Pass: </span>
                      <span className="font-semibold text-slate-900">Student@123</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => authService.loginAsDemo('student')}
                  className="w-full py-2 px-2.5 rounded-lg bg-teal-800 hover:bg-teal-900 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-xs min-h-[40px]"
                >
                  <span>Login as Student</span>
                  <ArrowRight className="w-3 h-3 text-teal-300 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>

              {/* 2. TEACHER DEMO CARD */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 hover:border-indigo-400 p-3.5 flex flex-col justify-between space-y-3 transition-all shadow-2xs hover:shadow-xs group">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-900 border border-indigo-200">
                      <Briefcase className="w-3 h-3 text-indigo-700" />
                      <span>Teacher</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">ECE Dept</span>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-snug">
                    Dual role: Lodge faculty grievances and submit proposed solutions for assigned tasks.
                  </p>

                  <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] space-y-1 font-mono">
                    <div className="truncate">
                      <span className="text-slate-400">Email: </span>
                      <span className="font-semibold text-slate-900">teacher.demo@cmrit.ac.in</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Pass: </span>
                      <span className="font-semibold text-slate-900">Teacher@123</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => authService.loginAsDemo('teacher')}
                  className="w-full py-2 px-2.5 rounded-lg bg-indigo-900 hover:bg-indigo-950 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-xs min-h-[40px]"
                >
                  <span>Login as Teacher</span>
                  <ArrowRight className="w-3 h-3 text-indigo-300 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>

              {/* 3. COORDINATOR DEMO CARD (Primary Resolution Authority) */}
              <div className="rounded-xl border border-teal-200 bg-teal-50/40 hover:bg-teal-50 hover:border-teal-500 p-3.5 flex flex-col justify-between space-y-3 transition-all shadow-2xs hover:shadow-xs group">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-teal-700 text-white">
                      <ShieldCheck className="w-3 h-3 text-teal-200" />
                      <span>Coordinator</span>
                    </span>
                    <span className="text-[10px] font-mono text-teal-700 font-semibold">ECE Dept</span>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-snug">
                    Primary Resolution Authority: Forward to teachers, verify solutions, and officially resolve complaints.
                  </p>

                  <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] space-y-1 font-mono">
                    <div className="truncate">
                      <span className="text-slate-400">Email: </span>
                      <span className="font-semibold text-slate-900">coord.demo@cmrit.ac.in</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Pass: </span>
                      <span className="font-semibold text-slate-900">Coord@123</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => authService.loginAsDemo('coordinator')}
                  className="w-full py-2 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-xs min-h-[40px]"
                >
                  <span>Login as Coordinator</span>
                  <ArrowRight className="w-3 h-3 text-teal-200 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>

              {/* 4. HOD DEMO CARD */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-500 p-3.5 flex flex-col justify-between space-y-3 transition-all shadow-2xs hover:shadow-xs group">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-900 text-white">
                      <Layers className="w-3 h-3 text-teal-400" />
                      <span>HOD</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">CSE Dept</span>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-snug">
                    Department Monitoring: Executive overview, coordinator performance, and read-only statistics.
                  </p>

                  <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] space-y-1 font-mono">
                    <div className="truncate">
                      <span className="text-slate-400">Email: </span>
                      <span className="font-semibold text-slate-900">hod.demo@cmrit.ac.in</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Pass: </span>
                      <span className="font-semibold text-slate-900">Hod@123</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => authService.loginAsDemo('hod')}
                  className="w-full py-2 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-xs min-h-[40px]"
                >
                  <span>Login as HOD</span>
                  <ArrowRight className="w-3 h-3 text-teal-400 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>

              {/* 5. ADMIN DEMO CARD */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-800 p-3.5 flex flex-col justify-between space-y-3 transition-all shadow-2xs hover:shadow-xs group">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-white">
                      <Shield className="w-3 h-3 text-amber-400" />
                      <span>Admin</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">Governance</span>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-snug">
                    System Management: Manage users, assign roles/departments, audit logs, and monitor campus health.
                  </p>

                  <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-[10px] space-y-1 font-mono">
                    <div className="truncate">
                      <span className="text-slate-400">Email: </span>
                      <span className="font-semibold text-slate-900">admin.demo@cmrit.ac.in</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Pass: </span>
                      <span className="font-semibold text-slate-900">Admin@123</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => authService.loginAsDemo('admin')}
                  className="w-full py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1 shadow-xs min-h-[40px]"
                >
                  <span>Login as Admin</span>
                  <ArrowRight className="w-3 h-3 text-amber-300 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-slate-500">
              <span className="text-slate-400">
                * Demonstration accounts use isolated in-memory mock data. Real student records remain confidential.
              </span>
              <span className="font-semibold text-teal-700 whitespace-nowrap">
                Zero Firestore / Email mutations
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* University Footer */}
      <footer className="w-full border-t border-slate-200 bg-white py-3 px-4 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>CMR Institute of Technology · Affiliated to VTU, Belagavi · Approved by AICTE</span>
          <span>Official Domain: cmrit.ac.in · Helpline: +91 80 2852 4466</span>
        </div>
      </footer>
    </div>
  );
};
